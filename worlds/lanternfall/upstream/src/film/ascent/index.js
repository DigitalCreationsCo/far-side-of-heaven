import * as THREE from 'three';
import { V, Y, Z, rot, facing, ease, path } from '../math.js';
import { fleet } from '../fleet/index.js';

// Integral of smoothstep, in seconds. The derivative is a velocity ramp
// with zero acceleration at both ends. Each impulse's displacement continues
// after engine shutdown. No per-frame stepping, clipping or vertical easing.
function travel(a,b,t){
  if(t<a) return 0;
  if(t>b) return t-(a+b)*.5;
  const u=(t-a)/(b-a);
  return (b-a)*u*u*u*(1-.5*u);
}
const cutoff=25.15, brake=25.91, idle=26.42;
const brakeMid=(brake+idle)/2;
const forward=(14600-.35*300-(27-brakeMid)*420)/(brakeMid-20.35);
// Vertical increments solve the constraints y(23.98)=95000, y(27)=350000
// while retaining a ballistic coast during the end-over-end rotation.
const pulses=[
  [20,20.7,5300,forward-300],
  [20.7,21.8,15200-5300,0],
  [21.8,23.4,47327.155985694226-15200,0],
  [23.4,cutoff,129854.50461585287-47327.155985694226,0],
  [brake,idle,-129854.50461585287,420-forward]
];
function pilot(t){
  const pos=V(0,12,-1200-300*(t-20));
  let vy=0,speed=300;
  for(const [a,b,dy,dz] of pulses){
    const d=travel(a,b,t), v=ease(a,b,t);
    // At the sea the vertical lift spools up behind forward thrust. An
    // integrated seventh-order ramp eases into pitch at the skim speed.
    const s=THREE.MathUtils.clamp((t-a)/(b-a),0,1);
    const spool=a===20 && t<b;
    const lift=spool ? (b-a)*s**5*(7+s*(-14+s*(10-2.5*s))) : d;
    pos.y+=dy*lift;
    pos.z-=dz*d;
    vy+=dy*(spool ? s**4*(35+s*(-84+s*(70-20*s))) : v);
    speed+=dz*v;
  }
  // Track the flight path in air. Pitch forward to aim the nozzles straight
  // up before the retro burn. The final RCS couple sets the fleet heading.
  const vertical=Math.PI/2;
  const retro=-vertical-Math.atan2(forward-420,129854.50461585287);
  let pitch=THREE.MathUtils.lerp(Math.atan2(vy,speed),vertical,ease(20.85,22.42,t));
  pitch=THREE.MathUtils.lerp(pitch,retro,ease(cutoff,brake,t))*(1-ease(idle,26.99,t));
  const bank=.25*(ease(20,20.53,t)-ease(20.53,21.68,t));
  const wings=1-.86*ease(21.36,23.46,t);
  const throttle=1-ease(24.83,cutoff,t)+ease(brake,26.065,t)-ease(26.265,idle,t)+.23*ease(26.93,27,t);
  return {pos,quat:rot(0,pitch,bank),wings,throttle,doors:0};
}

// A single tracking head holds a point in the portrait gate while its crane
// arcs from the wave tops under the exhaust, over the cloud deck and out to
// an oblique view of the limb. Log distance gives smooth zoom in screen area.
// Radius, azimuth, elevation, vertical FOV, hero UV from top left, roll.
const sea=[Math.hypot(10,8,33),Math.atan2(10,33),Math.atan2(8,Math.hypot(10,33)),55,.50,.50,0];
const lens=path([
  [19.95,...sea],[20,...sea],
  [20.18,37,.433,.11,58,.53,.35,-.035],
  [20.37,39,.65,-.07,60,.56,.36,-.076],
  [20.91,44,.92,-.75,62,.60,.37,-.132],
  [21.37,39,.73,-.92,62,.56,.37,-.074],
  [21.9,47,.38,-.54,59,.42,.36,.056],
  [22.46,68,.04,-.19,58,.37,.39,.103],
  [23.08,55,-.39,.32,58,.43,.39,.104],
  [23.62,43,-.57,.14,56,.51,.37,.057],
  [23.98,39,-.39,.07,58,.59,.35,.022],
  [24.37,43,.08,.13,62,.66,.36,-.055],
  [24.91,56,1.22,.41,64,.60,.41,-.125],
  [25.43,66,2.14,.36,58,.40,.44,-.083],
  [25.95,64,1.75,.23,54,.36,.42,.016],
  [26.29,83,1.02,.31,61,.43,.43,.084],
  [26.68,129,.08,.19,65,.62,.52,.034],
  [27,158,.214,.154,60,.69,.6,0],
  [27.6,121,.83,.24,61,.55,.6,.045]
].map(([time,d,...rest])=>[time,Math.log(d),...rest]));
// Match the orbital shot's opening rate as well as its exact framing.
const next=fleet(27), eps=.0001, nextFrame=fleet(27+eps);
const offset=s=>s.camera.pos.clone().sub(s.hero.pos);
const heading=s=>facing(s.camera.target.clone().sub(s.camera.pos),s.camera.up);
const joinVelocity=offset(nextFrame).sub(offset(next)).divideScalar(eps);
const joinTurn=heading(next).invert().multiply(heading(nextFrame));
const joinAxis=V(joinTurn.x,joinTurn.y,joinTurn.z).normalize();
const joinRate=2*Math.atan2(Math.hypot(joinTurn.x,joinTurn.y,joinTurn.z),joinTurn.w)/eps;

function crane(t,hero){
  const [logR,a,b,vfov,u,v,roll]=lens(t), r=Math.exp(logR);
  const h=Math.tan(vfov*Math.PI/360);
  const ray=V(.8*(2*u-1)*h,(1-2*v)*h,-1).normalize();
  const eye=V(Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)).multiplyScalar(r);
  const q=facing(eye.clone().negate()).multiply(rot(0,0,roll))
    .multiply(new THREE.Quaternion().setFromUnitVectors(ray,V(0,0,-1)));
  const leave=ease(20,20.14,t);
  const join=ease(26.79,27,t), dt=t-27;
  if(join>0){
    eye.lerp(offset(next).addScaledVector(joinVelocity,dt),join);
    const turn=new THREE.Quaternion().setFromAxisAngle(joinAxis,dt*joinRate);
    q.slerp(heading(next).multiply(turn),join);
  }
  const fov=THREE.MathUtils.lerp(vfov,next.camera.fov+(nextFrame.camera.fov-next.camera.fov)*dt/eps,join);
  const focus=THREE.MathUtils.lerp(35.5,eye.length(),leave);
  const pos=hero.pos.clone().add(eye);
  const target=hero.pos.clone().add(V(0,0,-2)).lerp(pos.clone().addScaledVector(Z.clone().applyQuaternion(q),-eye.length()),leave);
  const up=Y.clone().lerp(Y.clone().applyQuaternion(q),leave).normalize();
  return {pos,target,up,focus,fov};
}
export function ascent(t){
  if(t>=27) return fleet(t);
  const hero=pilot(t),camera=crane(t,hero);
  return {hero,camera,altitude:camera.pos.y,exposure:1};
}
