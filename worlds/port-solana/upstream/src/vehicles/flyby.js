import {Vector3} from 'three';
import {fly} from './flight.js';
import {clamp,mix,TAU} from './geometry.js';

const duration=1.6,rate=120,count=duration*rate;
const keys=['speed','forwardSpeed','roll','pitch','yaw','heading','rpm'];
const controls=['throttle','steer','lift'];
const axes=['thrust','transition','nozzle','verticalSpeed','altitude','agl'];
// Bake only the short directed take. Seeking, preroll and resampling at
// another frame rate must not impart another physics step to the subject.
function trajectory(v){
  const path=[],f=v.flight,c=v.controls;
  const world={uniforms:{uTime:{value:0}}};
  let spin=0;
  for(let i=-24;i<=count;i++){
    const t=i/rate,u=t/duration;
    world.uniforms.uTime.value=t;
    // Accelerate through a crosswind, roll into the turn, then unload.
    c.throttle=.58+.31*Math.sin(3.84*u-.234);
    c.steer=.423*Math.sin(5.71*u-.132)+.059*Math.sin(18*t)+.051*Math.cos(29*t);
    c.lift=-.081*Math.cos(5.34*u)+.052*Math.sin(11*t)+.034*Math.sin(23*t);
    const old=v.phase;
    fly(world,v,1/rate);
    spin+=(v.phase-old+TAU)%TAU;
    if(i<0)continue;
    const pose={position:v.position.clone(),velocity:v.velocity.clone(),spin};
    for(const k of keys)pose[k]=v[k];
    for(const k of controls)pose[k]=c[k];
    for(const k of axes)pose[k]=f[k];
    path.push(pose);
  }
  return path;
}

export function flyby(game,api){
  const v=api.spawn('skimmer',{position:[694.15,80.36,-11],heading:-.162,
    seed:127,color:0xe3602b,airborne:true,speed:52.9});
  v.directed=true;
  const frames=trajectory(v),mid=frames[count/2].position,look=new Vector3();
  const camera=game.camera,pose=game.debug?.pose,lens=game.render.reel;
  const start=camera.position.clone(),rot=camera.quaternion.clone(),fov=camera.fov;
  const saved=lens&&{enabled:lens.enabled,shutter:lens.shutter,focus:lens.focus,aperture:lens.aperture};
  let active=true;
  function sample(u){
    if(!active)return;
    u=clamp(u);
    const step=u*count,n=Math.min(count-1,Math.floor(step)),weight=step-n;
    const a=frames[n],b=frames[n+1];
    v.position.lerpVectors(a.position,b.position,weight);
    v.velocity.lerpVectors(a.velocity,b.velocity,weight);
    for(const k of keys)v[k]=mix(a[k],b[k],weight);
    for(const k of controls)v.controls[k]=mix(a[k],b[k],weight);
    for(const k of axes)v.flight[k]=mix(a[k],b[k],weight);
    v.phase=mix(a.spin,b.spin,weight)%TAU;
    v.object.rotation.set(v.pitch,v.heading,v.roll,'YXZ');
    v.object.updateMatrixWorld(true);
    // The camera is on a straight 32 m/s track. A fixed focal length and a
    // slightly leading pan preserve parallax between the wing and skyline.
    const t=duration*(u-.5);
    camera.position.set(mid.x+7.29+.38*t,mid.y+3.383-.33*t,mid.z+32*t);
    look.copy(v.position);
    // Lower the sight line as the near wing rolls below the fuselage.
    look.y+=.73-.448*Math.exp(-8.4*t*t);
    look.z+=.31-t*.39;
    camera.fov=37.5;camera.updateProjectionMatrix();
    camera.lookAt(look);camera.updateMatrixWorld();
    if(pose){pose.position.copy(camera.position);pose.quaternion.copy(camera.quaternion)}
    if(lens){lens.enabled=true;lens.shutter=.422;lens.focus=0;lens.aperture=0}
    return v;
  }
  function dispose(){
    if(!active)return;
    active=false;
    api.remove(v);
    if(lens)Object.assign(lens,saved);
    camera.position.copy(start);camera.quaternion.copy(rot);camera.fov=fov;
    if(pose){pose.position.copy(start);pose.quaternion.copy(rot)}
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  return {vehicle:v,sample,duration,dispose};
}
