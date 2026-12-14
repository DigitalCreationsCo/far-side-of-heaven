import {Vector2,Vector4} from 'three'
import {machining} from './machining.js'

// Rim bead, casing half width and repeated spoke groups, measured on the
// six Blender wheel masters. The three front tyres use a radial scale.
const profile=[
  [.262,.145,5],[.273,.147,7],[.221,.128,5],
  [.235,.126,5],[.243,.139,6],[.188,.111,12],
]

// Integrate a periodic spoke pattern over the 7.28 ms optics exposure.
// The split forks contribute a second harmonic. Beyond a complete pitch
// suppress the subsequent, aliased sinc lobes.
function coverage(speed,radius,count,split){
  const half=.00364*Math.abs(speed)*count/radius
  if(half<.04)return 0
  if(half>=Math.PI)return .93
  const fundamental=Math.sin(half)/half
  const forks=split?.64+.36*Math.max(0,Math.cos(half)):1
  return .93*(1-fundamental*forks)
}

export function attachRolling(car){
  const {params,data}=car,id=data.variant??data.id
  const [lip,width,count]=profile[id]??profile[0]
  const split=id===0||id===1||id===3
  const alignment=new Vector4(0,0,0,-1),motion=new Vector2(),glow=new Vector4(0,0,0,0)
  params.wheelAlignment={value:alignment}
  params.wheelMotion={value:motion}
  params.wheelFinish={value:new Vector4(lip,data.radius,width,id)}
  if(!data.lite)params.wheelWell={value:new Vector4(data.front,data.rear,data.frontRadius,data.offset)}
  params.rotorGlow={value:glow}
  return function updateRolling(ride,shutter){
    // Project local -Z onto the road plane. Each car has its own forward
    // axis, including oncoming traffic and opponents spun by a collision.
    const q=car.quaternion
    alignment.set(car.position.x,car.position.z,-2*(q.x*q.z+q.w*q.y),2*(q.x*q.x+q.y*q.y)-1)
    if(ride)for(let i=0;i<4;i++)glow.setComponent(i,ride.wheels[i].rotorGlow??0)
    else glow.set(0,0,0,0)
    if(!shutter){motion.set(0,0);return}
    // A held handbrake stops the rear forging even in a fast slide.
    // Use speed (not inter-frame angle deltas) so a cut, respawn or
    // low frame rate cannot change the blur or the simulation phase.
    const v=shutter.vel??shutter.speed??0
    const abs=shutter.abs||0,tcs=shutter.tcs||0
    const front=v*(1-.073*abs+.08*tcs)
    const rear=v*(1-.075*abs+.081*tcs)*(1-(shutter.hand||0))
    motion.set(coverage(front,data.frontRadius,count,split),coverage(rear,data.radius,count,split))
  }
}

export const rollingVertex=/*glsl*/`
uniform vec4 wheelAlignment,rotorGlow;
uniform vec2 wheelMotion;
varying vec3 vWheel;
varying float vHeat;
void wheelFrame(vec3 point){
  // Only wheel draws have their origin at a hub. The four physical
  // calipers share the body origin and never inherit the wheel blur.
  vWheel=vec3(-1.,0.,0.);
  vHeat=0.;
  vec2 hub=modelMatrix[3].xz-wheelAlignment.xy;
  vec2 forward=wheelAlignment.zw;
  float side=dot(hub,vec2(-forward.y,forward.x));
  if(abs(side)<.51)return;
  bool front=dot(hub,forward)>0.;
  vec3 spindle=sign(side)*modelMatrix[0].xyz;
  vec3 delta=point-modelMatrix[3].xyz;
  float height=delta.y-spindle.y*dot(spindle,delta);
  float along=dot(delta.xz,vec2(spindle.z,-spindle.x));
  vWheel=vec3(front?wheelMotion.x:wheelMotion.y,height,front?-along:along);
  // The simplified brake disc has its own dimensions. Never apply
  // incandescence to the steel spoke faces, carrier or retaining bolts.
  #ifdef LITE
    bool track=position.x>.0468&&position.x<.0502;
  #else
    bool track=position.x>.0429&&position.x<.0436;
  #endif
  if(finish.x==17.&&track){
    vec2 pair=front?rotorGlow.xy:rotorGlow.zw;
    vHeat=side>0.?pair.y:pair.x;
  }
}
`

