import {motionGLSL} from './motion.js';
export const vertex=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export const common=`
varying vec2 st;
uniform sampler2D source, depthTex;
uniform vec2 pixel, lens;
uniform mat4 reprojection;
uniform float phase;
float viewZ(float z){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return lens.x*lens.y/(lens.x+z*(lens.y-lens.x));
  #else
    return lens.x*lens.y/(lens.y-z*(lens.y-lens.x));
  #endif
}
bool skyPixel(float z){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return z<.00001;
  #else
    return z>.99999;
  #endif
}
float readZ(vec2 uv){return viewZ(textureLod(depthTex,uv,0.).x);}
float ign(vec2 q){return fract(52.982*fract(dot(q,vec2(.06711056,.00583715))));}
${motionGLSL}
vec4 previous(vec2 uv,float z){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    vec4 p=reproject(vec4(uv*2.-1.,z,1.));
    return vec4(p.xyz/max(1e-6,p.w)*vec3(.5,.5,1.)+vec3(.5,.5,0.),p.w);
  #else
    vec4 p=reproject(vec4(uv*2.-1.,2.*z-1.,1.));
    return vec4(p.xyz/max(1e-6,p.w)*.5+.5,p.w);
  #endif
}
`;

// Half-resolution ground truth ambient occlusion. Sample opposing horizons
// in three rotated slices and integrate the projected cosine analytically.
// Snap the center to a *full* resolution texel before taking derivatives.
export const occlusion=`
uniform vec2 frustum;
vec3 at(ivec2 q){
  q=clamp(q,ivec2(0),textureSize(depthTex,0)-1);
  float z=viewZ(texelFetch(depthTex,q,0).r);
  return vec3((2.*(vec2(q)+.5)*pixel-1.)*frustum,-1.)*z;
}
float arc(float a,float angle,float c){
  return .25*(c+2.*a*sin(angle)-cos(2.*a-angle));
}
void main(){
  ivec2 coord=2*ivec2(gl_FragCoord.xy);
  vec3 p=at(coord);
  float z=-p.z;
  if(z>200.){gl_FragColor=vec4(1.,z,0.,1.);return;}
  ivec2 dx=ivec2(1,0),dy=ivec2(0,1);
  vec3 l=p-at(coord-dx),r=at(coord+dx)-p,b=p-at(coord-dy),t=at(coord+dy)-p;
  // At an edge the clamped neighbour is identical to the centre. Its
  // zero depth difference otherwise wins and creates an undefined normal.
  ivec2 last=textureSize(depthTex,0)-1;
  vec3 sx=coord.x==0?r:coord.x==last.x?l:abs(l.z)<abs(r.z)?l:r;
  vec3 sy=coord.y==0?t:coord.y==last.y?b:abs(b.z)<abs(t.z)?b:t;
  vec3 view=normalize(-p),normal=cross(sx,sy);
  float n2=dot(normal,normal);
  vec3 n=n2>1e-25?normal*inversesqrt(max(n2,1e-25)):view;
  float radius=clamp(.55+z*.057,.55,2.85);
  float pixels=clamp(.5*radius/(z*frustum.y*pixel.y),2.,135.);
  float seed=ign(gl_FragCoord.xy+phase);
  float phi=1.04719755*seed;
  vec2 axis=vec2(cos(phi),sin(phi));
  mat2 turn=mat2(.5,.8660254,-.8660254,.5);
  float obscured=0.;
  for(int i=0;i<3;i++){
    vec3 plane=normalize(cross(vec3(axis,0.),view));
    vec3 along=cross(view,plane);
    vec3 projected=n-plane*dot(plane,n);
    float len=max(.001,length(projected));
    float c=clamp(dot(projected,view)/len,.001,1.);
    float angle=sign(dot(projected,along))*acos(c);
    float low=angle-1.57079633,high=angle+1.57079633;
    vec2 horizon=cos(vec2(low,high));
    for(int k=0;k<5;k++){
      float u=(float(k)+.25+.75*seed)/5.;
      ivec2 shift=ivec2(round(axis*max(1.,u*u*pixels)));
      for(int j=0;j<2;j++){
        vec3 v=at(coord+(j==0?-shift:shift))-p;
        float d2=dot(v,v);
        float ct=dot(v,view)*inversesqrt(max(1.e-8,d2))-.04;
        float falloff=1.-smoothstep(.01,1.,d2/(radius*radius));
        horizon[j]=mix(horizon[j],max(horizon[j],ct),falloff);
      }
    }
    vec2 theta=acos(clamp(horizon,-1.,1.));
    float base=arc(low,angle,c)+arc(high,angle,c);
    float visible=arc(-theta.x,angle,c)+arc(theta.y,angle,c);
    obscured+=max(0.,base-visible)*len;
    axis=turn*axis;
  }
  float ao=exp(-1.73*obscured/3.);
  gl_FragColor=vec4(mix(ao,1.,smoothstep(110.,200.,z)),z,0.,1.);
}`;
// Depth-tested specular reflections from rain-wet, nearly level ground.
// March toward the reflected view direction and reject out-of-frame samples
// and depth discontinuities. Unobserved rays keep their material's PMREM.
export const reflections=`
uniform vec2 frustum;
uniform mat3 viewToWorld;
uniform vec3 eye;
uniform float wet, pools, seconds;
uniform sampler2D wetHalf,wetQuarter,wetEighth;
vec2 projectView(vec3 p){return .5-.5*p.xy/(frustum*p.z);}
vec3 reconstruct(vec2 uv){return vec3((uv*2.-1.)*frustum,-1.)*readZ(uv);}
float dropHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float noiseWet(vec2 p){
  vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
  return mix(mix(dropHash(i),dropHash(i+vec2(1,0)),f.x),
      mix(dropHash(i+vec2(0,1)),dropHash(i+1.),f.x),f.y);
}
void main(){
  vec3 orig=texture2D(source,st).rgb;
  gl_FragColor=vec4(orig,1.);
  vec3 p=reconstruct(st),world=eye+viewToWorld*p;
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  vec3 up=vec3(0.,1.,0.)*viewToWorld;
  if(world.y<1.58||(world.y>2.13&&world.y<4.)||world.y>17.||p.z< -92.||dot(n,up)<.92||dot(p,up)>-.04)return;
  vec2 localWater=psLocalWater(world.x,wet,pools);
  if(localWater.x<=.002)return;
  float low=.67*noiseWet(world.xz*.54)+.23*noiseWet(world.xz*1.87)+.1*noiseWet(world.xz*7.52);
  float cover=smoothstep(.87-.56*localWater.y,.948-.56*localWater.y,low);
  float wave=(noiseWet(world.xz*9.+seconds*.19)-.5)*.014;
  vec3 normal=normalize(up+vec3(wave,0.,-wave*.4)*viewToWorld);
  vec3 incident=normalize(p);
  vec3 ray=reflect(incident,normal);
  if(ray.z>=-.05)return;
  // Ray noise aliases thin neon into an ordered stipple. March a stable
  // ray, then convolve the hit over the reflected cone's pixel footprint.
  float dist=.153,lo=.05;
  for(int i=0;i<23;i++){
    vec3 q=p+ray*dist;
    vec2 uv=projectView(q);
    if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))break;
    float h=readZ(uv);
    if(h< -q.z-.018&&h> -p.z-.09){
      float hi=dist;
      for(int j=0;j<7;j++){
        float mid=(lo+hi)*.5;
        vec3 s=p+ray*mid;
        if(readZ(projectView(s))< -s.z)hi=mid;else lo=mid;
      }
      q=p+ray*hi;uv=projectView(q);
      float error=abs(readZ(uv)+q.z);
      vec2 edge=smoothstep(vec2(.0),vec2(.07),min(uv,1.-uv));
      float confidence=(1.-smoothstep(.18,.75+hi*.04,error))*edge.x*edge.y;
      float fresnel=.074+.87*pow(1.-clamp(-dot(incident,up),0.,1.),4.);
      float amount=localWater.x*fresnel*mix(.32,.9,cover)*confidence*(1.-smoothstep(60.,92.,-p.z));
      float width=mix(.024,.004,cover)*hi/(-q.z*frustum.y*pixel.y);
      float level=clamp(log2(max(2.,width)) - 1.,0.,2.);
      vec3 a=textureLod(wetHalf,uv,0.).rgb,b=textureLod(wetQuarter,uv,0.).rgb;
      vec3 reflected=mix(mix(a,b,min(1.,level)),textureLod(wetEighth,uv,0.).rgb,max(0.,level-1.));
      float peak=max(reflected.x,max(reflected.y,reflected.z));
      reflected/=1.+peak*.16;
      gl_FragColor.rgb=mix(orig,reflected,amount);
      break;
    }
    lo=dist;dist=dist*1.224+.105;
  }
}`;
export const resolve=`
uniform sampler2D history, aoTex;
uniform bool useAO, temporal, valid;
float bilateral(float depth){
  if(!useAO||depth>180.)return 1.;
  vec2 sz=vec2(textureSize(aoTex,0)),u=st*sz-.5,f=fract(u);
  vec2 sum=vec2(0.);
  ivec2 center=ivec2(round(u+vec2(.25)));
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 q=center+ivec2(x,y);
    vec2 a=texelFetch(aoTex,clamp(q,ivec2(0),textureSize(aoTex,0)-1),0).xy;
    vec2 d=vec2(q)-u-.25;
    float weight=exp2(-.88*dot(d,d)-abs(a.y-depth)*21./max(1.,depth*.23));
    sum+=vec2(a.x,1.)*weight;
  }
  return (sum.x+.022)/(sum.y+.022);
}
vec3 packColor(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 unpackColor(vec3 c){return c/max(.00002,1.-max(c.r,max(c.g,c.b)));}
void main(){
  float raw=texture2D(depthTex,st).r;
  float z=viewZ(raw);
  vec3 color=max(vec3(0.),texture2D(source,st).rgb);
  float ao=bilateral(z);
  vec3 current=color*ao;
  if(temporal&&valid){
    vec4 uv=previous(st,raw);
    vec4 prev=texture2D(history,uv.xy);
    float prevZ=viewZ(uv.z);
    float depthTest=abs(prev.a-prevZ)/max(.2,prevZ);
    bool inside=uv.w>0.&&all(greaterThanEqual(uv.xyz,vec3(-1e-6)))&&all(lessThan(uv.xyz,vec3(1.00001)));
    if(inside&&(depthTest<.065||skyPixel(raw)||length(uv.xy-st)<1.6*pixel.x)){
      vec3 avg=vec3(0.),sq=vec3(0.),lo=vec3(1.),hi=vec3(0.);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec3 c=packColor(max(vec3(0.),texture2D(source,st+vec2(x,y)*pixel).rgb)*ao);
        avg+=c;sq+=c*c;lo=min(c,lo);hi=max(c,hi);
      }
      avg/=9.;
      vec3 dev=sqrt(max(vec3(0.),sq/9.-avg*avg))*1.38;
      vec3 a=packColor(current),h=packColor(prev.rgb);
      vec3 mn=max(lo,avg-dev),mx=min(hi,avg+dev);
      h=clamp(h,mn-.002,mx+.002);
      float motion=length((uv.xy-st)/pixel);
      // Thin foliage and dithered LOD transitions alternate between very
      // different depths. At rest, average the coverage instead of treating
      // each alternating background/leaf sample as disocclusion.
      float coverage=(1.-smoothstep(.06,1.1,motion))*smoothstep(.04,.2,depthTest);
      float blend=mix(.866,.61,smoothstep(1.,22.,motion));
      blend*=1.-.38*smoothstep(.17,.55,length(a-h));
      blend=mix(blend,.928,coverage);
      // Rigid reprojection keeps hull detail locked to the surface. Reject
      // old pixels at newly revealed canopy and wing boundaries.
      if(followsBody)blend=mix(.87,.12,smoothstep(.013,.062,depthTest));
      current=unpackColor(mix(a,h,blend));
    }
  }
  gl_FragColor=vec4(min(current,vec3(32000.)),z);
}`;
export const downsample=`
uniform vec2 stepUV;
void main(){
  vec2 v=.775*stepUV;
  vec3 a=texture2D(source,st+v).rgb;
  vec3 b=texture2D(source,st-v).rgb;
  vec3 c=texture2D(source,st+vec2(v.x,-v.y)).rgb;
  vec3 d=texture2D(source,st+vec2(-v.x,v.y)).rgb;
  vec3 center=texture2D(source,st).rgb;
  gl_FragColor=vec4((a+b+c+d)*.1875+center*.25,1.);
}`;
export const upsample=`
uniform vec2 stepUV;
uniform sampler2D fine;
void main(){
  vec2 h=stepUV*.65;
  vec3 x=texture2D(source,st+h).rgb+texture2D(source,st-h).rgb;
  x+=texture2D(source,st+vec2(h.x,-h.y)).rgb+texture2D(source,st+vec2(-h.x,h.y)).rgb;
  gl_FragColor=vec4(mix(texture2D(fine,st).rgb,x*.25,.74),1.);
}`;
export const finish=`
uniform sampler2D bloomTex;
uniform highp sampler3D grade;
uniform float strength, halation, blur, sharpen;
uniform bool photo;
void main(){
  vec2 centered=st-.5;
  float radius2=dot(centered,centered);
  vec3 rgb=texture2D(source,st).rgb;
  vec3 avg=(texture2D(source,st+vec2(pixel.x,0.)).rgb+texture2D(source,st-vec2(pixel.x,0.)).rgb+
            texture2D(source,st+vec2(0.,pixel.y)).rgb+texture2D(source,st-vec2(0.,pixel.y)).rgb)*.25;
  rgb+=clamp((rgb-avg)*sharpen,-.14*rgb,.14*rgb);
  vec2 shift=centered*radius2*pixel*1.2;
  rgb.rb=mix(rgb.rb,vec2(texture2D(source,st+shift).r,texture2D(source,st-shift).b),.46);
  if(photo){
    float focus=readZ(vec2(.5)),z=readZ(st);
    float coc=clamp(10.*abs(1.-focus/max(.01,z)),0.,12.);
    vec3 sum=rgb;float weight=1.;
    float angle=ign(gl_FragCoord.xy)*6.2832;
    for(int i=0;i<22;i++){
      vec2 uv=st+vec2(sin(angle),cos(angle))*pixel*coc*sqrt((float(i)+.5)/22.);
      angle+=2.399963;
      float w=smoothstep(.55,1.,readZ(uv)/z);
      sum+=textureLod(source,uv,0.).rgb*w;weight+=w;
    }
    rgb=sum/weight;
  }else if(blur>.001){
    float z=texture2D(depthTex,st).r;
    vec2 delta=clamp(previous(st,z).xy-st,vec2(-.035),vec2(.035))*blur;
    vec3 sum=rgb;
    for(int i=1;i<=6;i++)sum+=textureLod(source,st+delta*(float(i)/6.-.5),0.).rgb;
    rgb=sum/7.;
  }
  rgb=mix(rgb,texture2D(bloomTex,st).rgb,halation);
  vec2 lensFinish=vec2(.27,.006);
  #ifdef PS_CAMERA
    lensFinish=psCamLens;
  #endif
  rgb*=1.-lensFinish.x*radius2;
  gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
  #ifdef PS_CAMERA
    if(psCamOn>.5){gl_FragColor.rgb=psCamera(gl_FragColor.rgb);}
    else{
      #include <tonemapping_fragment>
    }
  #else
    #include <tonemapping_fragment>
  #endif
  vec3 graded=texture(grade,clamp(gl_FragColor.rgb,0.,1.)*(31./32.)+.5/32.).rgb;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,graded,strength);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(ign(gl_FragCoord.xy+phase)-.5)*lensFinish.y;
}`;
