// Integrate scattered sunlight in projected depth. For a sample t along
// the line to the sun, moving its depth back onto the view ray multiplies
// it by (1-t). This distinguishes a near frond from a more distant tower.
export const solarShafts = /* glsl */`
  uniform vec2 disc, aspect;
  uniform float glare;
  vec2 lightPath(vec2 p,float t,float path){
    float z=textureLod(depthMap,p,0.).r;
    float linearZ=planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
    float exposed=(1.-t)*linearZ/max(.12,path);
    return vec2(mix(smoothstep(.05,.89,exposed)*.74,1.,step(.9999999,z)),
                smoothstep(8.,33.,linearZ));
  }
  vec3 shafts(float z,float depth){
    vec2 delta=disc-uv0;
    float radius=length(delta*aspect);
    float low=1.-smoothstep(.21,.68,uSunDir.y);
    float gain=glare*uVolumeGains.x*smoothstep(.55,12.,depth);
    if(gain<.001 || radius>.97)return vec3(0.);
    float path=min(950.,depth);
    float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float visible=0.;
    for(int i=0;i<9;i++){
      float a=float(i)*2.39996323;
      vec2 uv=disc+vec2(cos(a),sin(a))*sqrt(float(i)+.5)*.0019/aspect;
      visible+=step(.9999999,textureLod(depthMap,uv,0.).r);
    }
    visible/=9.;
    float sum=0.;
    vec2 inner=vec2(0.);
    for(int i=0;i<56;i++){
      // Concentrate samples near the light. The outer samples separate
      // parallel gaps between towers which share a distant vanishing point.
      float r=1.-(float(i)+dither)/56.;
      float t=.971*(1.-r*r);
      vec2 exposed=lightPath(uv0+delta*t,t,path);
      sum+=exposed.x;
      if(i>=23)inner+=exposed;
    }
    sum/=56.;
    inner/=33.;
    vec2 tangent=vec2(-delta.y/aspect.x,delta.x*aspect.x);
    vec2 flank=vec2(0.);
    for(int i=0;i<16;i++){
      float r=1.-(float(i)+.5)/16.;
      float t=.971*(1.-.59*r*r);
      vec2 p=uv0+delta*t;
      vec2 w=tangent*(.135*(1.-t)+.005);
      flank+=lightPath(p+w,t,path)+lightPath(p-w,t,path);
    }
    flank/=32.;
    // Keep a shaft where it crosses an occluding facade. Remove most
    // common-mode light from a clear sky and the broad solar penumbra.
    float opening=max(0.,inner.x-flank.x);
    float ray=sum*(.25+.75*inner.x);
    // Strongest forward scatter is at a break in the skyline. The
    // ordinary sky and solidly shaded facades should stay clear.
    float closeRange=1.-smoothstep(42.,245.,depth);
    float cut=.041+(2.35+2.2*closeRange)*opening+(.61+.31*closeRange)*(1.-sum)*inner.x;
    float sky=step(.9999999,z);
    float veil=ray*cut*(1.-.52*sky);
    float forward=exp(-3.05*radius)*(1.-smoothstep(.71,.97,radius));
    float cloud=.36+.64*cloudAt(uSunDir).a;
    float scatter=(.021+.384*low)*veil*forward*(.65+.35*visible);
    // Nearby fronds block only a short part of the path. Preserve
    // those narrow cuts even with a distant facade behind the canopy.
    float fan=max(0.,inner.y-flank.y)*smoothstep(.18,.64,inner.y);
    scatter+=fan*(.043+.295*low)*exp(-radius*2.45)*smoothstep(1.,6.,depth);
    float glow=.012*visible*exp(-11.*radius);
    return uSunColor*(gain*cloud*(scatter+glow));
  }
`;

