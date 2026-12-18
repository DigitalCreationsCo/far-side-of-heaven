import * as T from 'three';
import {form} from './forms.js';
import {portFinish} from './portFinish.js';
import {abutment} from './pedestal.js';
import {clamp} from './common.js';

const ivory=0xd9dfda,platinum=0x99a9aa,steel=0x455b63,dark=0x1d3039,voidColor=0x0b161c;
const oxide=0xb65425,safety=0xe99536,cyan=0x9ceaff,sides=[-1,1],half=Math.PI*.5;

// The elevated deck bridges a continuous east/west exhaust cut. Its floor
// stays above the city's datum, even when viewed from the service road.
export function gantry(game,pad){
  const frame=form(),lamps=form(),{box,tube,part,ring,oval}=frame;
  const rail=new T.Group();rail.name='Breakwater magnetic rail';rail.position.copy(pad);
  const solid=(x,y,z,w,h,d)=>game.physics?.addBox?.({
    center:[pad.x+x,pad.y+y,pad.z+z],half:[w*.5,h*.5,d*.5],tag:'alloy'
  });
  function guard(x,y,z,length,alongZ=false){
    const n=Math.ceil(length/2.9),a=alongZ?0:1,b=1-a;
    for(let j=0;j<=n;j++){
      const d=(j/n-.5)*length;
      box(steel,x+a*d,y+.54,z+b*d,.074,1.08,.074);
    }
    for(const h of [.51,1.061])box(h>1?safety:platinum,x,y+h,z,a*length+.073,.064,b*length+.073);
  }
  box(dark,0,.236,0,78,.43,75);
  box(voidColor,0,.52,0,78,.21,18.8);
  box(steel,0,1.53,0,8.3,2.56,16);
  for(const k of sides){
    box(steel,25.44*k,11.77,0,5.74,1.76,19.95);
    box(platinum,25.44*k,12.74,0,6.24,.27,20.05);
    guard(28.36*k,12.91,0,19.01,true);
  }
  for(const s of sides){
    // Paired refractory flame diverters and the individual ceramic vanes.
    box(steel,6.52*s,3.16,0,14.35,.84,16.61,0,0,-.39*s);
    for(let j=0;j<17;j++)box(j%4?dark:platinum,(j*.755+.63)*s,6.09-j*.307,0,.782,.194,16.4,0,0,-.39*s);
    abutment(frame,lamps,s,guard);
    solid(0,6.41,18.18*s,58.2,12.82,18.32);
    for(const k of sides){
      // Quick-disconnect shoes bridge the deck to magnetic hardpoints
      // below the two shoulders. The exhaust cut stays open at its centre.
      tube(steel,[13.73*k,12.58,11.52*s],[11.88*k,14.92,5.12*s],.88,.62,10);
      tube(platinum,[15.27*k,12.51,9.89*s],[11.88*k,14.92,5.12*s],.42,.38);
      box(dark,11.88*k,15.07,4.48*s,2.24,1.66,2.77);
      box(oxide,11.88*k,15.48,3.54*s,2.47,.77,1.31);
      lamps.box(safety,11.88*k,15.58,3.91*s,2.55,.18,.19);
      // Angled blast fences straddle each open mouth of the trench.
      for(let i=0;i<5;i++){
        const xx=k*(27.8+i*2.21),zz=s*(9.13+i*.91);
        box(i%2?steel:platinum,xx,4.93,zz,2.4,9.96,.71,s*.19,-s*k*.39,0);
        tube(dark,[xx,.71,zz+4.3*s],[xx,7.82,zz+.98*s],.31);
        lamps.box(safety,xx,9.76,zz+.93*s,1.9,.184,.19,0,-s*k*.39);
      }
    }
    // Two pressure vessels on open trestles, with separate downpipes and
    // inspection decks. A third port structure is the magnetic guide tower.
    const tx=s*32.95,tz=s<0?22.4:-24.1,ty=s<0?41:34;
    const foot=ty-18;
    for(const k of sides)for(const j of sides){
      const x=tx+k*2.96,z=tz+j*2.96;
      tube(steel,[x,.43,z],[x,ty-2,z],.45,.223);
      for(let i=0;i<4;i++){
        const y0=foot*i/4,y1=foot*(i+1)/4;
        tube(platinum,[x,y0,z],[i%2?x:tx-k*2.96,y1,i%2?tz-j*2.96:z],.128,.128,5);
      }
    }
    tube(steel,[tx,.66,tz],[tx,foot+5,tz],1.19);
    tube(steel,[tx,1.56,tz],[tx,1.56,6*s],.79);
    tube(platinum,[tx,foot,tz],[tx,foot+5,tz],1.69,4.54,24);
    part(new T.CylinderGeometry(4.54,4.54,10,36),0x829497,tx,ty-8,tz);
    oval(0x97a4a1,tx,ty-3,tz,4.535,3.13,4.535);
    for(let j=0;j<2;j++)ring(steel,tx,ty-3-j*10,tz,4.54,.098,half);
    const ux=tx-s*3.22;
    tube(steel,[ux,.6,tz-3.95],[ux,ty-2,tz-3.95],.47,.37);
    tube(platinum,[ux,ty-2,tz-3.95],[tx,ty-2,tz],.38,.38);
    tube(platinum,[tx,ty-.45,tz],[tx,ty+2.62,tz],.124);
    lamps.oval(safety,tx,ty+2.73,tz,.192,.149,.192);
    solid(tx,ty*.5,tz,6.85,ty,6.85);
  }
  // A single offset service spine remains visible beside the fuselage.
  const x=22.5,z=19;
  for(const i of sides)for(const k of sides){
    const a=x+i*4.16,b=z+k*4.58;
    box(steel,a,59.1,b,1.68,102,1.76);
    box(platinum,a,59.1,b+k*.88,1.71,101,.134);
    tube(oxide,[a,10,b],[a,114,b],.33,.25);
    lamps.box(safety,a,110.2,b,1.66,.42,1.93);
    for(let n=0;n<10;n++){
      const y=10+n*9.85;
      tube(n%4===1?oxide:platinum,[a,y,b],[a,y+9.85,z-k*4.58],.212,.22,6);
      tube(steel,[a,y,b],[x-i*4.16,y+9.85,b],.232,.22,6);
    }
  }
  solid(x,60,z,10.4,100,10.82);
  box(dark,x,59,z,5.39,97,6.02);
  for(let n=0;n<20;n++){
    const y=10+4.91*n;
    box(n%4?steel:oxide,x,y,z,11,.542,12.07);
    box(platinum,x,y+.38,z,11.38,.158,12.32);
    guard(x,y+.48,z-6.15,11.2);guard(x-5.65,y+.48,z,12.2,true);
    lamps.box(n%4?cyan:safety,x-5.72,y-.12,z,.091,.16,9.32);
    box(steel,x-4.6,y+2.44,z,1.8,.34,6.03,n%2?.78:-.78);
    for(let j=0;j<6;j++)box(dark,x-4.6,y+.84+j*.647,z+(n%2?-1:1)*(j-2.5)*.64,1.87,.15,.62);
  }
  for(let i=0;i<4;i++)tube(i===3?oxide:platinum,[x-6.28,9.52,z-1.6+i],[x-6.28,111,z-1.6+i],.326);
  box(ivory,x,108.7,z,12.85,4.06,12.41);
  box(voidColor,x,109,z-6.27,11.84,1.72,.17);
  box(voidColor,x-6.49,109,z,.17,1.72,11.84);
  for(let i=0;i<8;i++)box(platinum,x-5.31+i*1.51,109,z-6.42,.139,1.91,.35);
  tube(steel,[x,110,z],[x,122,z],.43,.091);
  lamps.oval(safety,x,122.1,z,.32,.38,.32);
  for(const s of sides){
    box(steel,s*9.07,52,11.9,1.56,84,2.08);
    box(dark,s*9.07,52,10.75,1.42,84,.61);
    lamps.box(cyan,s*9.07,52,10.39,.38,84,.12);
    for(let i=0;i<25;i++){
      const y=12.7+i*3.34;
      box(i%5?platinum:oxide,s*9.07,y,11.76,2.34,.89,3.18);
      lamps.box(cyan,s*9.07,y,10.09,2.19,.193,.191);
    }
    tube(dark,[s*14,10,16.9],[s*9.07,42,12.12],1.08,.57);
  }
  for(let j=0;j<7;j++){
    const y=16+j*11.86;
    box(platinum,0,y,13.22,18.4,.76,1.34);
    tube(steel,[-9,y,13.42],[9,y+11.89,13.42],.32);
  }
  box(steel,0,94,12.2,20.5,2.17,4.18);
  lamps.box(cyan,0,94,10.04,18,.27,.31);
  const body=new T.Mesh(frame.finish(),portFinish(game,{roughness:.48,metalness:.47},true));
  const lights=new T.Mesh(lamps.finish(),new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(5.2,5.2,5.2)}));
  body.castShadow=body.receiveShadow=true;
  rail.add(body,lights);
  const arm=form();
  for(const s of sides){
    arm.box(platinum,9.55,s*1.14,0,19.1,.47,2.88);
    arm.tube(oxide,[0,s*.52,1.17],[18.64,s*.52,1.17],.27,.27,9);
    for(let i=0;i<7;i++){
      const b=i*2.64;
      arm.tube(steel,[b,-1,s*1.3],[b+2.64,1,s*1.3],.145,.145,6);
      arm.tube(steel,[b,1,s*1.3],[b+2.64,-1,s*1.3],.142,.142,6);
    }
  }
  arm.tube(dark,[0,-1.98,0],[0,1.98,0],1.62,1.62,20);
  arm.box(oxide,18.3,0,0,2.1,2.98,3.15);
  arm.box(dark,19.6,0,0,1.4,1.45,1.8);
  const arms=new T.InstancedMesh(arm.finish(),body.material,3);
  arms.castShadow=arms.receiveShadow=true;
  arms.boundingSphere=new T.Sphere(new T.Vector3(19,60,14),56);rail.add(arms);
  const joint=new T.Object3D(),heights=[37.42,57.12,81.68];
  let prev=-10;
  function articulate(t){
    if(t>=.45&&prev>=.45||t< -3.3&&prev< -3.3&&prev!==-10)return;
    for(let i=0;i<3;i++){
      const u=clamp((t+3.26-i*.53)/2.49),ease=u*u*(3-2*u);
      joint.position.set(18.17,heights[i],13.09);
      joint.rotation.y=2.54-2.01*ease;
      joint.scale.x=.79+i*.071;
      joint.updateMatrix();arms.setMatrixAt(i,joint.matrix);
    }
    arms.instanceMatrix.needsUpdate=true;prev=t;
  }
  articulate(-5);
  return {rail,arms,articulate};
}
