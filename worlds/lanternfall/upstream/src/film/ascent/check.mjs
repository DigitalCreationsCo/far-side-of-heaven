// Re-run at 4x delivery frequency to test the continuous shutter path.
import * as T from 'three';
import { ascent } from './index.js';
import { createFighters } from '../../fighters/index.js';
import { air } from '../air/index.js';
import { fleet } from '../fleet/index.js';
const V=(...a)=>new T.Vector3(...a), max=Math.max,min=Math.min;
// While the fully deployed hero is close to camera, the two empty corners
// of a rectangular proxy overstate the projected wing and nozzle extents.
// Check the actual geometry wherever this conservative proxy touches the gate.
const fighter=(await createFighters({seed:73193,quality:'final'})).makeWarden({wings:1,throttle:1});
function silhouette(cam,hero,lo,hi){
  fighter.position.copy(hero.pos);fighter.quaternion.copy(hero.quat);
  fighter.userData.set.wings(hero.wings);fighter.userData.set.throttle(hero.throttle);
  fighter.updateMatrixWorld(true);
  const instance=new T.Matrix4(),clip=new T.Matrix4(),view=new T.Matrix4();
  view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  lo.set(1,1,0);hi.set(0,0,0);
  fighter.traverseVisible(m=>{
    if(!m.isMesh)return;
    const p=m.geometry.getAttribute('position');
    for(let i=0;i<(m.isInstancedMesh?m.count:1);i++){
      clip.multiplyMatrices(view,m.matrixWorld);
      if(m.isInstancedMesh){m.getMatrixAt(i,instance);clip.multiply(instance);}
      const e=clip.elements;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        const w=.5/(e[3]*x+e[7]*y+e[11]*z+e[15]);
        const u=.5+w*(e[0]*x+e[4]*y+e[8]*z+e[12]);
        const v=.5-w*(e[1]*x+e[5]*y+e[9]*z+e[13]);
        lo.x=min(lo.x,u);lo.y=min(lo.y,v);hi.x=max(hi.x,u);hi.y=max(hi.y,v);
      }
    }
  });
}
function project(state){
  const {camera:c,hero}=state;
  const cam=new T.PerspectiveCamera(c.fov,.8,.02,1e7);
  cam.position.copy(c.pos);cam.up.copy(c.up);
  cam.lookAt(c.target);cam.updateMatrixWorld();
  const screen=p=>p.clone().project(cam).multiply(V(.5,-.5,1)).add(V(.5,.5,0));
  const centre=screen(hero.pos),lo=centre.clone(),hi=centre.clone();
  for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1]){
    const corner=V(i*(5.5+hero.wings*2.5),j*2.5,k*9.7).applyQuaternion(hero.quat).add(hero.pos);
    lo.min(screen(corner));hi.max(screen(corner));
  }
  if(hi.y>2/3 || lo.x<0 || hi.x>1 || lo.y<0)silhouette(cam,hero,lo,hi);
  const axis=V(0,0,-1).applyQuaternion(cam.quaternion);
  const gaze=axis.clone().setY(0).normalize();
  const down=Math.acos(6200000/(6200000+c.pos.y));
  const limb=gaze.multiplyScalar(Math.cos(down)).setY(-Math.sin(down));
  const horizon=screen(c.pos.clone().addScaledVector(limb,1e6));
  return {lo,hi,centre,horizon,cam};
}
const n=240;
const bounds=[1,1,0,0];
let peakCam=0,peakPilot=0,topTime=0,maxTime=0,last,lastQ;
const detail=process.argv.includes('--detail');
for(let k=0;k<=n*7;k++){
  const t=20+k/n,shot=ascent(t), {lo,hi,centre,horizon,cam}=project(shot);
  if(hi.y>bounds[3])topTime=t;
  bounds[0]=min(lo.x,bounds[0]);bounds[1]=min(lo.y,bounds[1]);bounds[2]=max(hi.x,bounds[2]);bounds[3]=max(hi.y,bounds[3]);
  const turn=last ? last.angleTo(cam.quaternion)*180/Math.PI*n :0;
  const roll=lastQ ? lastQ.angleTo(shot.hero.quat)*180/Math.PI*n :0;
  if(turn>peakCam)maxTime=t;
  peakCam=max(peakCam,turn);peakPilot=max(peakPilot,roll);
  last=cam.quaternion;lastQ=shot.hero.quat;
  if(detail && !(k%24)) console.log([t,shot.hero.pos.y/1000,lo.x,lo.y,hi.x,hi.y,centre.y,horizon.y,turn,roll].map(x=>x.toFixed(3)).join(' '));
}
console.log({bounds,topTime,peakCam,maxTime,peakPilot});
for(const t of [20,27]){
  const left=t===20?air:ascent,right=t===20?ascent:fleet;
  const dt=.00001;
  const a=left(t-dt),b=right(t),c=right(t+dt);
  const vel=(f,g)=>g.clone().sub(f).divideScalar(dt);
  console.log('join',t,{
    pos:a.hero.pos.distanceTo(b.hero.pos),quat:a.hero.quat.angleTo(b.hero.quat),
    view:project(a).cam.quaternion.angleTo(project(b).cam.quaternion),eye:a.camera.pos.distanceTo(b.camera.pos),
    focus:a.camera.focus-b.camera.focus,fov:a.camera.fov-b.camera.fov,
    speedLeft:vel(a.hero.pos,b.hero.pos).toArray(),speedRight:vel(b.hero.pos,c.hero.pos).toArray(),
    eyeLeft:vel(a.camera.pos,b.camera.pos).toArray(),eyeRight:vel(b.camera.pos,c.camera.pos).toArray()
  });
}
for(const t of [21.37,22.88,23.98,24.27,25.40,25.80,26.42])console.log(t,ascent(t).hero.pos.toArray());
if(bounds[0]<0 || bounds[1]<0 || bounds[2]>1 || bounds[3]>2/3)process.exitCode=1;
