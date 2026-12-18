import {Vector3} from 'three';
import {clamp,delta,mix} from './rig.js';

export function createCamera(game,player) {
  const {camera,physics,input,debug,params}=game;
  const eye=new Vector3(), pivot=new Vector3(), target=new Vector3(), offset=new Vector3(), ray=new Vector3();
  let yaw=player.heading,pitch=.135, orbit=0, distance=3.35, zoom=0, aim=0, age=0, shake=0, decay=1;
  let reset=true,playing=false, obstruction=100, idle=0, followY=0;
  const options={static:true,surfaces:true,dynamic:false};
  game.events.on('camera:shake',event=>{
    shake=Math.max(shake,clamp(event?.intensity??event??.05,0,.45));
    decay=shake/Math.max(.04,event?.duration||.24);
  });
  function cinematic(dt) {
    age+=dt;
    const u=age*.036;
    const shot=Math.floor(age/18)%3, t=age%18;
    if(shot===0) {
      eye.set(1185-2.7*t,48-1.15*t,-192+8*t);
      target.set(1050,11,64+3*t);
    } else if(shot===1) {
      eye.set(810-2*t,112+14*Math.sin(u),250-12*t);target.set(195,71,-225+3*t);
    } else {
      eye.set(705+8*t,73-2*t,-596+4*t); target.set(1080,18,-440+4*t);
    }
    camera.position.copy(eye);camera.lookAt(target);
    if(camera.fov!==52){camera.fov=52;camera.updateProjectionMatrix();}
    reset=true;
  }
  function update(dt) {
    if(debug.freecam||debug.photo||debug.fixed||params.cam||params.shot){reset=true;return;}
    if(game.state==='title'){playing=false;cinematic(dt);return;}
    if(game.state!=='playing')return;
    const vehicle=player.vehicle, pos=player.position, speed=vehicle?.speed||0, settings=game.ui?.settings;
    const active=player.controlsEnabled, mouse=input.mouse;
    if(!playing){yaw=player.heading;playing=true;}
    if(active&&input.pressed('KeyC')) zoom=(zoom+1)%3;
    const look=active&&(mouse.dx||mouse.dy), sensitivity=(settings?.sensitivity??1)*.0023;
    if(look){
      yaw-=mouse.dx*sensitivity;
      pitch=clamp(pitch+mouse.dy*sensitivity*(settings?.invertY?-1:1),-.89,1.12);
    }
    orbit=look?1.48:Math.max(0,orbit-dt);
    if(vehicle&&!orbit&&speed>1.5) {
      yaw+=delta(yaw,vehicle.heading)*(1-Math.exp(-dt*Math.min(6,speed*.45)));
      pitch=mix(pitch,.182,1-Math.exp(-dt*2));
    }
    const aiming=active&&input.action('aim')&&!vehicle;
    idle=look||aiming||vehicle||player.velocity.lengthSq()>.015||input.action('attack')?0:idle+dt;
    if (idle>35&&!params.bench) {yaw+=dt*.078;pitch=mix(pitch,.07,1-Math.exp(-dt*.4));}
    const k=reset?1:1-Math.exp(-dt*12);
    aim=mix(aim,aiming?1:0,k);
    const wanted=vehicle?Math.max(5.15,(vehicle.length||4.6)*.8+2)+Math.min(speed*.055,2.4):3.32;
    distance=mix(distance,mix(wanted*[1,1.38,.75][zoom],1.36,aim),k);
    const fov=mix(settings?.fov??60,46,aim)+Math.min(speed*.3,13);
    if(Math.abs(camera.fov-fov)>.005){camera.fov=mix(camera.fov,fov,k);camera.updateProjectionMatrix();}
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const shoulder=vehicle?0:mix(.31,.49,aim);
    followY=mix(followY,pos.y,reset||Math.abs(followY-pos.y)>2?1:1-Math.exp(-dt*13));
    const up=vehicle?Math.max(1.17,(vehicle.height||1.5)*.79):mix(1.24,1.464,aim);
    pivot.set(pos.x,followY+up,pos.z);
    const lead=vehicle?.035:.038*(1-aim);
    target.copy(pivot);
    target.x+=player.velocity.x*lead-cos*shoulder;
    target.z+=player.velocity.z*lead+sin*shoulder;
    offset.set(-sin*Math.cos(pitch),Math.sin(pitch),-cos*Math.cos(pitch));
    eye.copy(target).addScaledVector(offset,distance);
    ray.subVectors(eye,pivot);
    const length=ray.length(); ray.normalize();
    const hit=physics.raycast(pivot,ray,length+.21,options);
    const max=hit?Math.max(.23,hit.distance-.23):length;
    obstruction=reset?max:Math.min(max,mix(obstruction,max,1-Math.exp(-dt*10)));
    camera.position.copy(pivot).addScaledVector(ray,obstruction);
    const floor=physics.groundAt(camera.position.x,camera.position.z,pivot.y+.25);
    if(floor) camera.position.y=Math.max(camera.position.y,floor.y+.21);
    if(shake>0){
      age+=dt;camera.position.y+=Math.sin(age*76)*shake;camera.position.x+=Math.cos(age*93)*shake;
      shake=Math.max(0,shake-decay*dt);
    }
    if(aim>.05) target.copy(camera.position).addScaledVector(offset,-1);
    camera.lookAt(target);
    reset=false;
  }
  return {update,cinematic,get yaw(){return yaw;},get pitch(){return pitch;},reset(h){yaw=h;pitch=.135;reset=true;}};
}
