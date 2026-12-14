// Screen-space near-field occlusion and light scattered through the actual
// canopy. The rays end at the first visible surface. No baked screen masks.
export const airPass=/*glsl*/`
  uniform mat4 viewToLight,viewToPreviousLight;
  uniform sampler2DShadow shadeDepth,shadeLast;
  uniform float shadeHistory;
  uniform sampler2D previousAir;
  uniform vec3 lightView;
  uniform vec2 airPixel,viewExtent,viewShift;
  uniform float clipNear,clipFar,weatherRain,framePhase;
  float meters(float z){
    return clipNear/(1.-z+z*clipNear/clipFar);
  }
  vec3 at(vec2 st){
    float z=meters(textureLod(zBuffer,st,0.).r);
    return vec3((st*2.-1.+viewShift)*viewExtent,-1.)*z;
  }
  float cavity(vec3 p,float seed){
    vec2 h=px*1.36;
    vec3 r=at(uv0+vec2(h.x,0.))-p;
    vec3 l=p-at(uv0-vec2(h.x,0.));
    vec3 t=at(uv0+vec2(0.,h.y))-p;
    vec3 b=p-at(uv0-vec2(0.,h.y));
    vec3 dx=abs(r.z)<abs(l.z)?r:l;
    vec3 dy=abs(t.z)<abs(b.z)?t:b;
    vec3 n=normalize(cross(dx,dy));
    n*=sign(dot(n,-p));
    float radius=clamp(-p.z*.146,.23,1.51);
    float amplitude=0.;
    float first=seed*6.2831853;
    vec2 u=vec2(cos(first),sin(first));
    float span=min(.055,.524*radius/(-p.z*viewExtent.y));
    vec2 axis=vec2(span/aspect,span);
    vec2 minUV=px*.7;
    // Rotate by the golden angle. More samples close to the contact point.
    int probes=airQuality<.69?6:airQuality<.87?8:10;
    float stride=10./float(probes);
    for(int i=0;i<probes;i++){
      float stepLen=.059+.086*(float(i)+.5)*stride;
      vec2 uv=uv0+axis*u*(stepLen*stepLen+.045);
      vec3 a=at(clamp(uv,minUV,1.-minUV))-p;
      float sq=dot(a,a)+.0001;
      float hemi=max(0.,(dot(n,a)-.005)*inversesqrt(sq)-.088);
      amplitude+=hemi*(1.-smoothstep(.05,1.,sq/(radius*radius)));
      u=vec2(-.73737*u.x-.67549*u.y,.67549*u.x-.73737*u.y);
    }
    return sat(amplitude*.246*stride)*(1.-smoothstep(27.,67.,-p.z));
  }
  // D3D11 translates a shadow lookup to a comparison sampler. Fixed
  // groups let the driver evaluate each group with a single uniform path
  // and avoid derivatives inside a loop with a variable trip count.
  float scatterAt(sampler2DShadow atlas,vec3 p,float index,float stride){
    vec2 edge=abs(p.xy-.5);
    float window=1.-smoothstep(.423,.49,max(edge.x,edge.y));
    return textureLod(atlas,p,0.)*window*(1.0115-.023*(index+.5)*stride);
  }
  float fourShafts(sampler2DShadow atlas,vec3 p,vec3 stepRay,float index,float stride){
    return scatterAt(atlas,p,                 index,   stride)+
           scatterAt(atlas,p+stepRay,         index+1.,stride)+
           scatterAt(atlas,p+stepRay*2.,      index+2.,stride)+
           scatterAt(atlas,p+stepRay*3.,      index+3.,stride);
  }
  float lightPath(sampler2DShadow atlas,mat4 transform,vec3 ray,float seed,int probes){
    float stride=22./float(probes);
    vec3 stepRay=mat3(transform)*ray/float(probes);
    vec3 p=transform[3].xyz*.5+.5+stepRay*seed;
    float sum=fourShafts(atlas,p,stepRay,0.,stride);
    sum+=scatterAt(atlas,p+stepRay*4.,4.,stride)+scatterAt(atlas,p+stepRay*5.,5.,stride);
    if(probes>=10)sum+=fourShafts(atlas,p+stepRay*6.,stepRay,6.,stride);
    if(probes>=14)sum+=fourShafts(atlas,p+stepRay*10.,stepRay,10.,stride);
    if(probes>=18)sum+=fourShafts(atlas,p+stepRay*14.,stepRay,14.,stride);
    if(probes>=22)sum+=fourShafts(atlas,p+stepRay*18.,stepRay,18.,stride);
    return sum*stride;
  }
  float shafts(vec3 viewRay,float farMeter,float seed){
    float len=min(74.,farMeter);
    float facing=dot(viewRay,lightView);
    if(len<2.||inside>.92||weatherRain>.945||facing<-.67)return 0.;
    vec3 ray=viewRay*(.5*len);
    // The scattering integral must follow the same two light maps as
    // the road. Changing the light projection instantly left a flash in
    // the sky every 20 metres. The two sets of taps now share one budget.
    int probes=airQuality<.69?10:airQuality<.84?14:airQuality<.93?18:22;
    float weight=shadeHistory;
    float sum;
    if(weight<=.001){
      sum=lightPath(shadeDepth,viewToLight,ray,seed,probes);
    }else if(weight>=.999){
      sum=lightPath(shadeLast,viewToPreviousLight,ray,seed,probes);
    }else{
      int now=probes,prior=probes;
      if(airQuality<=1.05){
        // Preserve the full step count on the dominant atlas at
          // either limit. The minor map contributes six taps there.
          int steps=(probes-6)/4;
        int n=int(floor(float(steps)*(1.-weight)+.5));
        now=6+4*n;
        prior=6+4*(steps-n);
      }
      float direct=lightPath(shadeDepth,viewToLight,ray,seed,now);
      // Stagger only in the overlap. Both endpoints use exactly
        // the sequence of the adjacent single-map frames.
        float shift=2.*weight*(1.-weight);
        float before=lightPath(shadeLast,viewToPreviousLight,ray,fract(seed+shift),prior);
      sum=mix(direct,before,weight);
    }
    float energy=sum*len*.000758;
    float band=pow(max(0.,facing),4.);
    float falloff=(.22+band*.78);
    return sat(energy*falloff*(1.-.83*inside));
  }
  void main(){
    float z=texture2D(zBuffer,uv0).r;
    float linear=meters(z);
    vec3 positionVS=vec3((uv0*2.-1.+viewShift)*viewExtent,-1.)*linear;
    float seed=fract(noise(gl_FragCoord.xy)+framePhase*.68513);
    float ao=0.;
    if(linear<67.&&airQuality>.57)ao=cavity(positionVS,seed);
    float fog=shafts(normalize(positionVS),length(positionVS),seed);
    float depth=encodeDepth(z);
    vec2 now=vec2(ao,fog);
    if(carry>0.){
      vec4 clip=toClip(uv0,z);
      float tag=texture2D(mainColor,uv0).a;
      vec4 prev=z>=1.?skyFlow*clip:worldFlow*clip;
      if(tag<.39)prev=bodyFlow*clip;
      vec2 thenUV=prev.xy/max(.00001,prev.w)*.5+.5;
      vec3 before=texture2D(previousAir,thenUV).rgb;
      float delta=abs(encodeDepth(prev.z/max(.00001,prev.w)*.5+.5)-before.z);
      float history=carry*(1.-smoothstep(.003,.026,delta));
      vec2 edge=min(thenUV,1.-thenUV);
      history*=smoothstep(.001,.024,min(edge.x,edge.y));
      now=mix(now,clamp(before.xy,now-.28,now+.28),vec2(.88,.717)*history);
    }
    gl_FragColor=vec4(now,depth,1.);
  }
`
export const applyAir=/*glsl*/`
  uniform sampler2D localAir;
  uniform vec2 airPixel;
  uniform float weatherRain;
  vec3 airTap(vec2 uv,float z){
    vec3 m=texture2D(localAir,uv).rgb;
    float delta=abs(m.z-z)/(.011+.049*z);
    float weight=1./(1.+delta*delta*3.1);
    return vec3(m.xy,1.)*weight;
  }
  vec2 nearby(vec2 uv,float depth){
    vec2 tap=airPixel*.698;
    vec3 samples=airTap(uv,depth)*1.324;
    if(airQuality<.69){
      samples+=airTap(uv+tap*vec2(.88,.52),depth);
      samples+=airTap(uv-tap*vec2(.88,.52),depth);
    }else{
      samples+=airTap(uv+vec2(tap.x,tap.y),depth);
      samples+=airTap(uv+vec2(-tap.x,tap.y),depth);
      samples+=airTap(uv+vec2(-tap.x,-tap.y),depth);
      samples+=airTap(uv+vec2(tap.x,-tap.y),depth);
    }
    return samples.xy/(.057+samples.z);
  }
`
