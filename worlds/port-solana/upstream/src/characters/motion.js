import {Vector3,Quaternion} from 'three';
import {strideFor,pelvisAt,footAt} from './gait.js';
const supportA={},supportB={},resting={x:0,z:0,h:0,pitch:0,toe:0};
import {mix,clamp,tau,smooth,sides,delta} from './rig.js';

const pos=new Vector3(),dir=new Vector3(),up=new Vector3(0,1,0);
const elbowAxis=new Vector3(),wrist=new Vector3(),joint=new Vector3(),down=new Vector3(0,-1,0);
const inverse=new Quaternion(),aimDirection=new Vector3(),worldTarget=new Vector3();
const east=new Vector3(1,0,0),toward=new Vector3(0,0,1);
const thighRest=new Vector3(0,-.42,.012).normalize(),shinRest=new Vector3(0,-.428,-.012).normalize();
const restUpper=new Quaternion(),restFore=new Quaternion(),restPalm=new Quaternion();
const desired=new Quaternion(), pelvisSpace=new Quaternion(), neutral=new Vector3(0,0,1);
const duration={punch:.47,reload:1.42,shoot:.22,wave:2,arSwipe:1.42,boardFlyer:1.17,enterCar:1.1,exitCar:.93,hit:.46,fall:1.9,jump:.74,vault:.72};
export function play(c,name) {
  name=({meditation:'meditate',swipe:'arSwipe',warden:'wardenStance',holo:'holoCall',boarding:'boardFlyer'})[name]||name;
  if(name==='die')c.alive=false;
  if(name===c.action && !duration[name]) return;
  if(name==='punch')c.combo=1-c.combo;
  c.action=name; c.timer=0;
}
function bustHeight(c) {return c.body.style==='bun'?.898:.865;}
export function step(c,dt,game) {
  const p=c.position,v=c.velocity,ph=game.physics;
  c.clock+=dt;c.timer+=dt;
  if(c.timer>duration[c.action])play(c,'idle');
  if(c.transition)return;
  if(c.ejection&&c.alive&&!c.vehicle){
    // The driver clears the jamb first and continues toward the pavement.
    // AI can submit a move while the outgoing driver finishes this gesture.
    const e=c.ejection, u=clamp(e.t+=dt/.435,0,1);
    p.copy(e.start).lerp(e.end,smooth(u));
    p.y+=.078*Math.sin(Math.PI*u);
    const clear=.54*smooth(u,.08,.49)*(1-smooth(u,.77,1));
    p.x-=clear*Math.sin(e.heading);p.z-=clear*Math.cos(e.heading);
    c.heading=e.heading+1.12*smooth(u);
    c.walk=c.run=0;
    if(u===1){
      c.ejection=null;c.lastFloor=p.y;c.grounded=true;c.play('fall');
    }
    return;
  }
  if(c.vehicle) {
    const seat=c.vehicle.seatPosition(c.seat||0);
    c.seatDrop=0;
    p.copy(seat);p.y-=.94*c.scale;
    const spec=c.vehicle.spec;
    if(spec&&!spec.bike&&!spec.boat&&!spec.air){
      const room=spec.height-spec.seatY-.096;
      c.seatDrop=clamp(bustHeight(c)*c.scale-room,0,.145);
      p.y-=c.seatDrop;
    }
    c.heading=c.vehicle.heading;
    v.copy(c.vehicle.velocity);
    c.speed=c.walk=c.run=0;
    return;
  }
  if(c.rag){ragStep(c,dt,ph);return;}
  if(c.action==='sit'||c.action==='meditate'){c.speed=c.walk=c.run=0;c.velocity.set(0,0,0);return;}
  const immobile=!c.alive||c.action==='sit'||c.action==='sunbathe'||c.action==='cower'||c.action==='fall';
  const k=1-Math.exp(-dt*(c.grounded?15:3.8));
  const requestX=c.move.x+(c.social?.dx||0), requestZ=c.move.z+(c.social?.dz||0);
  const velocityTarget=game.characters?.corridor?.steer(c,requestX,requestZ);
  v.x=mix(v.x,immobile?0:(velocityTarget?.x??requestX),k);
  v.z=mix(v.z,immobile?0:(velocityTarget?.z??requestZ),k);
  if(Math.abs(v.x)+Math.abs(v.z)<.005)v.x=v.z=0;
  const prevX=p.x,prevZ=p.z,scale=c.scale;
  if(!c.grounded){v.y-=dt*17;p.y+=v.y*dt;}
  if(v.x||v.z||!c.grounded) {
    const next=ph.collideCircle(p.x+v.x*dt,p.z+v.z*dt,p.y+.29,p.y+1.65*scale,.247);
    if(c.body.hero&&game.vehicles&&c.grounded){
      for(const car of ph.queryDynamic(next.x,next.z,1.3,'vehicle')){
        if(!car.width||car.speed>2||Math.abs(car.position.y-p.y)>1.36)continue;
        const cos=Math.cos(car.heading),sin=Math.sin(car.heading);
        const dx=next.x-car.position.x,dz=next.z-car.position.z;
        const x=dx*cos-dz*sin,z=dx*sin+dz*cos;
        const a=car.width*.5+.204-Math.abs(x),b=car.length*.5+.204-Math.abs(z);
        if(a>0&&b>0) {
          if(a<b){next.x+=Math.sign(x)*a*cos;next.z-=Math.sign(x)*a*sin;}
          else {next.x+=Math.sign(z)*b*sin;next.z+=Math.sign(z)*b*cos;}
        }
      }
    }
    p.x=next.x;p.z=next.z;
    const floor=ph.groundAt(p.x,p.z,p.y+.34);
    const y=floor?.y??game.city?.groundHeight(p.x,p.z)??c.lastFloor;
    if(v.y<=0 && p.y<=y+(c.grounded?.33:.035)) {
      if(v.y< -3)c.land=clamp(-v.y*.016,.035,.17);
      c.lastFloor=p.y=y;c.grounded=true;v.y=0;
    } else c.grounded=false;
  }
  const dx=p.x-prevX,dz=p.z-prevZ;
  c.speed=dt>0?Math.min(Math.hypot(dx,dz)/dt,Math.hypot(v.x,v.z)):0;
  if(c.aim&&c.look) c.heading+=delta(c.heading,Math.atan2(c.look.x-p.x,c.look.z-p.z))*(1-Math.exp(-dt*24));
  else if(c.speed>.07) c.heading+=delta(c.heading,Math.atan2(v.x,v.z))*(1-Math.exp(-dt*14));
  const run=smooth(c.speed,1.65,3.45);
  c.stride=strideFor(c.speed)*mix(c.social?.pace??1,1,run);
  c.phase=(c.phase+c.speed*dt/(scale*c.stride))%1;
  c.land*=Math.exp(-dt*11);
  c.run=run;
  c.walk=mix(c.walk,smooth(c.speed,.03,1.04),1-Math.exp(-dt*22));
}

