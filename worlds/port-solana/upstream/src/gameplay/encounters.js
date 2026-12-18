import * as T from 'three';
import {clamp,d2,heading} from './common.js';

// NPC behaviour is driven by animation states and the game's collision shapes.
// The movement targets are ephemeral and invalidated when the prop moves.
export function createEncounters(game){
  const rng=game.rng('gameplay/reactions'),states=new WeakMap(),nearby=new Set();
  const origin=new T.Vector3(),ray=new T.Vector3(),goal=new T.Vector3();
  const metrics={covers:0,peeks:0,flanks:0,stagger:0,suppressed:0,shifts:0,blind:0};
  let clock=0;
  function state(c){
    let a=states.get(c);
    if(!a){
      a={c,mode:'seek',post:null,side:rng()<.5?-1:1,until:0,rethink:0,
        last:clock,freeze:0,pressure:0,shotAt:clock+1.19+rng(),aim:new T.Vector3(),phase:rng()*6.28};
      states.set(c,a);
    }
    a.last=clock;nearby.add(a);return a;
  }
  function set(a,mode,duration){
    if(a.mode!==mode){
      if(mode==='peek')metrics.peeks++;
      if(mode==='flank')metrics.flanks++;
    }
    a.mode=mode;a.until=clock+duration;
  }
  function update(dt){
    clock+=dt;
    for(const a of nearby){
      if(!a.c.alive||clock-a.last>.6){nearby.delete(a);continue}
      a.pressure=Math.max(0,a.pressure-dt*.61);
    }
  }
  function flinch(c){
    const a=states.get(c);if(!a)return;
    a.pressure=1;a.freeze=clock+.41;a.shotAt=Math.max(a.shotAt,clock+.88);metrics.stagger++;
    c.setMove(0,0,0);c.setAim(false);set(a,'hide',1.4);
  }
  function notify(start,end){
    ray.subVectors(end,start);
    const length=ray.length();if(length<.05)return;
    ray.divideScalar(length);
    for(const a of nearby){
      const p=a.c.position;
      origin.copy(p);origin.y+=1;origin.sub(start);
      const along=clamp(origin.dot(ray),0,length);
      if(origin.addScaledVector(ray,-along).lengthSq()>7.8)continue;
      metrics.suppressed++;a.pressure=clamp(a.pressure+.73);set(a,'hide',1.2+rng()*.69);
    }
  }
  function post(a,target,shift=false){
    const p=a.c.position;
    let best=169,choice=null;
    function consider(x,z,tx,tz,span,type,car){
      const q=(x-p.x)**2+(z-p.z)**2;
      if(q>=best||shift&&a.post&&(car&&car===a.post.car||d2(a.post,{x,z})<9))return;
      for(const other of nearby)if(other!==a&&other.post&&(other.post.x-x)**2+(other.post.z-z)**2<1.69)return;
      const check=game.physics.collideCircle(x,z,p.y+.15,p.y+1.41,.32);
      if((check.x-x)**2+(check.z-z)**2>.12)return;
      best=q;choice={x,z,tx,tz,span,type,car};
    }
    for(const v of game.gameplay.traffic.grid.near(p,14)){
      if(v.speed>1.5||v.destroyed||v===game.player.vehicle||d2(p,v.position)>196||v.height<1)continue;
      const fx=Math.sin(v.heading),fz=Math.cos(v.heading);
      const x=target.x-v.position.x,z=target.z-v.position.z;
      const side=Math.sign(x*fz-z*fx)||1;
      const w=(v.width*.5+.58)*side;
      const t=v.length*.268;
      for(const end of [t,-t])consider(v.position.x-fz*w+fx*end,v.position.z+fx*w+fz*end,fx,fz,.48,'car',v);
    }
    origin.copy(p);origin.y+=.76;
    for(let i=0;i<12;i++){
      const h=i*Math.PI/6;
      ray.set(Math.sin(h),0,Math.cos(h));
      const hit=game.physics.raycast(origin,ray,Math.min(9,Math.sqrt(best)+.8),{dynamic:false,surfaces:false});
      if(!hit||Math.abs(hit.normal.y)>.43)continue;
      const n=hit.normal;
      const x=hit.point.x+n.x*.57,z=hit.point.z+n.z*.57;
      if((target.x-x)*n.x+(target.z-z)*n.z>1)continue;
      consider(x,z,-n.z,n.x,1.14,hit.tag||'wall');
    }
    if(shift&&!choice){a.rethink=clock+3;return}
    if(shift){metrics.shifts++;metrics.flanks++}
    a.post=choice;
    a.rethink=clock+(choice?5.4:1.33);
    if(choice){metrics.covers++;set(a,'seek',2.3)}
    else set(a,'flank',1.7);
  }
  function play(a,target,allowFire=true){
    const c=a.c,p=c.position;
    if(!c.alive||clock<a.freeze)return;
    a.aim.copy(target);a.aim.y+=1.21;
    if(a.post?.car&&(a.post.car.destroyed||a.post.car.speed>1.5)){a.post=null;a.rethink=0}
    if(clock>=a.rethink&&(a.mode!=='peek'||!a.post))post(a,target,!!a.post&&a.mode==='hide');
    const q=a.post,range=Math.sqrt(d2(p,target));
    if(q){
      if(a.mode==='seek'&&d2(p,q)<.36)set(a,'hide',.74+rng()*.53);
      if(clock>a.until){
        if(a.mode==='seek'){a.rethink=clock+.83;a.post=null;set(a,'flank',1.9)}
        else if(a.pressure>.48)set(a,'hide',.85);
        else if(a.mode==='hide'){a.side*=-1;set(a,'peek',1.46+rng()*.43)}
        else set(a,'hide',.75+rng()*.69);
      }
      goal.set(q.x,p.y,q.z);
      if(a.mode==='peek'){goal.x+=q.tx*a.side*q.span;goal.z+=q.tz*a.side*q.span}
    }else{
      const h=heading(p,target),walk=clamp(range-10,-3,5);
      if(clock>a.until){a.side*=-1;set(a,'flank',1.32+rng())}
      goal.set(p.x+Math.sin(h)*walk+Math.cos(h)*a.side*2.71,p.y,p.z+Math.cos(h)*walk-Math.sin(h)*a.side*2.71);
    }
    const dist=Math.sqrt(d2(p,goal));
    const hiding=(a.mode==='hide'||a.pressure>.68)&&(!q||dist<.42);
    const low=hiding||!!q&&dist<1.33&&a.mode!=='flank';
    a.low=low;
    if(hiding&&q?.car&&allowFire&&range<34&&clock>a.shotAt&&a.pressure<.54){
      a.blindUntil=clock+.32;a.shotAt=clock+2.9+rng();
      metrics.blind++;
      // This is only a short, non-damaging animation cue.
      const point=c.position.clone();point.y+=1.28;
      const direction=a.aim.clone().sub(point).normalize();
      point.addScaledVector(direction,.51);
      game.gameplay.energy.trace('lance',point,a.aim,null);
      game.events.emit('weapon:fired',{id:'lance',shooter:c,position:point,direction});
    }
    const aiming=!hiding&&(a.mode==='peek'||a.mode==='flank'||a.mode==='hide'&&dist>=.78);
    if(low&&c.action!=='crouch')c.play('crouch');
    else if(!low&&c.action==='crouch')c.play('idle');
    if(dist>.19&&!hiding)c.setMove((goal.x-p.x)/dist,(goal.z-p.z)/dist,Math.min(dist*3.4,aiming?2.1:4.3));
    else c.setMove(0,0,0);
    c.setAim(aiming||clock<a.blindUntil,a.aim);
    if(hiding){c.heading=heading(p,target);c.setLook(a.aim)}
    if(aiming&&a.mode!=='hide'&&allowFire&&range<40&&clock>a.shotAt){
      origin.copy(p);origin.y+=1.38;
      ray.subVectors(a.aim,origin);
      const blocked=game.physics.raycast(origin,ray,ray.length()-.32,{ignore:c,surfaces:false});
      if(!blocked||blocked.entity===game.player.character||blocked.entity===game.player.vehicle){
        game.gameplay.weapons.npcFire(c,a.aim);a.shotAt=clock+1.69+rng()*1.27;
      }else a.shotAt=clock+.24;
    }
  }
  function animate(c,target,allowFire=true){const a=state(c);play(a,target,allowFire);return a}
  function pose(){
    for(const a of nearby){
      const c=a.c,r=c.rig?.map;
      if(!a.low||!r||!c.alive||clock<a.freeze||c.vehicle||c.action==='hit')continue;
      const raised=clock<a.blindUntil,peek=a.mode==='peek';
      const h=raised?.51:peek?.565:.375;
      r.hips.position.set(.04*a.side,h,-.076);
      r.spine.rotation.x=raised?.31:peek?.36:.69;
      r.chest.rotation.z=peek?-.19*a.side:.02*a.side;
      r.head.rotation.x=peek?-.32:-.14;
      for(const s of [-1,1]){
        // Change from low kneel to a short crouch without stretching the limbs.
        const height=h-.091,reach=s===a.side?.246:-.124;
        const bend=Math.acos(clamp((height*height+reach*reach-.36)/.36,-1,1));
        const t=-Math.atan2(reach,height)-bend*.5;
        r['thigh'+s].rotation.set(t,0,s*.161);
        r['calf'+s].rotation.set(bend,0,0);
        r['foot'+s].rotation.set(-bend-t,0,0);
        r['arm'+s].rotation.set(raised?-2.36:peek?-1.79:-1.08,-s*.21,s*.11,'YXZ');
        r['fore'+s].rotation.set(raised?-.43:peek?-.27:-1.14,0,0);
        r['hand'+s].rotation.set(raised?.93:peek?.14:.076,0,0);
      }
    }
  }
  return {animate,update,notify,flinch,metrics,nearby,state,pose};
}
