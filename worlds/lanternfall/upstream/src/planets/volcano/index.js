import { lakes, vents } from '../layout.js';

// Centre positions and radii in kilometres. Keep the sites in 3D so that
// fractures, deposits and extrusion fields have no map seam at the poles.
function paterae(T, radius, rand) {
  const site = (x,y,z,r) => {
    const d=radius/Math.hypot(x,y,z);
    return new T.Vector4(x*d,y*d,z*d,r);
  };
  const list = [
    site(0,1,-.0006,13), site(.231,1,-.118,84), site(-.32,1,.25,52),
    site(.04,1,.485,41), site(-.06,1,-.695,44), site(-.63,.2,1,69),
    site(.164,.25,1,54), site(-.225,-.464,1,46), site(.54,-.47,1,33)
  ];
  for (let i=0; i<2000 && list.length<124; ++i) {
    const z = 1-2*rand(), a=rand()*2*Math.PI, d=Math.sqrt(1-z*z);
    const s=site(d*Math.sin(a),d*Math.cos(a),z,11+rand()**2*48);
    if (list.every(c => (c.x-s.x)**2+(c.y-s.y)**2+(c.z-s.z)**2 > (2.88*(c.w+s.w))**2))
      list.push(s);
  }
  return list;
}

function strata(T,rand) {
  // Sub-kilometre slopes need height interpolation finer than one byte.
  const texels = new Uint16Array(64**3*4);
  for (let i=0; i<texels.length; i++) texels[i] = T.DataUtils.toHalfFloat(rand());
  const tex = new T.Data3DTexture(texels,64,64,64);
  tex.format=T.RGBAFormat;
  tex.type=T.HalfFloatType;
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.name='Lava province lattice';
  tex.needsUpdate=true;
  return tex;
}

const shared=/* glsl */`
  uniform highp sampler3D province;
  uniform vec4 centres[SITES];
  uniform vec3 sunlight;
  uniform float R;
  varying vec3 radial, toEye, toSun;
  const mat3 warp=mat3(.36, .48, -.8, -.8, .6, .0, .48, .64, .6);
  vec4 f(vec3 p) {
    vec3 a=fract(p);
    return textureLod(province,(floor(p)+a*a*(3.-2.*a)+.5)/64.,0.)*2.-1.;
  }
  float gauss(float d) {return exp(-d*d);}
  vec4 basin(vec3 p) {
    float best=1.e10;
    vec4 seed=centres[0];
    for(int i=0;i<SITES;i++) {
      vec4 c=centres[i]; vec3 diff=p-c.xyz;
      float k=dot(diff,diff)/(c.w*c.w);
      if(k<best) {best=k; seed=c;}
    }
    return seed;
  }
  // Base relief in km. Several steep thrust belts cut through low-relief
  // provinces. Each patera has broad shoulders and an inner collapse scarp.
  float geology(vec3 p,vec4 site,out vec4 a,out vec4 b,out vec4 c,
                out float radius,out float mountains,out vec3 ray) {
    a=f(p/534.+21.63);
    b=f(warp*p/216.+.73*a.bgr+6.17);
    c=f(p/76.+.72*b.gba+7.6);
    vec4 d=f(warp*p/29.+.56*c.rag);
    float split=b.g+.44*a.r+.24*c.b+.097*d.a;
    mountains=gauss(split*8.)*smoothstep(-.38,.52,c.r+.36*a.g+.37*d.b);
    float base=.71*a.r+.8*b.z+.93*c.w+.31*d.z+8.4*mountains;
    vec3 uv=(p-site.xyz)/site.w;
    vec3 axis=normalize(site.xyz);
    vec3 e=normalize(cross(axis,abs(axis.z)<.86?vec3(0.,0.,1.):vec3(0.,1.,0.)));
    vec3 w=uv+e*dot(uv,e)*(.14+.36*a.a);
    w+=.18*c.xyz+.14*d.xyw;
    radius=length(w);
    ray=w/max(.0002,radius);
    float hood=gauss(radius*.68);
    float wall=gauss((radius-1.08)*5.6);
    float depth=1.-smoothstep(.76,1.,radius);
    float cone=(.093*hood+.033*wall-.097*depth)*site.w;
    float polar=smoothstep(2.,19.,length(p-centres[0].xyz));
    return (base*(1.-.81*depth)+cone)*polar;
  }
`;