// A cone is specified by starting radius and broadening per metre. Clip
// against both end planes and the first solid surface. Evaluate a Gaussian
// line integral about the closest approach, with the local cone radius.
export const controlledShafts = /* glsl */`
  uniform vec3 apertureAxis;
  uniform float aperturePower;
  uniform vec4 gaps[8];
  uniform int gapCount;
  float columnLight(vec3 ray,float depth,vec3 origin,vec3 axis,float reach,
                    vec2 width,out float s,out float t){
    vec3 rel=eye-origin;
    float c=dot(ray,axis),offset=dot(rel,axis);
    vec2 ends=(vec2(0.,reach)-offset)/(abs(c)<.00001?.00001:c);
    float lo=max(0.,min(ends.x,ends.y));
    float hi=min(depth,max(ends.x,ends.y));
    s=0.;t=0.;
    if(hi<=lo)return 0.;
    float sin2=max(.00001,1.-c*c);
    float nearest=(c*offset-dot(rel,ray))/sin2;
    t=clamp(nearest,lo,hi);
    s=clamp(offset+c*t,0.,reach);
    vec3 radial=rel+ray*t-axis*s;
    float radius=width.x+width.y*s;
    float r2=dot(radial,radial)/(radius*radius);
    if(r2>7.)return 0.;
    float chord=min((hi-lo)/radius,1.73*inversesqrt(sin2));
    float light=exp(-r2*1.72)+.16*exp(-r2*.48);
    return light*min(2.22,chord*.57);
  }

  // Long raking sunlight below the transfer bridges. The projected
  // openings still contribute when the solar disc leaves the viewport.
  vec3 spireLight(vec3 ray,float depth){
    float h=uSunDir.y;
    float gain=uVolumeGains.x*smoothstep(.018,.094,h)*(1.-smoothstep(.31,.57,h));
    if(gain<.001 || depth<38. || gapCount==0 || (eye.y>800. && ray.y>=0.))return vec3(0.);
    float energy=0.;
    float forward=max(0.,dot(ray,uSunDir));
    for(int i=0;i<8;i++){
      if(i>=gapCount)break;
      vec3 origin=gaps[i].xyz+uSunDir*135.;
      float reach=min(2650.,origin.y/h);
      float s,t;
      float chord=columnLight(ray,depth,origin,-uSunDir,reach,vec2(gaps[i].w,.015),s,t);
      if(chord<=0.)continue;
      vec3 p=eye+ray*t;
      vec3 tc=p*.002+vec3(uTime*.003,0.,-uTime*.0017);
      vec4 cloud=textureLod(vapour,tc,0.);
      float mist=.35+cloud.r*.73+cloud.a*.5;
      float fade=smoothstep(0.,165.,s)*(1.-smoothstep(.61,1.,s/reach));
      float shaft=chord*mist*fade*exp(-s*.00046-t*.00028);
      energy+=shaft*smoothstep(0.,90.,t)*smoothstep(2.,44.,p.y);
    }
    vec3 tint=vec3(.96,1.13,1.37)*uSunColor;
    float phase=.032+.048*forward*forward;
    return gain*phase*tint*energy/(1.+.44*energy);
  }

  vec3 canopyLight(vec3 ray,float depth){
    float gain=uLattice*uVolumeGains.y;
    if(gain<.002 || (eye.y>940. && ray.y>0.))return vec3(0.);
    vec3 axis=normalize(vec3(-.193,-1.,.085));
    float energy=0.;
    // Selected junctions on successive rows of the same 184 m hex grid
    // as weatherGrid(). Each fan is swept westward by the marine wind.
    for(int i=0;i<16;i++){
      float k=float(i);
      float row=floor(k*.25)-1.;
      vec2 vertex=vec2(4.+2.*mod(k,4.)+mod(row+1.,2.),1.7320508*row+.5773503);
      vec3 origin=vec3(vertex.x*184.,898.,vertex.y*184.);
      float s,t;
      float chord=columnLight(ray,depth,origin,axis,883.,vec2(15.,.092),s,t);
      if(chord<=0.)continue;
      float pulse=.5+.5*cos(k*2.39996+systemPhase*6.283185+uTime*.174);
      vec3 p=eye+ray*t;
      float fall=smoothstep(curtainX,curtainX+39.,p.x)*(1.-smoothstep(413.,883.,s));
      float grain=textureLod(vapour,p*.0023+vec3(0.,uTime*.013,0.),0.).r;
      float flash=uLightning*exp(-distance(origin,uLightningOrigin)*.002);
      float fade=exp(-t*.00045-s*.00113);
      energy+=chord*fade*fall*(.31+1.37*pulse+2.4*flash)*(.51+grain);
    }
    return vec3(.089,.218,.258)*energy*gain;
  }

  vec3 apertureLight(vec3 ray,float depth){
    float gain=aperturePower*uVolumeGains.z;
    if(gain<.001 || max(eye.y,eye.y+ray.y*depth)<535.)return vec3(0.);
    float s,t;
    vec3 centre=vec3(108.,2580.,583.);
    float chord=columnLight(ray,depth,centre,apertureAxis,4950.,vec2(103.,.048),s,t);
    if(chord<=0.)return vec3(0.);
    vec3 p=eye+ray*t;
    float density=textureLod(vapour,p*.001+vec3(uTime*.009,.05,0.),0.).r;
    float fall=exp(-s*.00056-t*(.00012+.00038*cover))*(1.-smoothstep(3200.,4950.,s));
    float pulse=.89+.11*cos(systemPhase*6.283185-s*.003);
    float w=chord*fall*pulse*(.61+density)*gain;
    // The gold emitter sits between two ion-blue collars.
    vec3 colour=mix(vec3(.54,.36,.183),vec3(.151,.346,.461),smoothstep(0.,725.,s));
    return colour*w;
  }
`;
