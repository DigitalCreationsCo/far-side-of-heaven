import {mix,smooth,sides} from './rig.js';
const {abs,sin,cos,PI}=Math;

// Coordinates in millimetres. Both the down and the longer guard hairs grow
// from the same curved surface that turns back under the jaw.
export function facialHair(g,b,front,profile) {
  const {patch,rgb,detail}=g,{hair,skin,beard,random,shape}=b;
  if(!beard)return;
  const cropped=beard==='stubble',thickness=cropped?0:beard==='full'?7.35:1.89;
  function jaw(t,v){
    const q=abs(t/1.435);
    const boundary=1580+41*q*q+11*smooth(q,.13,.34)*(1-smooth(q,.45,.75))+20*q**7+9*smooth(q,.21,.66)+1.14*sin(t*7)+.81*cos(27*t)+.689*sin(42.5*t+.62);
    const y=mix(boundary,1549+19*q*q,v),x=profile(y)[0]*sin(t);
    const volume=cropped?0:(-.4+1.01*smooth(v,0,.22)+thickness*Math.max(0,sin(PI*v))**.62)*
      (.9+.069*cos(t*23+v)+.043*sin(t*47-v)+.025*sin(t*112-5*v));
    return [x+sin(t)*volume,y-thickness*.97*v**3*(1-q*q)+3.1*v**4*cos(4.3*t),front(x,y)+cos(t)*volume-(cropped?0:7*v**6)];
  }
  function lip(t,v){
    const x=t*29.1,y=1609.17-13.5*t*t-v*(7.82+4.91*t*t)+1.32*sin(PI*abs(t));
    return [x,y,front(x,y)+(cropped?0:.67+1.42*sin(PI*v))];
  }
  if(!cropped){
    patch(detail?63:18,detail?14:5,(u,v)=>{
      const t=(u-.5)*2.87,[x,y,z]=jaw(t,v);
      const tint=rgb(hair).clone().lerp(rgb(0xb9b1a4),.165*shape.age*abs(t)).lerp(rgb(skin),.83*(1-smooth(v,.03,.36)));
      return [x*.001,y*.001,z*.001,tint,'head','head',0,detail?28:3,.53+.13*cos(31*t-v),u,v];
    },false,true);
    patch(detail?34:12,detail?6:3,(u,v)=>{
      const [x,y,z]=lip(u*2-1,v);
      const color=rgb(hair).clone().lerp(rgb(skin),.63*(1-sin(PI*v)));
      return [x*.001,y*.001,z*.001,color,'head','head',0,3,.71+.17*cos(68*u+v)];
    },false,true);
  }
  if(!detail)return;
  const count=cropped?757:1219;
  for(const s of sides)for(let j=0;j<count;j++){
    const lipHair=j<count*.168;
    const t=random()*s*(lipHair?.971:1.417);
    const v0=lipHair?random()*.35-.146:random()*.905-.063;
    const length=cropped?1.16+random()*1.86:lipHair?5.64+random()*2.51:5.9+random()*5.6;
    const curl=random()*2-1,span=cropped?.31:.26+random()*.314;
    const silver=random()<.019+.318*shape.age**2;
    const pigment=silver?rgb(0xcebca8):shape.age>.72&&j%4===0?rgb(0x484340):rgb(hair),tone=.68+random()*1.06;
    const [x,y,z]=lipHair?lip(t,v0):jaw(t,v0);
    const yaw=lipHair?.43*t:t,spread=lipHair?s*.43:-.23*sin(t);
    patch(1,cropped?1:3,(u,v)=>{
      const along=length*v;
      const width=(u-.5)*span*(1-.83*v*v);
      const lateral=along*(spread+curl*.296)+width+.48*curl*sin(v*PI);
      const lift=.28+along*(.16+.19*curl)+.11*length*sin(v*PI);
      return [(x+lateral*cos(yaw)+lift*sin(yaw))*.001,(y-along)*.001,(z+lift*cos(yaw)-lateral*sin(yaw))*.001,
        pigment,'head','head',0,15,tone*(.37+.82*smooth(v,.03,.84)),u,v];
    });
  }
}
