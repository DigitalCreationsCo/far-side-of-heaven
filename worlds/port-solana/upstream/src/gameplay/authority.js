import * as T from 'three';
import {clamp,focus,Grid,land,project,sample,path,adjustMoney,seedOf,heading} from './common.js';
import {cordon} from './cordon.js';
import {drawSigil,drawType} from '../ui/meridian.js';

import {wardenBarks} from '../ui/content.js';

const up=new T.Vector3(0,1,0),ray=new T.Vector3(),tmp=new T.Vector3(),eye=new T.Vector3();
const tone=new T.Color(),white=new T.Color(1,1,1);
const calls=[
 'Transit restrictions have been lifted.',
 'Citizen, an observer has been assigned to you.',
 'Wardens are en route. Remain where you are.',
 'Intercept flight has entered the district.',
 'An Arbiter is assuming control.',
 'This district is sealed. Aerial transit is suspended.'
];
function barriers(game,api){
  const field=cordon(game,api),{walls,gates}=field;
  let height=0,registered=false;
  function place(p,air){
    const lane=game.city?.roads?.nearestLane(p.x,p.z)?.lane;
    const line=game.gameplay.traffic.network.lanes.get(lane?.id);
    const base=line?project(line,p).s:0;
    const centre=line?path(line.edge.points):null;
    const width=line?.edge.width||12.8,divided=width>15.1;
    const span=divided?width*.5-1.61:width;
    for(let i=0;i<2;i++){
      const sign=i?-1:1,w=walls[i];
      const v=line?sample(line,base+sign*15):{x:p.x,y:2,z:p.z+sign*15,h:0};
      if(line){
        const extra=base+sign*15-clamp(base+sign*15,0,line.length);
        const c=Math.cos(v.h),s=Math.sin(v.h);
        v.x+=s*extra;v.z+=c*extra;
        const centrePoint=sample(centre,project(centre,v).s);
        const cross=(v.x-centrePoint.x)*c-(v.z-centrePoint.z)*s;
        const shift=(divided?(Math.sign(cross)||1)*(width-span)*.5:0)-cross;
        v.x+=c*shift;v.z-=s*shift;w.scale.x=span/12.88;
      }
      w.position.set(v.x,land(game,v.x,v.z,v.y),v.z);
      w.rotation.y=v.h;
    }
    field.centre.copy(p);
    field.centre.y=land(game,p.x,p.z);
    for(let i=0;i<gates.length;i++){
      const gate=gates[i],source=air.gates[i];gate.visible=!!source;
      if(!source)continue;
      gate.position.copy(source.position);gate.quaternion.setFromUnitVectors(tmp.set(0,0,1),source.normal);
      gate.scale.set(source.width,source.height,1);
    }
  }
  function clearance(p,h){
    if(!height)return Infinity;
    let distance=Infinity;
    for(const w of walls){
      const c=Math.cos(w.rotation.y),s=Math.sin(w.rotation.y);
      const dx=w.position.x-p.x,dz=w.position.z-p.z,dot=Math.cos(w.rotation.y-h);
      if(Math.abs(dot)<.22||Math.abs(p.y-w.position.y)>2.7)continue;
      const travel=(dx*s+dz*c)/dot;
      if(travel<0||travel>48)continue;
      if(Math.abs(dx*c-dz*s-travel*Math.sin(h-w.rotation.y))>6.44*w.scale.x+.38)continue;
      distance=Math.min(distance,travel-.54);
    }
    return distance;
  }
  function update(dt,active){
    if(!active&&!height)return;
    height=field.update(dt,active);

    if(registered!==(height>.2)){
      registered=height>.2;
      for(const w of walls){
        if(!registered){game.physics?.removeDynamic?.(w);continue}
        // Reversible obstruction. No permanent city colliders remain when reopened.
        game.physics?.addDynamic?.(w,{type:'barrier',tag:'alloy',radius:6.8,getAABB(out){
          const c=Math.abs(Math.cos(w.rotation.y)),s=Math.abs(Math.sin(w.rotation.y));
          const p=w.position,x=c*6.44*w.scale.x+s*.36,z=s*6.44*w.scale.x+c*.36;
          out.min.set(p.x-x,p.y,p.z-z);out.max.set(p.x+x,p.y+Math.max(.15,w.userData.top||0),p.z+z);return out;
        }});
      }
    }
    for(const w of walls){
      w.visible=height>0;
      if(height<.33)continue;
      const c=Math.cos(w.rotation.y),s=Math.sin(w.rotation.y);
      function repel(e,r){
        const p=e?.position;if(!p||Math.abs(p.y-w.position.y)>2.1)return;
        const dx=p.x-w.position.x,dz=p.z-w.position.z,z=dx*s+dz*c;
        if(Math.abs(dx*c-dz*s)>6.44*w.scale.x+.15||Math.abs(z)>r)return;
        const shift=(Math.sign(z)||1)*r-z;p.x+=s*shift;p.z+=c*shift;
        if(e.velocity){
          const v=e.velocity.x*s+e.velocity.z*c;
          e.velocity.x-=s*v;e.velocity.z-=c*v;
        }
      }
      if(!game.player?.vehicle)repel(game.player?.character,.71);
      for(const v of game.vehicles?.list||[])if(!v.spec?.rail)repel(v,Math.max(1.22,(v.length||3.6)*.46+.24));
      for(const c of game.characters?.peds||[])if(c.alive&&!c.vehicle)repel(c,.71);
    }
  }
  return {walls,gates,shell:field.shell,district:field.district,place,update,clearance,get height(){return height}};
}
function proclamation(game){
  const c=document.createElement('canvas');c.width=1024;c.height=144;
  const ctx=c.getContext('2d'),map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map,color:new T.Color(3.91,4.6,4.56),transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide});
  const display=new T.Mesh(new T.PlaneGeometry(9,1.265),mat);display.visible=false;game.scene.add(display);
  return {display,show(q,h,message){
    ctx.clearRect(0,0,c.width,c.height);drawSigil(ctx,11,9,125,'#d6ffef');
    drawType(ctx,message,167,47,47,'#d6ffef');map.needsUpdate=true;
    display.visible=true;display.position.copy(q);display.rotation.y=h;
  }};
}
function interactions(game,api,observers,report){
  const tx=proclamation(game),facades=[],screens=new Grid(28);
  const hack={kind:'',label:'',progress:0,active:false,target:null};
  let held=null,wait=0,age=0,recheck=0,shown=0;
  for(const f of game.buildings?.footprints||[]){
    const lot=game.city?.lots[f.lotId];if(!lot?.front?.dir)continue;
    const [dx,dz]=lot.front.dir;
    const p=new T.Vector3(f.x+dx*(f.d*.5+.23),f.baseY+3.15,f.z+dz*(f.d*.5+.23));
    if(!Number.isFinite(p.x+p.y+p.z))continue;
    const screen={kind:'facade',position:p,heading:Math.atan2(dx,dz),lotId:f.lotId};
    facades.push(screen);screens.add(p,screen);
  }
  function choose(){
    const p=game.player;if(!p)return null;
    game.camera.getWorldDirection(ray);
    let best=Infinity,candidate;
    function consider(item,max){
      if(item.unlinked>age)return;
      const d=tmp.subVectors(item.position,p.position).length();if(d>max)return;
      if(item.spec&&item.flight?.agl>3)return;
      const score=(d/max)*.54+(1-ray.dot(tmp.normalize()))*.67;
      if(score<best){best=score;candidate=item}
    }
    for(const obj of observers)if(obj.near)consider(obj,26);
    for(const obj of screens.near(p.position,24))consider(obj,24);
    for(const v of game.vehicles?.list||[])if(v!==p.vehicle&&!v.destroyed&&
      (v.spec?.groundPod||v.type==='hover_pod'||v.parked&&v.type==='family_pod'))consider(v,13);
    return candidate;
  }
  function complete(o,kind){
    if(!o)return;
    const text='THE SKY IS OURS';
    o.unlinked=age+24;
    if(kind==='facade'){
      game.buildings?.setMessage?.(o.lotId,text);
      game.materials?.setMessage?.(o.lotId,text);
      game.events.emit('facade:rewrite',{lotId:o.lotId,text,duration:24});
      tx.show(o.position,o.heading,text);shown=age+24;
    }else if(kind==='pod'){
      const car=api.traffic.byVehicle.get(o);
      if(car)api.traffic.remove(car,true);
      o.flight?.manual?.();o.controls.throttle=0;o.controls.brake=1;
      o.openDoor?.('left',true);o.parked=true;
      if(car){
        const parked={vehicle:o,park:true};
        api.traffic.parked.push(parked);api.traffic.byVehicle.set(o,parked);
      }
    }
    game.events.emit('hack:complete',{kind,position:o.position.clone()});
    report('link',1,true);
    // The local override outlives the synchronized network display.
    if(kind==='facade')game.materials?.future?.announce?.({text,duration:8});
    game.ui?.toast?.(kind==='facade'?'Display rewritten':kind==='pod'?'Pod access granted':'Observer disconnected',2);
  }
  function update(dt,override){
    age+=dt;
    if(age>shown)tx.display.visible=false;
    const input=game.input;
    if(!game.player||age<wait)return;
    const pressed=override??(!game.debug?.fixed&&input?.isDown?.('KeyX'));
    if(age>=recheck&&!held){
      recheck=age+.2;
      hack.target=choose();
      hack.kind=hack.target?.spec?'pod':hack.target?.kind||'';
      hack.label=({pod:'Hover pod',facade:'Smart façade',observer:'Observer drone'})[hack.kind]||'';
    }
    if(!pressed||!hack.target||hack.target.destroyed||hack.target.spec&&!game.vehicles.list.includes(hack.target)||
        game.player.position.distanceToSquared(hack.target.position)>27**2){
      held=null;hack.active=false;hack.progress=0;return;
    }
    held=hack.target;hack.active=true;hack.progress=clamp(hack.progress+dt/1.66);
    if(hack.progress>=1){
      complete(held,hack.kind);wait=age+.76;
      held=null;hack.active=false;hack.progress=0;hack.target=null;hack.kind='';hack.label='';
    }
  }
  return {hack,facades,update,get age(){return age},display:tx.display};
}