const vertexShader=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${shared}
  void main() {
    vec3 n=normalize(position),p=n*R;
    vec4 seed=basin(p),a,b,c;
    float d,mountains; vec3 ray;
    float h=geology(p,seed,a,b,c,d,mountains,ray);
    vec3 v=n*((R+h)*1000.);
    radial=n;
    toEye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-v;
    toSun=sunlight*mat3(modelMatrix);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${shared}
  uniform vec4 baths[NBATH];
  uniform vec2 jets[NJET];
  uniform float phase;
  // Weighted area under a hot fracture. When it shrinks below the angular
  // size of a pixel spread the flux across that pixel rather than aliasing.
  float fracture(float d,float w,float px) {
    float kernel=sqrt(w*w+px*px);
    return gauss(d/kernel)*(w/kernel);
  }
  vec3 planck(float K) {
    return 6.5*vec3(1.,2.305,5.643)*exp(vec3(13.020)-vec3(22135.,26160.,31278.)/K);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n=normalize(radial),view=normalize(toEye),L=normalize(toSun);
    vec3 p=n*R, dx=dFdx(p), dy=dFdy(p);
    float px=max(.0002,max(length(dx),length(dy)));
    vec4 seed=basin(p),a,b,c;
    float d,mountains; vec3 ray;
    float h=geology(p,seed,a,b,c,d,mountains,ray);
    float age=fract(seed.w*.917+.177);
    float polar=1.-smoothstep(2.3,12.,length(p-centres[0].xyz));
    vec4 plates=f(warp*p/38.+.4*c.xyz+17.);
    vec4 rifts=f(p/12.3+.63*plates.gba+12.);
    vec4 breccia=f(warp*p/4.7+.52*rifts.gra);
    float mantle=0., ash=0., uplift=0., frost=0.;
    float amp=1., wave=8.8;
    vec3 q=p/wave+.42*rifts.agr;
    for(int i=0; i<DETAIL; i++) {
      vec4 noise=f(q);
      float weight=1.-smoothstep(.3,1.2,px/wave);
      mantle+=amp*noise.r*weight;
      ash+=amp*noise.a*weight;
      frost+=amp*(1.-abs(noise.g))*weight;
      uplift+=wave*(.28-abs(noise.b))*.088*weight;
      q=warp*(q+.22*noise.agr)*2.19+15.9;
      amp*=.664;
      wave/=(2.19);
    }
    float fissure=c.g+.48*plates.a+.18*rifts.r+.086*breccia.b+.045*ash;
    float slab=abs(fissure);
    float linear=1.-smoothstep(.02,.105,slab);
    float terrace=pow(max(0.,1.-abs(plates.r+.36*rifts.b+.17*mantle)),4.);
    float provinceMask=smoothstep(-.29,.47,b.a+.52*c.r);
    float relief=h+(.74+1.41*mountains)*uplift+.68*terrace*provinceMask-.29*linear;
    // Directional tensile cracks and drained flow channels follow the rim,
    // becoming intermittently buried beneath fresh deposits.
    float dpx=px/seed.w;
    // Rivulets branch around buried ridges. Vary the direction and width
    // down the slope so ejecta taper into irregular, intersecting tongues.
    vec3 polarField=(p-seed.xyz)/seed.w;
    vec4 ridges=f(warp*polarField*2.84+.45*breccia.rgb);
    vec4 banks=f(polarField*8.67+.74*ridges.rgb+.095*mantle);
    vec4 gravel=f(warp*polarField*29.3+.85*banks.abg+.29*ridges.bga);
    float exposedScale=1.-smoothstep(.035,.28,dpx);
    vec3 bearing=ray+exposedScale*(.173*ridges.brg+.066*banks.gba+.021*gravel.agr);
    vec4 rays=f(bearing*6.7+.32*plates.agr+.11*rifts.bgr);
    vec4 fine=f(bearing*23.1+.24*rifts.agr+.56*rays.xyz);
    float rr=d+.073*plates.r+.056*rifts.a+.025*ash
             +exposedScale*(.251*ridges.g+.138*banks.x+.061*gravel.w);
    float floorMask=1.-smoothstep(.74,.94,rr);
    float wall=gauss((rr-1.05)*8.);
    float influence=1.-smoothstep(1.04,2.86,d);
    float spokes=rays.b+.37*fine.g+.14*mantle;
    float lengths=1.1+.91*max(.0,1.+spokes)+.23*c.a;
    float fans=1.-smoothstep(lengths-.18,lengths+.15,rr);
    float wash=spokes+.24*rifts.g+.085*ash+exposedScale*(.16*banks.g+.149*gravel.z);
    float lobes=fans*smoothstep(.11,.42,wash)*influence;
    float plume=gauss((rr-1.94-.28*spokes-.12*plates.r)*3.7)*influence;
    float rimDust=gauss((rr-1.31-.14*spokes)*4.2);
    float radialCrack=fracture(spokes-.437,.038,.84*dpx)*fans*influence;
    relief+=influence*(.34*spokes-.67*lobes-.35*radialCrack)*(1.-floorMask);
    // Slope from the continuously sampled elevation field in km. The mesh
    // handles large silhouettes while the derivative captures smaller scarps.
    vec3 N=normalize(cross(dx+n*dFdx(relief),dy+n*dFdy(relief))+1.e-10*n);
    if(dot(N,n)<0.) N=-N;
    float orbital=smoothstep(.09,.66,px);
    if (orbital<1.) {
      // Integrate the large-scale gradients across a fixed footprint. This
      // keeps velocity and foreshortening out of the orbital relief normals.
      vec3 east=normalize(cross(n,abs(n.x)<.93?vec3(1.,0.,0.):vec3(0.,0.,1.)));
      vec3 north=cross(n,east);
      vec4 u,v,w;
      float width,slope; vec3 unused;
      vec3 E=east*.45, F=north*.45;
      float x=geology(p+E,seed,u,v,w,width,slope,unused)-geology(p-E,seed,u,v,w,width,slope,unused);
      float y=geology(p+F,seed,u,v,w,width,slope,unused)-geology(p-F,seed,u,v,w,width,slope,unused);
      vec3 rubble=.28*breccia.gbr+.19*f(p*.74+.4*breccia.xyz).xyz+.15*f(p*2.57+rifts.bgr).xyz;
      rubble+=.08*f(p*7.14).yzx*(1.-smoothstep(.025,.11,px));
      vec3 broad=normalize(n-east*x/.9-north*y/.9+rubble);
      N=normalize(mix(broad,N,orbital));
    }
    vec3 normal=normalize(mix(n,N,.87));
    float slope=1.-clamp(dot(normal,n),0.,1.);
    float sunCos=dot(n,L), diffuse=max(0.,dot(normal,L));
    float dawn=smoothstep(-.052,.093,sunCos);
    float grazing=1.-clamp(dot(n,view),0.,1.);
    // Yellow orthorhombic sulphur, oxidised ejecta, pale SO2 cold traps.
    float yellow=.56*a.b+.38*b.b+.32*c.r+.21*plates.z+.136*rifts.g+.068*mantle;
    vec3 ochre=mix(vec3(.42,.132,.032),vec3(.851,.592,.085),smoothstep(-.56,.26,yellow));
    float oxide=smoothstep(.07,.53,-.47*b.r+.42*c.g+.28*a.g+.19*plates.a+.13*ash);
    ochre=mix(ochre,vec3(.395,.058,.017),oxide*.8);
    float salt=.51*a.g+.38*b.a+.52*c.b+.28*plates.r+.15*rifts.g+.09*mantle;
    float dust=smoothstep(.023,.53,salt+.66*rimDust+.05*frost-.7*slope);
    vec3 crust=mix(ochre,vec3(.962,.825,.533),dust*.90);
    crust=mix(crust,vec3(.58,.067,.013),clamp(plume*(.84+.32*age),0.,1.));
    crust=mix(crust,vec3(.91,.613,.125),polar*.62);
    float apron=1.-smoothstep(.055,.157,slab+.035*ash);
    float flow=max(lobes,.92*apron*smoothstep(-.3,.36,plates.r+.49*c.g));
    float scoria=smoothstep(.22,.57,slope+.26*mountains);
    float resurfaced=exposedScale*smoothstep(-.21,.77,ridges.a+.52*banks.z+.384*gravel.r+.12*ash);
    float basalt=max(max(flow,scoria),max(floorMask*(1.-.77*resurfaced),wall*.42));
    vec3 rock=mix(vec3(.016,.012,.018),vec3(.116,.079,.066),clamp(.32+.36*ash+.24*rifts.r,0.,1.));
    rock*=1.+exposedScale*(.26*ridges.z+.38*banks.a+.32*gravel.g);
    vec3 albedo=mix(crust,rock,basalt)*clamp(.94+.17*mantle+.08*breccia.r,.47,1.42);
    // Erupting pore chains separated by older dark plates. Match the
    // low-altitude lake ellipses for an orbit directly over the flight site.
    float activity=smoothstep(.23,.83,age+.24*plates.r);
    float basinHeat=fracture(rr-.746,.042,.72*dpx)*(.72+.24*rays.r);
    basinHeat+=floorMask*smoothstep(.15,.74,rifts.a+.42*breccia.z+.34*ash)*.64;
    float vents=(basinHeat+radialCrack*.91)*activity;
    float channel=fracture(slab,.013,.024*px);
    float hot=channel*smoothstep(.18,.54,plates.r+c.g*.41)*smoothstep(.05,.57,b.g+.57*c.b);
    hot=(hot+.84*vents)*(1.-polar);
    if(polar>.001) {
      float pool=0.;
      for(int i=0;i<NBATH;i++) {
        vec4 l=baths[i];
        float rim=length((p.xz-l.xy)/l.zw)+.072*ash;
        pool=max(pool,1.-smoothstep(.78,1.08,rim));
      }
      for(int i=0;i<NJET;i++) {
        pool=max(pool,1.-smoothstep(.017,.058,length(p.xz-jets[i])));
      }
      hot+=pool*clamp(.54+.34*ash,.19,1.);
      albedo=mix(albedo,rock,pool);
    }
    float T=1572.+81.*rifts.b+43.*mantle+22.*sin(phase+rifts.g*4.2);
    vec3 heat=planck(clamp(T,1260.,1740.))*hot;
    float occlusion=clamp(.93-.19*wall-.25*floorMask+.09*ash-.42*slope,.31,1.);
    vec3 direct=vec3(1.57,1.43,1.24)*diffuse*dawn;
    vec3 bounce=vec3(.094,.105,.17)*(.69+.31*n.y);
    vec3 color=albedo*(direct+occlusion*bounce);
    vec3 reflected=vec3(.015,.019,.04)*(.67+.33*n.y);
    color+=reflected*(.46+.54*grazing)+heat;
    color+=vec3(.35,.055,.007)*activity*influence*(floorMask+.28*lobes);
    gl_FragColor=vec4(max(vec3(0.),color),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeVolcano({THREE:T,quality,seed=73193,sun,radius}) {
  let state=(seed^0x748dbe97)>>>0;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  const sites=paterae(T,radius*.001,random);
  const shader=new T.ShaderMaterial({
    name:'Sulphur provinces and extrusive paterae',
    uniforms:{
      R:{value:radius*.001}, sunlight:{value:sun}, centres:{value:sites},
      phase:{value:0},province:{value:strata(T,random)},
      baths:{value:lakes.map(({x,z,rx,rz})=>new T.Vector4(x,z,rx,rz).multiplyScalar(.001))},
      jets:{value:vents.map(({x,z})=>new T.Vector2(.001*x,.001*z))}
    },
    defines:{SITES:sites.length,DETAIL:quality==='final'?10:8,NBATH:lakes.length,NJET:vents.length},
    vertexShader,fragmentShader
  });
  function sphere(segments) {
    const mesh=new T.SphereGeometry(radius,segments,segments/2);
    mesh.rotateX(Math.PI/2);
    mesh.deleteAttribute('normal');
    mesh.deleteAttribute('uv');
    mesh.boundingSphere=new T.Sphere(new T.Vector3(),radius+24000);
    return mesh;
  }
  const distant=sphere(80), orbital=sphere(quality==='final'?512:320);
  const object=new T.Mesh(distant,shader);
  object.name='Volcanic moon';
  object.userData.paterae=sites.length;
  return {object,update(t,cameraPos) {
    object.geometry=object.position.length()>radius*15?distant:orbital;
    shader.uniforms.phase.value=(t%48)*Math.PI/4;
  }};
}
