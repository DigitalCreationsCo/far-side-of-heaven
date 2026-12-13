import * as THREE from 'three';

// Axial shock stations in the Warden frame. The ventral compression region
// follows the keel more closely than the upper surface over the bubble canopy.
// z, half span, top, bottom, outward movement of each wing per deployment unit.
const bow = [
  [-10.07, .002, -.188,-.192,0],
  [-10.03, .234, .01,-.39,0],
  [-9.84,.49,.22,-.60,0],
  [-9.32,.84,.57,-.84,0],
  [-8.2,1.22,.99,-1.02,0],
  [-6.5,1.78,1.67,-1.21,0],
  [-4.7,2.49,2.47,-1.40,0],
  [-3.5,3.20,2.65,-1.57,0],
  [-1.65,4.47,2.77,-1.78,-.66],
  [-.2,4.78,2.86,-1.92,.11],
  [2.5,5.23,3.03,-2.10,2.00],
  [5.35,5.83,3.22,-2.27,3.65],
  [9.7,6.59,3.57,-2.72,3.82],
  [16.8,7.61,4.20,-3.52,3.88],
  [25.,8.57,4.92,-4.49,3.88],
  [36.,10.2,6.73,-6.24,3.88],
];
const smooth=THREE.MathUtils.smoothstep;
const lerp=THREE.MathUtils.lerp;
const signPow=(x,p)=>Math.sign(x)*Math.pow(Math.abs(x),p);
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const stations=bow.map(row=>new THREE.Vector4(...row.slice(1)));
const slopes=stations.map((_,i)=>{
  const a=Math.max(i-1,0),b=Math.min(i+1,bow.length-1);
  return stations[b].clone().sub(stations[a]).divideScalar(bow[b][0]-bow[a][0]);
});
function profile(i,u) {
  const dz=bow[i+1][0]-bow[i][0],v=1-u;
  return stations[i].clone().multiplyScalar(v*v*(1+2*u))
    .addScaledVector(slopes[i],u*v*v*dz)
    .addScaledVector(stations[i+1],u*u*(1+2*v))
    .addScaledVector(slopes[i+1],-u*u*v*dz);
}

// Integrate several translucent strata separated along the shock normal.
// The same geometry carries two smaller zones of oblique compression on
// the leading edges. Both sets of strata are rendered in a single pass.
export function shellGeometry(final){
  const coords=[],directions=[],flow=[],section=[],index=[];
  const layers=final ? [[-.72,.19],[-.18,.34],[.28,.29],[.86,.18]] : [[-.38,.55],[.53,.45]];
  function grid(side,offset,dose,count,rings){
    const start=coords.length/3;
    for(let j=0;j<=rings;j++){
      const k=j/rings;
      const f=k*(bow.length-1);
      const i=Math.min(bow.length-2,Math.floor(f));
      const z=lerp(bow[i][0],bow[i+1][0],f-i);
      const {x:w,y:top,z:bottom,w:delta}=profile(i,f-i);
      const width=.068+.105*smooth(z,-9,-1)+.56*smooth(z,-2,17)+1.28*smooth(z,7,36);
      const cp=1-.22*smooth(z,-8,1);
      for(let n=0;n<=count;n++){
        const angle=2*Math.PI*n/count, c=Math.cos(angle),s=Math.sin(angle);
        let point,normal,growth,dist;
        if(side===0){
          point=V(w*signPow(s,cp),.5*(top+bottom)+.5*(top-bottom)*signPow(c,cp),z);
          normal=V(.5*(top-bottom)*signPow(s,2-cp),w*signPow(c,2-cp),0).normalize();
          // Near stagnation the plasma stands off axially, not radially.
          const cap=smooth(z,-10.07,-9.42);
          normal.set(normal.x*cap,normal.y*cap,cap-1).normalize();
          growth=signPow(s,cp)*delta;
          dist=width;
        }else{
          const h=k*14.4, v=Math.min(1,h/6.74);
          const root=4.20+1.07*v-.22*v*(1-v);
          const y=.015+v*.868+.093*Math.sin(v*Math.PI);
          const radius=(.115+.24*v+.19*Math.max(0,h-6.74))*smooth(h,0,.27);
          normal=V(s,c,0);
          point=V(side*(root+.085+.19*Math.max(0,h-6.74)),y+.03*h,-1.63+h);
          point.addScaledVector(normal,radius);
          growth=side*lerp(-1.1,3.9,v);
          dist=.61*radius;
        }
        coords.push(point.x,point.y,point.z);
        directions.push(normal.x,normal.y,normal.z);
        flow.push(s,c,offset,dose);
        section.push(side,dist,growth);
        if(n && j){
          const d=start+j*(count+1)+n;
          index.push(d-count-2,d-1,d,d-count-2,d,d-count-1);
        }
      }
    }
  }
  for(const [height,dose] of layers)grid(0,height,dose,final?104:64,(bow.length-1)*(final?11:6));
  for(const side of [-1,1])for(const h of [-.45,.44])grid(side,h,.5,final?32:20,final?88:60);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  g.setAttribute('outward',new THREE.Float32BufferAttribute(directions,3));
  g.setAttribute('flow',new THREE.Float32BufferAttribute(flow,4));
  g.setAttribute('section',new THREE.Float32BufferAttribute(section,3));
  g.setIndex(index);
  return g;
}

