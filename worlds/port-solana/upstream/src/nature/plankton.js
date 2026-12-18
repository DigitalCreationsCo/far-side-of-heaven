import * as T from 'three';

// Independent, continuously positioned colonies. Each point is integrated
// as a Gaussian core plus a softer diffusion lobe on a periodic domain.
// The B and A channels carry broader, overlapping patches of nutrients.
const fields=new WeakMap();
export function planktonMap(game){
  if(fields.has(game))return fields.get(game);
  const n=512,r=game.rng('lumen:dinoflagellates'),data=new Uint8Array(n*n*4);
  function cloud(x,y,width,energy,ch){
    const size=Math.ceil(width*2.85),inv=.5/(width*width);
    const X=Math.floor(x),Y=Math.floor(y);
    for(let j=Y-size;j<=Y+size;j++){
      const v=(j-y)*(j-y),row=(j&511)*512;
      for(let i=X-size;i<=X+size;i++){
        const a=energy*Math.exp(-((i-x)*(i-x)+v)*inv);
        const k=(row+(i&511))*4+ch;
        // Diminishing returns where two lobes overlap.
        data[k]=Math.round(255-(255-data[k])*(1-a));
      }
    }
  }
  for(let i=0;i<6800;i++){
    const x=r()*n,y=r()*n,s=.61+.91*r()**2,power=.24+.76*r()**2;
    cloud(x,y,s,power,0);
    cloud(x,y,s*3.08,.42*power,1);
  }
  for(let i=0;i<710;i++){
    const s=2.6+14*r()**2;
    cloud(r()*n,r()*n,s,.27+.64*r(),2);
    if(i<127)cloud(r()*n,r()*n,12+19*r(),.4+.54*r(),3);
  }
  const map=new T.DataTexture(data,n,n);
  map.name='Lumen • plankton';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  fields.set(game,map);
  return map;
}

// Mixing at the foot and an expanding, diffusing pressure front.
export const footPulse=`
uniform vec4 pulses[4];
uniform int pulseCount;
float footPulseAt(vec2 p) {
  float energy=0.;
  for(int i=0;i<4;i++) {
    if(i>=pulseCount)break;
    vec4 impulse=pulses[i];
    float r=length(p-impulse.xy),age=impulse.z;
    float radius=.054+.64*age;
    float fringe=(r-radius)/(.055+.079*age);
    float disturbance=.62*exp(-fringe*fringe)+exp(-42.*r*r-3.*age);
    energy+=impulse.w*disturbance*(1.-smoothstep(.0,1.25,age));
  }
  return energy;
}
`;

export const flash=`
uniform sampler2D colonies;
vec3 plankton(vec2 p,float shear,float night,float t) {
  if(night<.045)return vec3(0.);
  // Preserve a true pixel footprint before the branch. Adjacent fragments
  // need not agree about whether the foam was disturbed.
  vec2 dx=dFdx(p),dy=dFdy(p);
  float rho=max(dot(dx,dx),dot(dy,dy));
  float lod=.5*log2(max(1.,rho*41820.));
  if(shear<.001)return vec3(0.);
  vec2 q=mat2(.819,.574,-.574,.819)*(p-vec2(1180.,0.));
  vec2 drift=vec2(.13*sin(.72*t+.68*q.y),.045*t);
  vec2 flow=textureLod(colonies,(q+drift)*.083,lod*.67).ba-.5;
  q+=.14*flow+.016*vec2(sin(6.23*q.y+t),cos(4.61*q.x-.93*t));
  vec4 cells=textureLod(colonies,(q+drift*.57)*.393,lod);
  vec4 bloom=textureLod(colonies,mat2(.433,-.671,.671,.433)*(q-drift*.29),lod+.86);
  float patchiness=smoothstep(.09,1.24,.78*cells.b+.52*bloom.a+.32*flow.y+.13);
  float pulse=.62+.38*sin(4.1*t+cells.a*8.+bloom.b*5.);
  float motes=cells.r*(.33+.67*pulse)+bloom.r*.78;
  float diffuse=(.094+.32*patchiness)+(.34*cells.g+.18*bloom.g);
  float press=1.-exp(-1.57*max(0.,shear));
  vec3 glow=vec3(.014,.385,1.)*diffuse*(.73+.27*press);
  glow+=vec3(.053,1.,.78)*motes*(.58+1.23*patchiness);
  return min(glow*press,vec3(1.49))*smoothstep(.045,.85,night);
}
`;
