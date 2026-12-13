import * as THREE from 'three';

// The visor sees a low horizon of illuminated planet, a gold sun and reflected
// poles, deck markings and overhead worklights. All reflection directions are
// reconstructed per fragment, keeping the reflections stable during a dolly.
const optics=new Map();
export function visorFinish(inBay) {
  if(optics.has(inBay))return optics.get(inBay);
  const material=new THREE.MeshStandardMaterial({color:0x251811,metalness:.86,roughness:.158,side:THREE.DoubleSide});
  material.name='EVA / vapour-deposited solar filter';
  material.customProgramCacheKey=()=>inBay?'crew-visor-rail':'crew-visor-sky';
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 shield;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      shield=position;
    `);
    shader.fragmentShader='varying vec3 shield;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 rv=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float f=1.-max(0.,dot(normal,normalize(vViewPosition)));
      float a=atan(rv.z,rv.x);
      float limb=rv.y+.145+sin(a*2.7)*.056;
      float horizon=exp(-abs(limb)*19.);
      vec3 sky=vec3(.008,.016,.039)+pow(abs(rv.y),3.)*vec3(.075,.13,.25);
      vec3 water=vec3(.087,.17,.27)*(.86+.14*sin(44.*rv.y+sin(a*15.)*1.8));
      vec3 env=mix(water,sky,smoothstep(-.021,.022,limb))+horizon*vec3(.87,1.13,1.28);
      float deck=1.-smoothstep(-.462,-.45,rv.y);
      vec2 plane=rv.xz/max(.025,abs(rv.y));
      vec2 tile=abs(fract(plane*vec2(1.7,2.8))-.5);
      float grout=smoothstep(.45,.492,max(tile.x,tile.y));
      vec3 apron=vec3(.112,.157,.198)*(.85-.69*grout);
      apron+=vec3(1.85,.76,.18)*(1.-smoothstep(.024,.038,abs(plane.y-.35)));
      float sockets=smoothstep(.432,.452,tile.x)*smoothstep(.23,.25,tile.y);
      apron+=vec3(.39,.58,.76)*sockets*(.58+.35*sin(3.*a+1.4));
      apron+=vec3(.145,.27,.31)*(1.-smoothstep(.03,.048,abs(plane.x+.48)));
      apron*=.74+.25*cos(a*7.+rv.y*4.);
      env=mix(env,apron,deck);
      ${inBay?`
      // Inside the pressure bay the ceiling and sidewall interrupt the sky.
      // A pair of cyan launch rails pass through the reflected deck instead.
      vec3 wall=vec3(.013,.025,.048)+vec3(.025,.035,.047)*max(rv.y,0.);
      float strut=smoothstep(.39,.427,abs(fract(a*3.18)-.5));
      wall*=1.-.49*strut;
      float gallery=(1.-smoothstep(.031,.053,abs(rv.y-.168)))*(1.-strut);
      wall+=vec3(.28,.70,1.01)*gallery;
      float lampRow=(1.-smoothstep(.009,.021,abs(rv.y+.058)))*(1.-strut);
      wall+=vec3(.47,.67,.79)*lampRow;
      float ramp=1.-smoothstep(-.278,-.239,rv.y);
      float rail=1.-smoothstep(.035,.063,abs(abs(plane.x-.65)-.47));
      vec3 floorW=vec3(.033,.052,.086)*(.72-.49*grout);
      floorW+=rail*vec3(.4,1.27,2.14)*(.64+.29*cos(plane.y*14.));
      floorW+=vec3(.075,.105,.128)*sockets;
      env=mix(wall,floorW,ramp);
      float canopy=smoothstep(.39,.42,rv.y);
      float strips=smoothstep(.28,.35,abs(fract(plane.x*1.44)-.5))*smoothstep(.11,.132,abs(fract(plane.y*1.21)-.5));
      env+=vec3(2.37,2.18,1.95)*strips*canopy*(.65+.31*sin(plane.x*4.));
      float panel=1.-smoothstep(.235,.257,abs(a+.181));
      env+=panel*(1.-smoothstep(.18,.204,abs(rv.y+.08)))*vec3(2.8,1.65,.39);
      `:''}
      float gleam=max(dot(rv,normalize(vec3(.63,.52,-.6))),0.);
      env+=vec3(1.,.79,.48)*(.8*pow(gleam,36.)+36.*pow(gleam,500.));
      vec3 film=mix(vec3(1.37,.57,.15),vec3(.45,.68,1.),smoothstep(.05,.6,f));
      ${inBay?'film=mix(vec3(.64,.81,1.28),vec3(1.05,.61,.26),smoothstep(.08,.68,f));':''}
      float noise=fract(sin(dot(floor(shield.xy*2030.),vec2(17.095,72.261)))*43758.54);
      outgoingLight=outgoingLight*.44+env*film*(.83+.084*noise)+vec3(.013,.005,.0008);
      #include <opaque_fragment>
    `);
  };
  optics.set(inBay,material);
  return material;
}