export function animate(c,game,probe=true) {
  const r=c.rig.map,b=c.body;
  const t=c.clock, a=c.phase*tau, walk=c.walk,run=c.run, swerve=Math.sin(a), cos=Math.cos(a);
  // Four unequal interblink intervals per cycle, independent of speed.
  const bt=(t+((b.seed||0)%53)*.137)%16.12;
  const blink=Math.min(Math.abs(bt-1.14),Math.abs(bt-4.02),Math.abs(bt-9.39),Math.abs(bt-12.82));
  r.lids.scale.y=.025+.975*smooth(blink,.012,.103);
  r.head.position.y=.063;r.head.position.z=.016;
  const act=c.action, seated=c.vehicle||act==='sit'||act==='driving', bike=!!c.vehicle?.spec?.bike||c.vehicle?.type==='motorbike';
  const sitting=c.ejection?1-smooth(c.ejection.t,0,.93):c.transition?c.sitting:seated?1:0;
  const social=c.social,carriage=social?.carriage??1;
  const gestureTime=act==='arSwipe'?c.timer:social?.swipe||0;
  const meditate=act==='meditate',swipe=act==='arSwipe'||gestureTime>0,call=act==='holoCall',sentinel=act==='wardenStance'||b.warden&&act==='idle';
  const boarding=act==='boardFlyer'||c.transition&&(c.transition.v?.spec?.flyer||c.transition.v?.flight||c.transition.v?.spec?.hover);
  const boardStep=boarding?Math.sin(Math.PI*clamp(c.transition?c.progress:c.timer/1.17,0,1)):0;
  const guard=act==='cower',crouch=guard?1.19:act==='crouch'?1.18:0;
  const filming=act==='film',push=act==='push',cycle=act==='cycle',skate=act==='skate';
  const crank=t*clamp(c.speed*1.59,2.1,10.3);
  const skating=Math.sin(t*4.3);
  const driver=c.vehicle&&!c.seat&&!c.transition&&c.vehicle.wheelPosition;
  const wheel=driver?c.vehicle.wheelPosition():null;
  const jump=!c.grounded&&!seated?1:0, vault=act==='vault'?Math.sin(c.timer/.72*Math.PI):0;
  const aim=c.aim||act==='aim'||act==='shoot', recoil=act==='shoot'?Math.exp(-c.timer*17):0;
  const aged=smooth(b.age||29,42,75);
  const atRest=act==='idle'&&!sentinel&&!aim&&!sitting&&!jump&&!c.held&&!c.transition&&!c.rag&&c.alive;
  const rest=atRest?1-smooth(walk,.024,.61):0;
  const relaxed=rest>0&&!swipe&&social?.kind!=='conversation';
  const fold=c.idlePose==='fold'&&relaxed,checking=c.idlePose==='phone'&&relaxed;
  const pocket=c.idlePose==='pocket'&&relaxed&&!b.skirt;
  const poseLean=b.warden?.016:b.synthetic?.26:c.idlePose==='lean'?1.71:1;
  const weightShift=Math.sin(.62*t+1.1+((b.seed||0)%11)*.49),relax=(1-walk)*(1-sitting)*(1-jump)*(1-crouch);
  const breath=Math.sin(t*(2.36-.41*aged))*(b.synthetic?.13:1), leanIdle=weightShift*(.042+.007*aged)*relax*poseLean*carriage;
  const flinch=act==='hit'?Math.sin(c.timer*Math.PI/.46):0;
  const tilt=walk*swerve*(b.synthetic?.024:b.f?.053:.037), twist=walk*cos*(b.synthetic?.082:.117)*carriage;
  let y=mix(.926,walk?pelvisAt(c):.926,walk)-c.land-.31*crouch;
  if(walk){footAt(supportA,c,c.phase,1,y);footAt(supportB,c,(c.phase+.5)%1,-1,y);}
  const x=mix(leanIdle*1.33,.023*swerve,walk);
  const bench=act==='sit';
  const dirX=Math.sin(c.heading),dirZ=Math.cos(c.heading);
  let slope=0, left=0,right=0;
  if(probe&&!jump&&!seated&&!c.transition&&!c.rag&&c.alive){
    for(const s of sides) {
      const p=walk?(s>0?supportA:supportB):resting;
      const z=mix(.082*s,p.z,walk)*c.scale,lateral=mix((b.hip+.03)*s,p.x,walk)*c.scale;
      const h=game.physics.groundAt(c.position.x+lateral*dirZ+z*dirX,c.position.z-lateral*dirX+z*dirZ,c.position.y+.3);
      const dy=clamp(((h?.y??c.position.y)-c.position.y)/c.scale,-.25,.25);
      if(s>0)left=dy;else right=dy;
    }
    slope=Math.min(left,right);
    y+=slope;
  }
  // Bench origins are at ground level. Account for the resident's scale
  // and the tissue between the hip joint and a 46 cm seat cushion.
  r.hips.position.set(x*(1-sitting),mix(y,bench?.46/c.scale+.092:.94,sitting),-.078*crouch);
  r.hips.rotation.set(0,-twist+.062*relax,tilt*.5+leanIdle*1.18);
  r.spine.rotation.set(.017+.076*aged-.28*flinch+walk*(.038+.16*run)+.41*crouch+.42*vault+(bike?.32:-.1)*sitting,.76*twist,-tilt*.85-leanIdle*1.56);
  if(c.transition||c.ejection) {
    const duck=Math.sin(Math.PI*sitting);
    r.spine.rotation.x+=duck*.59;
    r.spine.rotation.z+=duck*.21;
    r.hips.position.y-=.103*duck;
  }
  const dance=act==='dance';
  if(dance){
    r.hips.position.x+=.072*Math.sin(t*3.4);r.hips.position.y-=.044+.043*Math.cos(t*6.8);
    r.hips.rotation.set(.043,.22*Math.sin(t*3.4),.114*Math.cos(t*3.4));
    r.spine.rotation.set(.11,.24*Math.sin(t*3.4+.76),-.13*Math.cos(t*3.4));
  }
  if(meditate){
    r.hips.position.set(0,.146+.004*breath,0);r.hips.rotation.set(0,0,0);
    r.spine.rotation.set(.048,0,0);
  }else if(boardStep){
    r.spine.rotation.x+=boardStep*.29;r.hips.position.y+=boardStep*.047;
  }
  if(cycle){
    r.hips.position.set(.011*Math.sin(crank),1.014,-.071);
    r.hips.rotation.set(0,.057*Math.cos(crank),.041*Math.sin(crank));
    r.spine.rotation.set(.504,-r.hips.rotation.y,-r.hips.rotation.z);
  }else if(skate){
    r.hips.position.set(-.027+.044*skating,.942+.021*skating,-.034);
    r.hips.rotation.set(0,.826,.057*skating);
    r.spine.rotation.set(.18,-.291,-.076*skating);
  }else if(push)r.spine.rotation.x+=.14;
  r.chest.rotation.set(-.024+breath*.012+recoil*-.06,twist*1.28+(aim?-.2:0)-.054*weightShift*rest,.12*leanIdle);
  let gaze=.13*Math.sin(t*.76)+.066*Math.sin(t*1.9),nod=.015*Math.cos(t*1.7)-walk*(.04+.13*run);
  if(c.look){
    const d=dir.subVectors(c.look,c.position);
    gaze=clamp(delta(c.heading,Math.atan2(d.x,d.z)),-1,1);
    nod=clamp(-Math.atan2(d.y-1.59*c.scale,Math.hypot(d.x,d.z)),-.6,.59);
  } else if(seated) gaze=(c.vehicle?.controls?.steer||0)*.4;
  else if(!b.hero&&game?.player&&atRest){
    const viewer=game.player.position;
    const dx=viewer.x-c.position.x,dz=viewer.z-c.position.z;
    const dist=Math.hypot(dx,dz),angle=delta(c.heading,Math.atan2(dx,dz));
    const attention=(1-smooth(dist,1.53,4.02))*(1-smooth(Math.abs(angle),1.18,2.1));
    const idleYaw=.43*Math.sin(t*.43+b.seed)*smooth(Math.sin(t*.81),-.75,.18);
    gaze=mix(checking?.035:idleYaw+gaze,clamp(angle,-1.04,1.04),attention);
    nod=mix(checking?.53*rest:nod-.05*aged,clamp(-Math.atan2(viewer.y+1.52-c.position.y-1.545*c.scale,dist),-.47,.51),attention);
  }
  if(r.mandible){
    const talk=social?.talk??0;
    const articulation=talk?Math.max(0,.49+.34*Math.sin(23*t)+.24*Math.sin(14.2*t+1)+.19*Math.cos(32*t)):0;
    r.mandible.rotation.x=talk*.081*articulation*(1-(social?.sip||0))*(1-(c.pulseLook||0));
  }
  if(social){
    if(social.kind==='conversation'||bench){
      gaze=social.yaw+.033*Math.cos(t*3.1);
      nod=.024+.088*social.listen*Math.cos(6.1*t)+.052*social.talk*Math.sin(t*7)-.122*social.sip;
      r.chest.rotation.y+=.156*social.yaw;
      r.spine.rotation.x+=.052*social.talk+.098*social.sip;
    }
    if(swipe){
      const engage=smooth(gestureTime,0,.23)*(1-smooth(gestureTime,1.03,1.42));
      gaze=mix(gaze,mix(-.42,.39,smooth(gestureTime,.28,.91)),engage);nod=mix(nod,.34,engage);
    }
    if(c.pulseLook){
      const pulse=c.pulseLook*(1-.84*social.sip);
      const source=game.uniforms.uMeridianPulse.value;
      const yaw=delta(c.heading,Math.atan2(source.x-c.position.x,source.z-c.position.z));
      gaze=mix(gaze,clamp(yaw,-.63,.63),pulse);
      nod=mix(nod,-.58-.26*social.n,pulse);r.chest.rotation.x-=.088*pulse;
    }
  }
  r.head.rotation.set(nod+.34*crouch-.25*flinch,gaze-twist*.7+(aim?.18:0),-tilt*.25+.022*Math.sin(t*1.4));
  if(cycle||skate){
    r.chest.rotation.y=0;
    r.head.rotation.x=cycle?-.407:-.155;
    r.head.rotation.y=skate?-.451:.024*Math.cos(crank);
  }
  if(meditate){r.head.rotation.set(.124+.014*breath,0,0);r.lids.scale.y=.012;}
  if(sentinel&&!c.look){
    const track=smooth(Math.sin(.55*t),-.13,.18);
    r.head.rotation.set(.097-.04*walk,.184*track-.089,-.024*relax);
    r.spine.rotation.x+=.037*relax;
  }
  if(b.synthetic)r.lids.scale.y=1;
  if(call&&!c.look)r.head.rotation.set(.18,-.11,0);
  if(c.phone){
    if(checking){
      worldTarget.set(.009,1.285+.007*breath,.339).multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      c.phone.position.copy(r.head.worldToLocal(worldTarget));
      r.head.getWorldQuaternion(inverse).invert();
      c.phone.rotation.set(-.53,Math.PI/2,0);
      c.phone.quaternion.premultiply(c.object.quaternion).premultiply(inverse);
      c.phone.scale.setScalar(rest);
    } else {
      c.phone.position.set(act==='talkPhone'?-.092:0,.054,.014);
      c.phone.rotation.set(-.28,.14,-.035);
      c.phone.scale.setScalar(act==='talkPhone'?1:.0001);
    }
  }
  for(const s of sides) {
    const support=walk?(s>0?supportA:supportB):resting;
    const ground=s>0?left:right;
    const z=mix(.082*s,support.z,walk);
    const h=ground+mix(.0888,support.h,walk);
    const legY=y-h+s*tilt*b.hip*.5;
    const knee=Math.acos(clamp((legY*legY+z*z-.42**2-.428**2)/(2*.42*.428),-.999,.9999));
    let thigh=-Math.atan2(z,legY)-knee*.5+.028;
    let shin=knee-.056;
    let heel=walk*support.pitch;
    if(jump){thigh=s>0?-1.02:-.15;shin=s>0?1.33:1.07;heel=.35;}
    if(vault){thigh-=.6*vault;shin+=.8*vault;}
    thigh=mix(thigh,bike?-1.17:bench?-1.55:-1.43,sitting);shin=mix(shin,bike?1.77:bench?1.53:1.29,sitting);
    r['thigh'+s].rotation.set(thigh,twist,s*(bike?.32*sitting:.042*(1-walk))-.4*tilt);
    r['calf'+s].rotation.x=shin;
    r['foot'+s].rotation.set(heel-thigh-shin,s*.084,0);
    r['toe'+s].rotation.x=support.toe*walk;
    if(cycle){
      solveLeg(r,s,.123*s,.385+.158*s*Math.cos(crank),.046+.158*s*Math.sin(crank),.094+.12*s*Math.sin(crank));
      r['toe'+s].rotation.x=0;
    }else if(skate){
      solveLeg(r,s,-.044,.195,s*.182,0,1.22-.19*s);
      r['toe'+s].rotation.x=0;
    }else if(meditate){
      solveLeg(r,s,-s*.151,s>0?.118:.085,.29+s*.053,.09,-s*1.23,true);
    }else if(boardStep&&s===1){
      solveLeg(r,s,.115,h+.284*boardStep,.12+.22*boardStep,.073);
    }else if(bench){
      solveLeg(r,s,s*(b.hip+.026),.0888,.442+.039*s,0);
    }else if(c.vehicle&&!bike&&!c.transition&&Number.isFinite(c.vehicle.spec?.floor)){
      const spec=c.vehicle.spec;
      const h=.94+(spec.floor+.157+(c.seatDrop||0)-spec.seatY)/c.scale;
      const forward=c.seat ? .441 : .519;
      solveLeg(r,s,s*(b.hip+.014),clamp(h,.446,1.01),forward+.019*s,.124);
    }else if(!jump&&!sitting&&!c.rag&&c.alive&&act!=='fall'&&act!=='sunbathe'){
      const lateral=mix(s*(b.hip+(sentinel?.047:.03)),support.x,walk);
      const strideYaw=c.aim?Math.atan2(c.velocity.x,c.velocity.z)-c.heading:0;
      const goalX=lateral+z*Math.sin(strideYaw),goalZ=z*Math.cos(strideYaw)+(sentinel?.035*s*(1-walk):0);
      solveLeg(r,s,goalX,h,goalZ,heel);
    }
    let upper=.118+walk*s*Math.cos(a-.083)*(.412+.36*run)*carriage,elbow=-.246-walk*(.15+.081*s*cos+.91*run),spread=s*(.094+.023*breath+.048*walk),turn=0;
    if(!b.hero&&!b.synthetic)spread+=s*(.051*smooth(b.mass,.51,1)+.03*aged);
    if(r.hem1_1&&!sitting)spread+=s*(.052+.118*walk*smooth(upper,-.49,.55));
    if(!aim&&!sitting&&act==='idle'){
      const rest=(.5+.5*s*weightShift)*relax;
      elbow-=rest*.32;upper+=rest*.11;
      spread+=s*.034*rest;
    }
    if(dance){upper=-.57+.48*s*Math.cos(t*3.4);spread=s*(.82+.41*Math.sin(t*3.4+s));elbow=-1.46-.53*Math.cos(t*3.4+s);}
    if(sentinel&&!sitting){
      const stride=Math.cos(a-.084);
      upper=mix(.083+s*.067,.08+s*stride*(.28+.54*run),walk);
      elbow=mix(-.217+s*.041,-.307-.88*run,walk);
      spread=s*(.089+.017*walk);
    }
    if(boardStep&&s===-1){upper=-1.18*boardStep;elbow=-.87*boardStep;spread=-.51*boardStep;}
    if(jump){upper=.27*s-.5;spread=s*.67;elbow=-.65;}
    if(aim){upper=-1.14+nod-recoil*.15;elbow=-.46;spread=.02*s;turn=s>0?-.19:.23;}
    if(act==='reload'){upper=-.44;elbow=-1.52;turn=-.46*s;}
    if(act==='punch'&&s===(c.combo?1:-1)){
      const punch=Math.sin(Math.PI*c.timer/.47);
      upper=-.41-1.08*punch;elbow=-1.53+1.42*punch;r.chest.rotation.y-=s*.4*punch;
    }
    const raise=act==='hands_up'||(act==='wave'&&s<0);
    const phone=act==='talkPhone'&&s<0;
    if(raise){spread=s*1.96;upper=-.53;elbow=-.36;turn=-s*.23;}
    if(act==='talkPhone'&&s<0){upper=-.93;elbow=-2.42;spread=-.33;turn=.13;}
    if(skate){upper=.06+.45*s*skating;spread=s*(.71+.19*skating);elbow=-.36;}
    if(guard){upper=-1.49;elbow=-2.21;spread=s*.44;}
    else if(crouch&&!aim){upper=.14;elbow=-1.21;spread=s*.24;}
    if(c.transition){upper-=.56*Math.sin(c.progress*Math.PI);spread+=s*.32;}
    if(sitting){upper=mix(upper,bike?-.75:-.79,sitting);elbow=mix(elbow,bike?-.69:-1.15,sitting);}
    if(bench){upper=-.18;elbow=-.76;spread=s*.104;turn=-.27*s;}
    r['arm'+s].rotation.set(upper,turn,spread,'YXZ');
    r['fore'+s].rotation.set(elbow,0,-s*.076);
    r['hand'+s].rotation.set(-.035,s*.14,-s*.032);
    const pulling=s===-1&&c.transition?.driver?.ejection;
    const reachProp=cycle||push||filming||guard;
    if(wheel||aim&&!seated||phone||raise||pulling||reachProp) {
      // Targets are transformed to clavicle space so spine twist, steering,
      // different arm spans and vehicle pitch all enter the same two-link solve.
      const arm=r['arm'+s], fore=r['fore'+s];
      if(wheel){
        const turn=(c.vehicle.controls?.steer||0)*1.14;
        worldTarget.set(s*(bike?.289:.147)*Math.cos(turn),s*.147*Math.sin(turn)+.03,-.044)
          .applyQuaternion(c.vehicle.quaternion||inverse.identity()).add(wheel);
      } else if(reachProp){
        if(cycle)worldTarget.set(s*.243,1.15,.405);
        else if(push)worldTarget.set(s*.196,1.196,.312);
        else if(filming)worldTarget.set(s*.058,1.43,.36);
        else worldTarget.set(s*.095,1.39,.236);
        worldTarget.multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      } else if(pulling){
        worldTarget.copy(c.transition.driver.position);worldTarget.y+=1.285*c.transition.driver.scale;
      } else if(aim){
        const reach=s>0?.527:.447;
        worldTarget.set(-.087+s*.026,1.409-Math.sin(nod)*reach+recoil*.062,Math.cos(nod)*reach-.04*recoil)
          .multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      } else if(raise) {
        const wave=act==='wave'?.091*Math.sin(t*10):0;
        worldTarget.set(s*(.338+wave),1.799,.168).multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      } else {
        worldTarget.set(-.122,1.558,.063).multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      }
      arm.parent.worldToLocal(worldTarget);
      reachHand(arm,fore,worldTarget,s,phone?1:raise||guard?2:0);
      if(reachProp){
        fore.getWorldQuaternion(inverse).invert();
        const h=r['hand'+s];
        h.rotation.set(filming?Math.PI-.18:guard?2.65:-.86,0,guard?-.72*s:0);
        h.quaternion.premultiply(c.object.quaternion).premultiply(inverse);
      }
      if((raise||phone)&&!wheel){
        fore.getWorldQuaternion(inverse).invert();
        const wave=act==='wave'?.5*Math.sin(t*10+.48):0;
        const hand=r['hand'+s];
        hand.quaternion.setFromAxisAngle(toward,s*(Math.PI+.09+wave)).premultiply(c.object.quaternion).premultiply(inverse);
      }else if(aim&&!wheel){
        const hand=r['hand'+s];
        fore.getWorldQuaternion(inverse).invert();
        hand.quaternion.setFromAxisAngle(east,nod-Math.PI*.5).premultiply(c.object.quaternion).premultiply(inverse);
      }
    }
    const sip=bench&&s<0&&c.cup?.visible;
    const explain=social?.talk>.005&&s===(bench||social.n>.51?1:-1)&&!swipe&&act!=='wave';
    const interact=meditate||call||swipe&&s<0||sip||explain;
    if(fold||checking||pocket||interact){
      const arm=r['arm'+s],fore=r['fore'+s],palm=r['hand'+s];
      restUpper.copy(arm.quaternion);restFore.copy(fore.quaternion);restPalm.copy(palm.quaternion);
      const girth=.036*b.mass+.029*smooth(b.mass,.48,1);
      if(sip){
        const lift=social.sip;
        worldTarget.set(-.013,.01,.13);
        c.object.worldToLocal(r.head.localToWorld(worldTarget));
        c.cup.position.set(-.185,r.hips.position.y+.329,.341).lerp(worldTarget,lift);
        c.cup.rotation.x=-.67*lift;
        worldTarget.copy(c.cup.position);worldTarget.x-=.072;worldTarget.y-=.037;worldTarget.z-=.055;
      }else if(explain){
        const beat=Math.sin(t*5.76+social.n*9);
        worldTarget.set(s*(.204+.076*Math.sin(t*3.87)),r.hips.position.y+.302+.081*beat,.294+.062*Math.cos(t*4.82));
      }
      else if(meditate)worldTarget.set(s*.293,.297,.253);
      else if(swipe)worldTarget.set(mix(-.239,.246,smooth(gestureTime,.32,.855)),1.386+.039*Math.sin(3.94*gestureTime),.387);
      else if(call)worldTarget.set(s*.094,1.215-.064*s,.324);
      else if(fold)worldTarget.set(-s*.115,1.258+s*.029,.171+girth+(b.f?.024:0));
      else if(checking)worldTarget.set(.009+s*.067,1.218+.007*breath,.289);
      else worldTarget.set(s*(b.hip+.031),.984+.009*s,.079+girth);
      worldTarget.multiplyScalar(c.scale).applyQuaternion(c.object.quaternion).add(c.position);
      arm.parent.worldToLocal(worldTarget);
      reachHand(arm,fore,worldTarget,s,fold?3:checking||sip||explain?4:5);
      fore.getWorldQuaternion(inverse).invert();
      if(sip)palm.rotation.set(-1.97-.42*social.sip,.13,-.16);
      else if(explain)palm.rotation.set(-1.89+.41*Math.sin(t*5.76),-.34*s,s*1.37);
      else if(meditate)palm.rotation.set(-1.33,0,-s*1.34);
      else if(swipe)palm.rotation.set(-2.66,.08,.33);
      else if(call)palm.rotation.set(-1.46,-s*.31,-s*.32);
      else if(fold)palm.rotation.set(-.39,s*1.31,-s*1.61,'ZXY');
      else if(checking)palm.rotation.set(-2.52,.43*s,-s*.19);
      else palm.rotation.set(.35,-.21*s,-s*.23);
      palm.quaternion.premultiply(c.object.quaternion).premultiply(inverse);
      const ease=explain?social.talk:swipe?smooth(gestureTime,0,.31)*(1-smooth(gestureTime,.93,1.42)):interact?1:rest;
      if(ease<1){
        arm.quaternion.slerp(restUpper,1-ease);fore.quaternion.slerp(restFore,1-ease);
        palm.quaternion.slerp(restPalm,1-ease);
      }
    }
    const curl=sip?.86:explain?.23:meditate||swipe?.14:call?.34:fold?.59:checking?.69:pocket?.19:act==='punch'?1.43:aim||push||cycle||seated&&!bench?1.02:raise||phone||guard?.14:filming?.49:.37+run*.55;
    const hand=r['hand'+s];
    if(hand.userData.curl!==curl)for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      const finger=r['digit'+s+'_'+i+j];
      const closed=smooth(curl,.43,1.3);
      const angle=i===4?.177+.34*closed:curl*mix(.66+i*.135,1.006+i*.023,closed);
      finger.rotation.z=-s*angle*(j===0?.68:j===1?1.15:.71);
      finger.rotation.x=i===4?-.11+.44*closed:(i-1.4)*.028*(1-closed);
    }
    hand.userData.curl=curl;
  }
  if(c.rag||!c.alive||act==='fall'||act==='sunbathe'){
    const q=c.rag?.tilt??(act==='fall'?smooth(c.timer,0,.58)*(1-smooth(c.timer,1.3,1.9)):1);
    r.hips.position.y=c.rag?(c.rag.hip.y-c.rag.floor)/c.scale:mix(y,.129,q);
    r.hips.rotation.x=-q*1.55;
    r.hips.rotation.z=c.rag?.swing??0;
    r.lids.scale.y=c.alive?r.lids.scale.y:.04;
    r.head.rotation.x=.18;
    for(const s of sides){
      const drift=c.rag?Math.sin(c.rag.time*12)*Math.exp(-2.7*c.rag.time):0;
      r['arm'+s].rotation.z=s*(.79*q+.41*drift);
      r['thigh'+s].rotation.z=s*(.19*q+.09*drift);
      r['calf'+s].rotation.x+=Math.abs(drift)*.43;
    }
  }
  if(r.hem1_1)settleCloth(c,r,t,sitting);
}

