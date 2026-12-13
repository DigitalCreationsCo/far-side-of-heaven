import {random} from '../layout.js';

// Each cell contains a random impact site and roughness samples. Use one
// 3-D lattice for all scale bands. Nothing is projected from a latitude map.
function ejectaTable(T,seed) {
  const rnd=random(seed^0x46aaf1b7);
  const a=new Uint8Array(64*64*64*4);
  for(let i=0;i<a.length;++i) a[i]=rnd()*256;
  const tex=new T.Data3DTexture(a,64,64,64);
  tex.name='Regolith and impacts';
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.format=T.RGBAFormat;
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

const common=/*glsl*/`
  uniform highp sampler3D strata;
  uniform vec3 sun,shift;
  uniform vec4 basin;
  uniform float radius;
  varying vec3 axis,light,eye;
  const mat3 spin=mat3(.36,.48,-.80,-.80,.60,.0,.48,.64,.60);
  vec4 field(vec3 q) {
    vec3 f=fract(q);
    return textureLod(strata,(floor(q)+f*f*(3.-2.*f)+.5)/64.,0.)*2.-1.;
  }
  float bell(float t) {return exp(-t*t);}


  // A broad terraced impact depression, its raised lip and the central
  // rebound peak. The last two components record excavation and fresh ejecta.
  vec3 crater(float d,float size,float age) {
    float floorMask=1.-smoothstep(.37,.988,d);
    float debris=bell((d-.994)/.149);
    float peak=bell(d*5.1);
    float throwOut=bell((d-1.132)/.35);
    float terrace=bell((d-.69)/.067)*.011;
    float height=.039*debris-.121*floorMask+.061*peak+.013*throwOut+terrace;
    return vec3(size*height*age,age*floorMask,age*(debris+.41*throwOut+.24*peak));
  }

  // Impacts are scattered in a thin shell and projected radially. Eight
  // candidate cells suffice because each centre stays near its cell centre.
  vec3 shower(vec3 n,float scale,float erosion,float wrinkle) {
    vec3 p=n*scale+shift+scale*.382;
    vec3 block=floor(p);
    vec3 f=fract(p);
    vec3 adjacent=step(.5,f)*2.-1.;
    vec3 sum=vec3(0.);
    for(int j=0;j<8;++j) {
      vec3 stepCell=vec3(float(j&1),float((j>>1)&1),float(j>>2))*adjacent;
      vec4 site=textureLod(strata,(block+stepCell+.5)/64.,0.);
      vec3 off=stepCell+site.rgb*.45+.275-f;
      float s=.099+.254*site.a*site.a;
      float z=dot(n,off);
      float d2=max(0.,dot(off,off)-z*z);
      if(abs(z)<.39 && d2<3.08*s*s) {
        float fade=1.-smoothstep(.20,.39,abs(z));
        float a=(.175+.825*site.b)*fade*erosion;
        sum+=crater(sqrt(d2)/s+wrinkle,s/scale,a);
      }
    }
    return sum;
  }

  // Tectonic double ridges and dark cross-cutting fractures.
  vec2 fracture(vec3 n,vec4 a,vec4 b,vec4 c,float footprint) {
    float cut=dot(n,vec3(.62,.79,-.145))+.17*a.g+.044*b.r+.017*c.a;
    float fork=dot(n,vec3(.75,-.49,-.47))+.14*a.r+.039*b.b;
    float d=min(abs(cut),min(abs(fork),abs(cut+.11+.039*b.r)));
    float fissure=bell(d/(.013+footprint));
    float shoulders=bell((d-.023)/(.009+footprint));
    return vec2(fissure,shoulders);
  }

  vec3 surface(vec3 n,float px,out vec4 minerals,out vec4 markings) {
    vec4 a=field(n*3.07+shift);
    vec4 b=field(spin*n*9.17+shift+.6*a.gra);
    vec4 c=field(n*29.61+shift+.31*b.bra);
    vec2 lines=fracture(n,a,b,c,px);
    float wt=1.-smoothstep(.006,.044,px);
    vec3 fault=n-basin.xyz;
    float impact=length(fault)/basin.w+.064*b.a+.023*c.b;
    vec3 large=crater(impact,basin.w,.87);
    vec3 pits=shower(n,1.491,.88,.05*b.r+.026*c.r)
             +shower(n,4.295,.94,.033*c.r);
    if(wt>0.) pits+=wt*shower(n,12.752,1.,.022*c.r);
    #ifdef FRAGMENT_DETAILS
      for(int i=0;i<4;++i) {
        float size=38.91*pow(3.04,float(i));
        float visible=1.-smoothstep(.071,.472,size*px);
        if(visible>.001) pits+=visible*shower(n,size,1.,0.);
      }
    #endif
    // The ice has been resurfaced. Ancient highlands are nearly saturated.
    float h=.0072*a.r+.0031*b.g+.0018*c.b*wt;
    vec3 shape=vec3(1.);
    #if BODY==0
      pits*=.26;
      large*=.52;
      h=h*.45+(.0021*lines.y-.004*lines.x)*wt;
    #elif BODY==1
      shape=vec3(1.058,.857,.957);
      float spall=abs(dot(n,vec3(.56,-.789,.21))+.19*a.g);
      h+=.062*a.a+.03*b.r+.021*c.g*wt-.042*bell(spall/.12);
      pits*=1.23;
    #else
      h*=1.54;
    #endif
    pits+=large;
    h+=pits.x;
    minerals=vec4(a.b+.38*b.a+.17*c.r,lines,pits.z);
    markings=vec4(impact,pits.y,a.a+.49*b.r,c.r);
    return shape*n*(1.+h);
  }
`;

const vertex=/*glsl*/`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${common}
  void main() {
    axis=normalize(position);
    vec4 minerals,markings;
    vec3 body=surface(axis,0.,minerals,markings)*radius;
    vec4 world=modelMatrix*vec4(body,1.);
    light=normalize(sun*mat3(modelMatrix));
    eye=(cameraPosition-world.xyz)*mat3(modelMatrix)/radius;
    gl_Position=projectionMatrix*viewMatrix*world;
    #include <logdepthbuf_vertex>
  }
`;

const fragment=/*glsl*/`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #define FRAGMENT_DETAILS
  ${common}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n=normalize(axis);
    vec3 L=normalize(light),V=normalize(eye);
    float px=max(length(dFdx(n)),length(dFdy(n)));
    vec4 minerals,markings;
    vec3 p=surface(n,px,minerals,markings);
    // Smaller shadowing ridges progressively resolve down to metre scales.
    float fine=0.,grain=0.;
    vec3 q=spin*n*78.+shift;
    float freq=78.,weight=.49;
    for(int i=0;i<10;++i) {
      float visible=1.-smoothstep(.3,1.24,px*freq);
      if(visible<=0.) break;
      vec4 v=field(q);
      fine+=visible*(.31-abs(v.a)+.21*v.r)*.068/freq;
      grain+=visible*(v.b+.42*v.g)*weight;
      weight*=.81;
      q=spin*(q+v.rgb*.18)*2.33+5.17;
      freq*=2.33;
    }
    #if BODY==1
      fine*=2.7;
    #endif
    vec3 ground=p+n*fine;
    vec3 N=cross(dFdx(ground),dFdy(ground));
    N=normalize(N*(dot(N,n)<0.?-1.:1.)+n*1.e-13);
    // Rays from the youngest impact basin taper and feather through the
    // fractured highlands. The noise is constant along each radial track.
    vec3 d=n-basin.xyz;
    vec3 az=normalize(d-basin.xyz*dot(d,basin.xyz)+vec3(1.e-7));
    float rays=field(az*19.+shift).g+.37*field(az*51.+shift).b;
    float scatter=smoothstep(.27,1.,rays+.23*grain)*bell((markings.x-1.12)/1.26);
    scatter*=smoothstep(.76,1.13,markings.x)*(1.-smoothstep(.012,.053,px));
    float mare=smoothstep(-.22,.19,minerals.x+.18*grain);
    float dark=clamp(markings.y,0.,1.);
    float fresh=clamp(minerals.w*(.61+.33*dot(N,L)+.19*grain)+.69*scatter,0.,1.);
    vec3 alb;
    #if BODY==0
      alb=mix(vec3(.125,.295,.395),vec3(.798,.881,.875),mare);
      alb=mix(alb,vec3(.49,.218,.088),smoothstep(.16,.64,markings.z)*.65);
      float threads=abs(minerals.x+.19*grain);
      float salts=1.-smoothstep(.011,.055+px,threads);
      alb=mix(alb,vec3(.8,.92,.98),minerals.z*.66);
      alb=mix(alb,vec3(.28,.078,.033),max(salts*.61,minerals.y*(.53+.23*grain+.17*markings.w)));
      alb=mix(alb,vec3(.81,.94,1.),fresh*.66);
    #elif BODY==1
      alb=mix(vec3(.040,.045,.062),vec3(.209,.135,.095),mare);
      alb=mix(alb,vec3(.287,.237,.205),fresh*.83);
      alb*=.92+.27*markings.z;
    #else
      alb=mix(vec3(.144,.138,.147),vec3(.47,.421,.36),mare);
      alb=mix(alb,vec3(.636,.6,.565),fresh*.8);
      alb*=.96+.105*markings.z;
    #endif
    alb*=max(.51,1.+.28*grain+.096*markings.w-.2*dark);
    float mu=dot(n,L),nl=max(dot(N,L),0.),nv=max(dot(N,V),.001);
    // Lunar photometry blends diffuse scattering with a porous single-
    // scattering layer. A finite stellar disc softens the shadow boundary.
    float direct=smoothstep(-.043,.030,mu);
    float retro=pow(max(0.,dot(V,L)),18.);
    float visibility=smoothstep(-.016,.015,nl-.007);
    float occlusion=1.-dark*.58*(1.-smoothstep(.0,.42,mu));
    float incidence=.59*nl+.41*nl/max(.051,nl+nv);
    vec3 key=vec3(1.57,1.477,1.355)*incidence*direct*occlusion*(1.+.29*retro);
    vec3 bounce=vec3(.062,.092,.168)*(.73+.26*N.y)+vec3(.12,.049,.019)*max(-N.x,0.);
    vec3 lightOut=alb*(key+bounce);
    #if BODY==0
      vec3 H=normalize(V+L);
      float nh=max(0.,dot(N,H));
      float frost=pow(nh,51.)*max(0.,1.-minerals.y);
      lightOut+=vec3(.14,.21,.29)*frost*direct*visibility;
    #endif
    gl_FragColor=vec4(max(vec3(0.),lightOut),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeSatellites({THREE:T,quality='preview',seed=73193,sun}) {
  const texture=ejectaTable(T,seed);
  const rng=random(seed^0x7c15e);
  const names=['Rift ice and iron deposits','Carbonaceous basalt moonlet','Ancient regolith and impact rays'];
  const centres=[[.74,.35,.62,.231],[.39,.65,.59,.345],[.57,.64,.61,.285]];
  const segments=quality==='final'?192:120;
  return [910000,285000,1180000].map((radius,i)=>{
    const [x,y,z,w]=centres[i];
    const size=Math.hypot(x,y,z);
    const basin=new T.Vector4(x/size,y/size,z/size,w);
    const shift=new T.Vector3(57*rng(),57*rng(),57*rng());
    const geometry=new T.SphereGeometry(radius,segments,segments/2);
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),radius*1.22);
    const material=new T.ShaderMaterial({
      name:names[i],
      uniforms:{
        sun:{value:sun},radius:{value:radius},strata:{value:texture},
        basin:{value:basin},shift:{value:shift}
      },
      defines:{BODY:i},
      vertexShader:vertex,fragmentShader:fragment,
    });
    const moon=new T.Mesh(geometry,material);
    moon.name=names[i];
    moon.userData.radius=radius;
    return moon;
  });
}