const common=/* glsl */`
  uniform highp sampler3D uEddies;
  uniform vec4 state; // time, brightness, phase, wing deployment
  varying vec3 vView;
  varying vec4 vFlow;
  varying vec2 vBody;
  float gas(vec3 p){ return textureLod(uEddies,p/64.,0.).r*2.-1.; }
`;

export const boundary=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${common}
  attribute vec3 outward, section;
  attribute vec4 flow;
  void main(){
    float t=state.x;
    vec3 p=position;
    float side=section.x;
    float stratum=flow.z;
    float z=p.z;
    vec2 stream=flow.xy;
    float u=z*.24-t*6.7;
    vec3 coordinate=vec3(stream*(3.2+side*.3),u)+vec3(state.z,side*21.,0.);
    float eddy=gas(coordinate);
    float fine=gas(coordinate*2.27+vec3(4.,stratum*.68,t*2.1));
    float disperse=gas(vec3(stream*1.55,z*.109-t*2.7)+state.z);
    float turbulence=(eddy+.54*fine)*smoothstep(-10.,-5.,z);
    p.x+=section.z*state.w;
    p+=outward*section.y*(stratum+turbulence*.78+disperse*.54);
    // Flow separates in the lee of the wings and rolls into broad wakes.
    p.xy+=vec2(-stream.y,stream.x)*section.y*(.39*eddy+.14*fine)*smoothstep(-8.,2.,z);
    p.y+=smoothstep(4.,30.,z)*disperse*1.07;
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vView=eye.xyz;
    vFlow=flow;
    vBody=vec2(z,side);
    gl_Position=projectionMatrix*eye;
    #include <logdepthbuf_vertex>
  }
`;

export const emission=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${common}

  void main(){
    #include <logdepthbuf_fragment>
    float z=vBody.x;
    float wing=abs(vBody.y);
    float depth=vFlow.z;
    vec2 az=vFlow.xy;
    float t=state.x;
    float detached=smoothstep(-6.,17.,z);
    float stagnation=1.-smoothstep(-9.85,-6.,z);
    float develop=smoothstep(-10.02,-7.25,z);
    vec3 nd=cross(dFdx(vView),dFdy(vView));
    float cosine=abs(dot(nd,normalize(vView)))*inversesqrt(max(1.e-20,dot(nd,nd)));
    float grazing=1.-clamp(cosine,0.,1.);
    // Anisotropic perturbations travel from the nose to the wake. Use
    // angular coordinates on the stream tube so there is no UV seam.
    vec3 uvw=vec3(az*(4.8+vBody.y*.72),z*.19-5.7*t)+vec3(state.z,vBody.y*17.,3.);
    float eddy=gas(uvw+vec3(0.,.49*depth,.13*depth));
    uvw.xy+=vec2(-az.y,az.x)*eddy*(.19+.62*detached);
    float roll=gas(uvw*vec3(3.4,3.4,2.)+vec3(.35*depth,1.9,1.7*t));
    float rib=gas(uvw*vec3(10.2,10.2,3.75)+vec3(roll*.5,eddy*.67,t*3.62));
    float thread=gas(uvw*vec3(30.8,30.8,4.55)+vec3(eddy+roll,rib*.73,t*5.16));
    float hot=smoothstep(.06,.83,.69*roll+.52*rib+.36*thread+.21*eddy);
    float opacity=clamp(.82+.75*eddy+.47*roll+.31*rib+.16*thread,.015,1.92);
    float gaps=smoothstep(-.42,.83,eddy+roll*.65+rib*.51);
    float density=mix(1.,opacity*(.71+hot*1.32),develop);
    density*=mix(1.,gaps*1.94,detached);
    float ridge=exp2(-5.6*abs(cosine));
    float optical=.055+.47*grazing*grazing+1.42*ridge;
    float windward=smoothstep(-.16,.95,-az.y);
    float shoulder=exp2(-24.*pow2(az.y-.15))*smoothstep(-5.,-1.,z);
    // Keep the luminous edge detached and the lit ceramic readable through it.
    float wake=.5+.5*gas(vec3(az*1.8,state.z+t*1.38));
    float attenuation=1.-smoothstep(.65,17.+13.*wake+4.*eddy,z);
    density*=1.-smoothstep(4.,24.,z)*(.25-.21*roll);
    float key=(.69+windward*.66+shoulder*.75+1.32*stagnation)*(1.-.61*detached);
    float glow=attenuation*key*optical+.38*stagnation;
    if(wing>.5)glow=(.34+optical*1.62)*smoothstep(-1.63,-1.23,z)*(1.-smoothstep(.07,12.6,z));

    // Nitrogen-rich leading front fading into a cooler, red-orange wake.
    vec3 embers=vec3(1.,.047,.009);
    vec3 fire=vec3(1.,.235,.038);
    vec3 ion=vec3(.45,.28,1.);
    vec3 color=mix(fire,embers,smoothstep(-2.,18.,z));
    color=mix(color,ion,(.45+.36*depth)*smoothstep(-.3,.99,depth)*(1.-.68*windward));
    float heat=.92*stagnation+.25*wing+hot*.59+ridge*.33+.13*windward;
    color=mix(color,vec3(1.,.69,.37),smoothstep(.43,1.41,heat)*(1.-detached));
    color+=vec3(.3,.68,1.3)*stagnation*pow2(max(0.,depth));
    // A weak spectral halo on the frontmost gas. Fade all tails before
    // the end of the mesh, including at max displacement.
    vec3 energy=color*(density*glow*vFlow.w*state.y);
    gl_FragColor=vec4(energy,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