// Analytic critically damped springs track the advancing thigh on the
// front panels and the trailing leg at the back. Stable across skipped
// animation frames, including a jump from street detail to close range.
function settleCloth(c,r,t,seated){
  const dt=t-(c.hemTime??-1);
  c.hemTime=t;
  const rate=seated?21:14.6+4*c.run;
  const decay=Math.exp(-rate*clamp(dt,0,.24));
  for(const side of sides){
    const thigh=r['thigh'+side].rotation.x,other=r['thigh'+(-side)].rotation.x;
    for(const face of sides){
      const b=r['hem'+side+'_'+face],angle=b.rotation.x;
      const leader=face>0?Math.min(thigh,other):Math.max(thigh,other);
      const drive=clamp(.41*thigh+.59*leader,-1.47,.81);
      const target=seated?-.97:drive*(face*drive<0?.83:.23)+.028+.038*c.run+.018*Math.sin(3.2*t+side+face);
      if(dt<=0||dt>.24){if(dt!==0){b.rotation.x=target;b.userData.speed=0;}continue;}
      const offset=angle-target,term=dt*(b.userData.speed+rate*offset);
      b.rotation.set(target+decay*(offset+term),.023*side*c.walk,side*(.025+.052*Math.abs(drive)));
      b.userData.speed=(b.userData.speed-rate*term)*decay;
    }
  }
}
// Both the stance point and the knee pole are in character space. Undo
// pelvic sway and twist first, so planted shoes stay fixed as weight shifts.
function solveLeg(r,s,x,y,z,heel,footYaw=s*.052,crossed=false) {
  const hip=r.hips,thigh=r['thigh'+s],calf=r['calf'+s];
  pelvisSpace.copy(hip.quaternion).invert();
  wrist.set(x,y,z).sub(hip.position).applyQuaternion(pelvisSpace).sub(thigh.position);
  const a=.42017,b=.42817,d=clamp(wrist.length(),.09,a+b-.00001);
  const along=(a*a+d*d-b*b)/(2*d);
  aimDirection.copy(wrist).normalize();
  if(crossed)elbowAxis.set(s,0,.22);else elbowAxis.copy(neutral).applyQuaternion(pelvisSpace);
  elbowAxis.addScaledVector(aimDirection,-elbowAxis.dot(aimDirection)).normalize();
  joint.copy(aimDirection).multiplyScalar(along).addScaledVector(elbowAxis,Math.sqrt(Math.max(0,a*a-along*along)));
  wrist.sub(joint);
  thigh.quaternion.setFromUnitVectors(thighRest,joint.normalize());
  inverse.copy(thigh.quaternion).invert();
  calf.quaternion.setFromUnitVectors(shinRest,wrist.normalize().applyQuaternion(inverse));
  desired.setFromAxisAngle(east,heel).premultiply(inverse.setFromAxisAngle(up,footYaw));
  inverse.copy(hip.quaternion).multiply(thigh.quaternion).multiply(calf.quaternion).invert();
  r['foot'+s].quaternion.copy(inverse).multiply(desired);
}
function reachHand(arm,fore,target,side,gesture) {
  const a=.284,b=.262;
  wrist.subVectors(target,arm.position);
  const d=clamp(wrist.length(),.046,a+b-.0005);
  wrist.setLength(d);aimDirection.copy(wrist).normalize();
  const along=(a*a+d*d-b*b)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));
  if(gesture===1)elbowAxis.set(.61*side,-.69,1.06);
  else if(gesture===2)elbowAxis.set(.95*side,-.86,.084);
  else if(gesture===3)elbowAxis.set(.41*side,-.93,.64);
  else if(gesture===4)elbowAxis.set(.31*side,-.87,-.23);
  else if(gesture===5)elbowAxis.set(.74*side,-.16,-.8);
  else elbowAxis.set(.34*side,-1,-.18);
  elbowAxis.addScaledVector(aimDirection,-elbowAxis.dot(aimDirection)).normalize();
  joint.copy(aimDirection).multiplyScalar(along).addScaledVector(elbowAxis,height);
  wrist.sub(joint);
  arm.quaternion.setFromUnitVectors(down,joint.normalize());
  inverse.copy(arm.quaternion).invert();
  fore.quaternion.setFromUnitVectors(down,wrist.normalize().applyQuaternion(inverse));
}
// Fixed-step Verlet. Constrain pelvis and shoulder pivots to a trunk length,
// then use their inclination to drive the articulated fall and recovery layer.
function fallPoint(p,previous,friction) {
  pos.copy(p).sub(previous).multiplyScalar(friction);
  previous.copy(p);p.add(pos);p.y-=12/3600;
}
function ragStep(c,dt,ph) {
  const rag=c.rag;
  if(rag.time>=2.4)return;
  const {hip,prev,shoulder,last}=rag;
  rag.accum+=dt;
  while(rag.accum>=1/60) {
    rag.accum-=1/60;rag.time+=1/60;
    const grounded=hip.y<rag.floor+.14*c.scale;
    fallPoint(hip,prev,grounded?.62:.977);
    fallPoint(shoulder,last,grounded?.74:.98);
    rag.floor=ph.groundAt(hip.x,hip.z,rag.floor+.53)?.y??rag.floor;
    const ground2=ph.groundAt(shoulder.x,shoulder.z,rag.floor+.43)?.y??rag.floor;
    for(let i=0;i<4;i++){
      dir.subVectors(shoulder,hip);
      const distance=dir.length()||1;
      dir.multiplyScalar((distance-.504*c.scale)/distance);
      hip.addScaledVector(dir,.4);shoulder.addScaledVector(dir,-.6);
      hip.y=Math.max(hip.y,rag.floor+.128*c.scale);
      shoulder.y=Math.max(shoulder.y,ground2+.137*c.scale);
    }
    rag.tilt=clamp(Math.acos(clamp((shoulder.y-hip.y)/(.504*c.scale),0,1))*2/Math.PI,0,1);
    rag.swing=Math.sin(11*rag.time)*.19*Math.exp(-2*rag.time);
    c.position.set(hip.x,rag.floor,hip.z);
  }
}