export function createAuthority(game,api){
  const p=game.player,rng=game.rng('gameplay/meridian');
  const repeated=new Uint16Array(6);
  const observers=[],units=[],cones=[],reported=new Map(),lastSeen=new T.Vector3(),attention=new T.Vector3(108,0,583);
  const wardens=[],arbiters=[],walls=barriers(game,api),beacon=api.aviation.batch('observer',44);
  const pose=new T.Object3D(),watch=[];
  const perches=[...game.city?.perches||[]];
  const served=new Set(perches.map(p=>p.nodeId));
  for(const n of game.city?.roads?.nodes||[])if(n.kind==='intersection'&&!served.has(n.id))perches.push(n);
  for(const n of perches){
    if(n.kind&&n.kind!=='intersection'&&n.kind!=='junction')continue;
    observers.push({kind:'observer',position:new T.Vector3(n.x,Math.max(7.34,(n.y||1.8)+4.4),n.z),
      base:new T.Vector3(n.x,Math.max(7.34,(n.y||1.8)+4.4),n.z),phase:rng()*6.28,near:false,unlinked:0});
  }
  if(!observers.length)observers.push({kind:'observer',base:new T.Vector3(1097,8,0),position:new T.Vector3(1097,8,0),phase:0,unlinked:0});
  const escort={kind:'observer',base:new T.Vector3(),position:new T.Vector3(),phase:0,unlinked:0,escort:true};
  observers.push(escort);
  const iris=new T.Mesh(new T.ConeGeometry(1,1,32,1,true).translate(0,-.5,0),
    new T.MeshBasicMaterial({color:new T.Color(1.7,.47,.12),transparent:true,opacity:.031,blending:T.AdditiveBlending,
      depthWrite:false,side:T.DoubleSide}));
  iris.visible=false;game.scene.add(iris);
  const links=interactions(game,api,observers,report);
  let clock=0,level=0,scan=0,contact=0,down=null,downAt=0,observed=false,read=0,dispatch=0,searching=false;
  let nextDrop=0,searchRadius=0,checkpoint=0,breachUntil=0;
  function announce(text){
    if(!text)return;
    game.events.emit('meridian:announce',{text,level,position:attention.clone()});
    if(!game.ui?.proclaim)game.ui?.subtitle?.('MERIDIAN   /   '+text,3.5);
  }
  function placeAvatar(){
    // The avatar module proposes a point in front of the subject. Power the
    // projector from the adjoining walkway when that point is in traffic.
    const avatar=game.characters?.avatar,at=avatar?.object?.position;
    if(!p||p.vehicle||!at||!avatar.object.visible||at.distanceToSquared(p.position)>11**2)return;
    const nearest=game.city?.roads?.nearestLane(at.x,at.z);
    const e=api.traffic.network.lanes.get(nearest?.lane?.id)?.edge;
    if(!e?.sidewalk||e.elevated)return;
    const centre=path(e.points),r=project(centre,at);
    if(r.error>(e.width*.5+.31)**2)return;
    const q=sample(centre,r.s),x=Math.cos(q.h),z=-Math.sin(q.h);
    const side=Math.sign((p.position.x-q.x)*x+(p.position.z-q.z)*z)||1;
    const width=side>0?e.sidewalk.left:e.sidewalk.right;
    if(!(width>2.3))return;
    const offset=side*(e.width+width)*.5;
    eye.set(q.x+x*offset,q.y+.15,q.z+z*offset);
    if(eye.distanceToSquared(p.position)>17**2)return;
    const safe=game.physics?.collideCircle?.(eye.x,eye.z,eye.y+.15,eye.y+2,.98);
    if(safe){eye.x=safe.x;eye.z=safe.z}
    avatar.show(eye,7);
  }
  function setLevel(value){
    const next=clamp(Math.round(value),0,5),previous=level;if(next===level)return;
    level=next;
    if(p){
      p.wanted=next;p.compliance=100-next*20;
      // Losing contact must not give away the subject's new position.
      if(next>previous||!next){attention.copy(api.air.target||p.position);lastSeen.copy(attention)}
    }
    if(next>previous){
      contact=clock;searching=false;nextDrop=clock+7.8;
      if(!previous){
        escort.position.copy(attention).add(tmp.set(3.8,6.9,-5.4));
        escort.unlinked=0;
      }
    }
    if(next===5||previous===5){
      api.air.closeAt(attention,next===5);
      if(next===5){walls.place(attention,api.air);game.characters?.avatar?.proclaim?.(22)}
    }
    if(!level){breachUntil=0;observed=false;searching=false;cones.length=0;searchRadius=0;escort.near=false}
    game.events.emit('compliance:changed',{level,previous,compliance:100-level*20,observed});
    if(next>previous)placeAvatar();
    game.events.emit('wanted:changed',{level});
    const lines=wardenBarks[level],count=repeated[level]++;
    announce(count&&lines?.length?lines[(count-1)%lines.length]:calls[level]);
  }
  function report(reason='witness',amount=reason==='warden'?2:1,force=false){
    if(!p||down||game.state!=='playing'||!force&&clock-(reported.get(reason)??-20)<1.5)return;
    reported.set(reason,clock);contact=clock;nextDrop=clock+7.8;lastSeen.copy(p.position);
    if(reason==='airspace'){
      breachUntil=Math.min(clock+38,Math.max(breachUntil,clock+7.8)+8);
      announce('Passage recorded. The district will remain sealed.');
    }
    setLevel(level+amount);
  }
  function visible(position){
    if(!p)return false;
    eye.copy(api.air.target||p.position);eye.y+=1.12;ray.subVectors(eye,position);
    const length=ray.length();
    if(length>86)return false;
    if(length<.26)return true;
    return !game.physics?.raycast(position,ray.divideScalar(length),length-.21,{static:true,surfaces:true,dynamic:false});
  }
  function monitor(dt){
    const f=focus(game);
    if(clock>=read){
      read=clock+.29;
      for(const o of watch)o.near=false;
      watch.length=0;
      for(const o of observers){
        if(o.escort||o.base.distanceToSquared(f)>208**2&&(!level||o.base.distanceToSquared(p.position)>84**2))continue;
        o.near=true;watch.push(o);
      }
      if(level){watch.unshift(escort);escort.near=true}
    }
    let sight=false;
    const scanNow=clock>=scan;
    if(scanNow)cones.length=0;
    iris.visible=false;
    for(const o of watch){
      const pos=o.position,t=clock+o.phase,bad=links.age<o.unlinked;
      if(o.escort){
        if(!level)continue;
        if(!bad){
          const dest=tmp.copy(lastSeen).add(eye.set(2.6+Math.sin(t*.72)*1.33,4.12+Math.sin(t*1.47)*.33,-3.2));
          const len=ray.subVectors(dest,pos).length();
          if(len>.02){
            ray.divideScalar(len);
            if(!game.physics?.raycast(pos,ray,Math.min(len,1.1),{static:true,surfaces:false,dynamic:false}))
              pos.addScaledVector(ray,Math.min(len*dt*1.7,dt*16));
          }
        }
      }else pos.copy(o.base).add(tmp.set(1.24*Math.cos(t*.44),.37*Math.sin(t),1.24*Math.sin(t*.44)));
      if(scanNow)o.locked=!!(level&&!bad&&visible(pos));
      if(o.locked&&level&&!bad){
        sight=true;
        if(scanNow)cones.push({x:pos.x,z:pos.z,heading:heading(pos,p.position),angle:.63,range:46});
      }
      pose.position.copy(pos);pose.scale.setScalar(o.escort?1.49:1);
      if(o.locked&&level&&!bad)pose.lookAt(eye.copy(api.air.target||p.position).add(up));
      else pose.rotation.set(.081*Math.sin(t),t*.56,bad?.81:Math.cos(t*.92)*.096);
      pose.updateMatrix();tone.setRGB(bad?.14:1,bad?.34:1,bad?.35:1);
      beacon.add(pose.matrix,tone,bad?tone:o.locked?tmpColor: white);
      if(o.escort&&o.locked&&!bad&&level&&!api.air.target){
        iris.position.copy(pos);
        const len=ray.subVectors(api.air.target||p.position,pos).length();
        iris.scale.set(.81,len,.81);iris.visible=true;
        iris.quaternion.setFromUnitVectors(tmp.set(0,-1,0),ray.normalize());
      }
    }
    beacon.finish();
    if(!scanNow)return;
    scan=clock+.145;observed=sight;
    if(observed){contact=clock;lastSeen.copy(api.air.target||p.position);nextDrop=clock+7.8}
    searching=!!level&&clock-contact>1.3;
    searchRadius=searching?clamp((clock-contact)*9,28,108):0;
    if(level&&clock>Math.max(nextDrop,breachUntil)&&!observed){
      nextDrop=clock+3.4;setLevel(level-1);
    }
  }
  const tmpColor=new T.Color(2.86,.37,.105);
  function addWarden(location){
    if(!game.characters?.create)return;
    const c=api.stream.take({role:'warden',variant:'warden',seed:seedOf(rng)},true);
    c.object.visible=true;c.position.copy(location);c.heading=heading(location,lastSeen);
    c.play('idle');c.setMove(0,0,0);c.equip(api.weapons.model('lance'));
    const unit={officer:c,mode:'warden',position:c.position,seen:true,foot:true,next:clock,at:clock};
    units.push(unit);wardens.push(unit);return unit;
  }
  function retire(unit){
    const c=unit.officer;
    if(c){
      wardens.splice(wardens.indexOf(unit),1);
      c.setMove(0,0,0);c.setAim(false);
      c.equip(null);api.stream.release(c);
    }else if(unit.mode==='arbiter'){
      unit.object.removeFromParent();arbiters.splice(arbiters.indexOf(unit),1);
    }else if(unit.flyer)api.air.dismiss(unit.flyer);
    units.splice(units.indexOf(unit),1);
  }
  const heavy=api.aviation.object('arbiter'),previousPilot=new T.Vector3(),separation=new T.Vector3();
  function followArbiter(u,dest,dt){
    const v=p.vehicle,protect=v&&!api.air.target;
    if(protect){
      dest.y+=level===5?17:11;
      separation.subVectors(u.position,previousPilot);
    }
    u.position.lerp(dest,Math.min(1,dt*1.84));
    if(!protect){previousPilot.copy(p.position);return}
    // Reject any step crossing the plane tangent to the previous clearance
    // sphere in the pilot's moving frame. This protects the whole segment
    // even when the pod climbs faster than the pursuit spring can follow.
    if(separation.lengthSq()<.001)separation.set(0,1,0);
    else separation.normalize();
    const gap=ray.subVectors(u.position,v.position).dot(separation);
    if(gap<13)u.position.addScaledVector(separation,13-gap);
    previousPilot.copy(v.position);
  }
  function deploy(){
    const target=api.air.target||lastSeen;
    if(level>=2&&wardens.length<Math.min(level-1,3)&&target.y<24&&game.characters){
      const q=eye.copy(target),s=wardens.length;
      const lane=game.city?.roads?.nearestLane(q.x,q.z)?.lane;
      const line=api.traffic.network.lanes.get(lane?.id);
      const h=line?project(line,q).h:0,d=s===1?-6.3:6.8+s*1.84,offset=s===1?1.52:s===2?-2.9:1.26;
      q.x+=Math.sin(h)*d+Math.cos(h)*offset;q.z+=Math.cos(h)*d-Math.sin(h)*offset;
      q.y=land(game,q.x,q.z,p.position.y);
      const safe=game.physics?.collideCircle?.(q.x,q.z,q.y+.1,q.y+1.7,.46);
      if(safe){q.x=safe.x;q.z=safe.z}
      addWarden(q);return;
    }
    if(level>=3&&api.air.forces.length<Math.min(3,level-2)){
      if(api.stream?.available?.('interceptor')===false)return;
      const a=api.air.intercept(target,api.air.forces.length);
      units.push({mode:'interceptor',position:a.position,vehicle:a.vehicle,flyer:a,air:true,at:clock});return;
    }
    if(level>=4&&!arbiters.length){
      const object=heavy;
      object.position.copy(target).add(tmp.set(7.1,12,10));
      previousPilot.copy(p.vehicle?.position||p.position);
      if(p.vehicle&&!api.air.target&&object.position.distanceToSquared(previousPilot)<13**2)object.position.y=previousPilot.y+18;
      game.scene.add(object);
      const u={object,position:object.position,mode:'arbiter',air:true,at:clock};units.push(u);arbiters.push(u);
    }
  }
  function downPlayer(reason='injury'){
    if(!p||down)return;
    down=reason;downAt=clock;checkpoint=0;
    if(p.vehicle)p.exitVehicle?.(true);p.controlsEnabled=false;
    if(reason==='custody')p.character.play('hands_up');else p.character.ragdoll?.(new T.Vector3(0,1,-.6));
    game.events.emit('player:died',{reason});
    game.ui?.bigMessage?.(reason==='custody'?'Link suspended':'Signal lost','Meridian recovery');
    api.missions?.fail?.(reason);setLevel(0);
  }
  function recover(){
    const station=down==='custody';
    const addr=game.city?.spawns?.player||p.position;
    const fee=Math.min(p.money||0,station?155:95);adjustMoney(game,-fee);
    p.respawn?.({x:addr.x,y:land(game,addr.x,addr.z),z:addr.z,heading:0});
    p.armor=0;p.health=100;p.controlsEnabled=true;down=null;reported.clear();
    game.ui?.toast?.('Reconnection fee  −'+fee,3);game.events.emit('player:respawned',{station});
  }
  function update(dt){
    clock+=dt;if(!p||game.state!=='playing')return;
    if(down&&clock-downAt>4)recover();
    if(!down&&(p.health<=0||!p.character.alive))downPlayer();
    if(p.wanted!==level&&Number.isFinite(p.wanted))setLevel(p.wanted);
    links.update(dt);monitor(dt);walls.update(dt,level===5);
    attention.copy(level?lastSeen:p.position);
    if(observed||api.air.target)attention.copy(api.air.target||p.position);
    game.render.attention=level?attention:null;
    game.uniforms.uMeridianAttention?.value.copy(attention);
    if(level>=2&&clock>=dispatch&&!searching){dispatch=clock+.19;deploy()}
    let custody=false;
    for(let i=units.length-1;i>=0;i--){
      const u=units[i],c=u.officer,age=clock-u.at;
      if(level<(c?2:u.mode==='arbiter'?4:3)||c&&!c.alive&&age>14||u.flyer?.disabled||u.position.distanceToSquared(attention)>520**2){retire(u);continue}
      if(c&&c.alive&&clock>=u.next){
        u.next=clock+.066;
        api.encounters.animate(c,attention,!searching&&!meridian.review);
      }
      if(c?.alive&&!p.vehicle&&c.position.distanceToSquared(p.position)<2.1)custody=true;
      if(u.mode==='arbiter'){
        tmp.copy(attention).add(ray.set(api.air.target?Math.sin(age*.49)*5:-4.88+Math.sin(age*.49)*1.55,6.56+.63*Math.sin(age*1.9),api.air.target?6.7+Math.cos(age*.44)*2.2:1.92+Math.cos(age*.44)*1.2));
        followArbiter(u,tmp,dt);u.object.rotation.y=heading(u.position,attention);
        u.object.rotation.z=.039*Math.sin(age*1.62);
      }
    }
    checkpoint=custody?checkpoint+dt:0;if(checkpoint>1.24&&!meridian.review)downPlayer('custody');
  }
  const meridian={attention,units,observers,wardens,arbiters,cones,lastSeen,walls,links,hack:links.hack,
    announce,report,setLevel,setWanted:setLevel,visible,downPlayer,update,addWarden,review:false,
    get compliance(){return 100-20*level},get level(){return level},
    get breachTime(){return Math.max(0,breachUntil-clock)},get observed(){return observed},get down(){return down},get searching(){return searching},get searchRadius(){return searchRadius}};
  if(p){p.wanted=0;p.compliance=100;attention.copy(p.position)}
  game.meridian=meridian;
  game.events.on('player:enteredVehicle',({vehicle,driver})=>{if(driver&&driver!==p?.character)report('theft')});
  return meridian;
}