export const rollingFragment=/*glsl*/`
uniform vec4 wheelFinish;
#if !defined(COACH_SKIN) || defined(LITE)
varying vec3 vWheel;
varying float vHeat;
#endif
${machining}
#if defined(COACH_SKIN) && !defined(LITE)
// A damaged body never draws a spinning hub. The arch liner is still
// part of that body, so keep its shader and uniform in both programs.
const vec3 vWheel=vec3(-1.,0.,0.);
const float vHeat=0.;
vec3 rollingSurface(vec3 c,int m,vec3 ambient,vec3 reflection,float shade){return c;}
#else
vec3 rollingSurface(vec3 c,int m,vec3 ambient,vec3 reflection,float shade){
  float lip=wheelFinish.x,radius=wheelFinish.y,width=wheelFinish.z;
  float r=length(vLocal.yz);
  float aa=clamp(.53*fwidth(r),.00045,.022);
  float detail=1.-smoothstep(.002,.012,aa);
  // Contact shade and arch shade stay vertical as the tyre spins.
  float h=vWheel.y/radius;
  float cavity=(.54+.46*smoothstep(-1.,-.51,h))*(1.-.24*smoothstep(.42,.95,h));
  if(m==6||(m==3&&r>lip)){
  #ifdef LITE
    float wall=smoothstep(.79*width,.968*width,vLocal.x);
    float radial=r-lip;
    float outer=(radius-lip)*.663;
    float bead=inkBand(radial,.011,.0022,aa);
    float seam=inkBand(radial,outer,.0015,aa)-.7*inkBand(radial,outer-.0033,.0013,aa);
    float typeMark=float(m==3&&r<radius-.019);
    float wet=sat(.71*damp+.67*rain);
    vec3 gum=ambient*(.027+.019*wall)+reflection*(.009+.037*wet*wall);
    c+=gum;
    c+=ambient*detail*wall*(.064*bead+.038*seam);
    c=mix(c,ambient*(.166-.065*vWheel.x)+gum,typeMark*.86);
  #else
    c=radialTyre(c,m,ambient,reflection,shade,r,aa);
    cavity*=.66+.34*smoothstep(-1.,-.78,h);
  #endif
  }else{
  #ifdef LITE
    // Radial wear stays fixed on a revolving, machined steel track.
    float disc=float(m==17&&vLocal.x<.051);
    float score=abs(fract(r*176.)-.5);
    c*=1.-disc*(.248+.12*(score-.25)*detail);
  #else
    forgedParts(c,m,ambient,reflection,shade,r,aa);
  #endif
    if(vWheel.x>.0&&vLocal.x>.012){
      // Approximate the time-averaged share of spoke, visible disc and
      // fixed caliper at each radius. Keep the hub and outer lip crisp.
      float travel=smoothstep(.039,.078,r)*(1.-smoothstep(.822,.946,r/lip));
      float face=.311+.234*(1.-smoothstep(.066,.14,r))+.164*smoothstep(.57,.84,r/lip);
      float barrel=1.-smoothstep(.724,.802,r/lip);
      vec3 light=bounce*(.83-.41*under)+keyLight*(.212*shade);
      vec3 rim=wheelFinish.w==2.?vec3(.474,.297,.129):vec3(.303,.311,.326);
      if(coachFinish.z>.5)rim=mix(rim,forgedRim(coachFinish.z),.67);
      float pad=smoothstep(.086,.112,vWheel.z)*(1.-smoothstep(.175,.21,vWheel.z))
        *(1.-smoothstep(.071,.109,abs(vWheel.y)))*float(wheelFinish.w<1.5);
      vec3 inside=mix(vec3(.051+.168*barrel),vec3(.69,.051,.016),pad);
      vec3 mean=mix(inside,rim,face)*light+reflection*.046;
      c=mix(c,mean,vWheel.x*travel);
    }
  }
  return c*cavity;
}
#endif
`
