import * as T from 'three';
import {clamp,d2,point} from './common.js';
import {propFactory} from './props.js';

const slots=[
  ['fists','Hands',0,0,.47,0,18,1.88,0,1],
  ['pulse','Pulse pistol',16,96,.238,.88,26,112,.006,1],
  ['rail','Rail rifle',8,48,.55,1.17,49,192,.001,1],
  ['plasma','Plasma launcher',5,35,.75,1.24,65,91,.009,1],
  ['lance','Stun lance',22,88,.21,.94,12,64,.008,1]
];
const up=new T.Vector3(0,1,0);
export function createWeapons(game) {
  const p=game.player,fx=game.gameplay.vfx,rng=game.rng('gameplay/encounters'),model=propFactory(game);
  const list=slots.map(([id,name,capacity,ammo,interval,load,damage,reach,spread,count])=>
    ({id,name,capacity,ammo,clip:capacity,interval,load,damage,reach,spread,count}));
  let active=0,reloadTime=0,cooldown=0,kick=0,holstered=false,time=0,lastCrime=-9,lastHurt=-9;
  const inventory=new Map(list.map(w=>[w.id,w]));
  const models=new Map();
  if(p){p.weapons=list;p.weapon=list[0]}
  function select(id){
    if(!p)return false;
    const index=typeof id==='number'?id:list.findIndex(w=>w.id===id);
    if(index<0||index>=list.length)return false;
    active=index;p.weapon=list[index];reloadTime=0;kick=0;
    if(index&&!models.has(index))models.set(index,model(p.weapon.id));
    p.character.equip?.(p.vehicle?null:models.get(index)||null);
    game.events.emit('weapon:changed',p.weapon);return true;
  }
  function reload(){
    const w=list[active];
    if(!active||w.clip>=w.capacity||!w.ammo||reloadTime>0||!p)return false;
    reloadTime=w.load;p.character.play('reload');game.audio?.play?.('reload',{position:p.position});return true;
  }
  function damagePlayer(amount,source) {
    if(!p||!p.controlsEnabled||!p.character.alive||game.state!=='playing'||game.meridian.down)return;
    amount=Math.max(0,Math.round(amount));
    const absorbed=Math.min(p.armor||0,Math.ceil(amount*.72));
    p.armor=(p.armor||0)-absorbed;p.health=Math.max(0,p.health-amount+absorbed);
    lastHurt=time;
    game.events.emit('player:damaged',{amount,source});
    game.events.emit('camera:shake',{intensity:clamp(amount*.017,.035,.66),duration:.18});
    if(p.health<=0)game.meridian.downPlayer('injury');
  }
  function hurt(c,n,impulse,source){
    if(!c||c.alive===false||c.health<=0)return;
    if(c===p?.character){damagePlayer(n,source);return}
    c.health=Math.max(0,c.health-Math.max(1,Math.round(n)));
    if(c.health===0){
      c.setAim?.(false);c.ragdoll?.(impulse);c.alive=false;
      game.events.emit('ped:down',{character:c,source});
      if(source===p?.character&&c.role==='warden')game.meridian.report('warden');
      if(c.role==='gang'||c.role==='warden')game.gameplay.missions.drop?.(c.position,'ammo');
    }else{
      c.play?.('hit');game.gameplay.encounters.flinch(c);
      if(source===p?.character)game.gameplay.peds.retaliate(c);
    }
  }
  function impact(hit,w,dir,shooter) {
    const {entity:e,tag,point:q,normal}=hit;
    const impulse=dir.clone().multiplyScalar(w.id==='fists'?2.5:4.6);impulse.y+=1.24;
    const damage=shooter===p?.character?w.damage:w.damage*.24;
    if(e?.role||tag==='ped'){
      hurt(e,damage,impulse,shooter);
      if(shooter===p?.character&&w.id==='fists'&&e?.role!=='gang')game.meridian.report('assault');
      if(w.id!=='fists')fx.spawn('spark',q,{normal,scale:.22,count:6});
      return;
    }
    if(w.id==='fists')return;
    let kind='impact_concrete';
    if(e?.damage&&e.controls){
      kind=q.y>e.position.y+.89?'glass':'impact_metal';
      if(kind==='glass')e.shatterGlass?.(q);
      e.damage(damage*1.55,q,impulse.multiplyScalar(18));
      if(e===p?.vehicle&&shooter!==p?.character&&kind==='glass')damagePlayer(4,shooter);
    }else if(/glass|window/i.test(tag))kind='glass';
    else if(/metal|pole|rail|hydrant|lamp|sign/i.test(tag))kind='impact_metal';
    else if(/sand|grass|dirt|terrain/i.test(tag))kind='dust';
    else if(/water|ocean/i.test(tag))kind='water_splash';
    fx.spawn(kind,q,{normal,scale:.96});
    if(kind==='impact_metal'||kind==='glass')fx.spawn('dust',q,{normal,scale:.47,count:3});
    if(kind==='dust')fx.spawn('debris',q,{normal,scale:.55,count:2});

    if(kind!=='dust')game.audio?.play?.(kind==='water_splash'?'splash':kind,{position:q,volume:.52});
  }
  function fallbackMelee(shooter,dir,w){
    let best=w.reach*w.reach,target;
    for(const c of game.characters?.peds||[]){
      if(c===shooter||!c.alive||c.vehicle)continue;
      const q=c.position,dist=d2(shooter.position,q);
      if(dist>best||Math.abs(q.y-shooter.position.y)>1.2)continue;
      if((q.x-shooter.position.x)*dir.x+(q.z-shooter.position.z)*dir.z>Math.sqrt(dist)*.44){target=c;best=dist}
    }
    if(target)return {entity:target,tag:'ped',point:point(target.position).add(up),normal:up};
  }
  function shoot(shooter,w,to,assist=false){
    if(!shooter||!w||!shooter.alive)return;
    const melee=w.id==='fists',origin=point(shooter.position);origin.y+=melee?1.12:1.39;
    const direction=point(to).sub(origin).normalize();
    if(assist&&!melee){
      let best=.99976,chosen=null;
      for(const c of game.characters?.peds||[]){
        if(c===shooter||!c.alive||c.vehicle||d2(c.position,shooter.position)>w.reach*w.reach)continue;
        const v=point(c.position);v.y+=1.2;v.sub(origin).normalize();
        const score=v.dot(direction);
        if(score>best){chosen=v;best=score}
      }
      if(chosen)direction.lerp(chosen,.48).normalize();
    }
    const emitter=origin.clone().addScaledVector(direction,.61);
    if(shooter.held?.userData.tip&&shooter.held.parent){
      const joint=shooter.held.localToWorld(new T.Vector3().fromArray(shooter.held.userData.tip));
      if(joint.distanceToSquared(origin)<2.56&&joint.y>shooter.position.y+.91)emitter.copy(joint);
    }
    const isPlayer=shooter===p?.character;
    shooter.play?.(melee?'punch':'shoot');
    game.events.emit('weapon:fired',{id:w.id,position:emitter,direction,shooter});
    if(!melee){
      game.gameplay.peds.flee(emitter,43,isPlayer);game.gameplay.traffic.flee(emitter,36);
      if(isPlayer){
        if(time-lastCrime>5.5){game.meridian.report('discharge');lastCrime=time}
        game.events.emit('camera:shake',{intensity:w.count>1?.18:.071,duration:.095});
      }
    }
    for(let i=0;i<w.count;i++){
      const dir=direction.clone(),jitter=isPlayer?w.spread*(assist?.64:1.15)*(1+kick):.062;
      if(!melee){
        dir.x+=(rng()*2-1)*jitter;dir.z+=(rng()*2-1)*jitter;
        dir.y+=(rng()*2-1)*jitter+(isPlayer?kick*.016:0);dir.normalize();
      }
      let hit=game.physics?.raycast(origin,dir,w.reach,{ignore:shooter});
      if(!hit&&melee)hit=fallbackMelee(shooter,dir,w);
      if(!hit&&!melee&&dir.y<-.001&&origin.y/-dir.y<w.reach){
        const water=origin.clone().addScaledVector(dir,origin.y/-dir.y);
        if(game.city?.isWater?.(water.x,water.z))hit={point:water,normal:up,tag:'water'};
      }
      if(isPlayer&&!melee)game.gameplay.encounters.notify(origin,hit?.point||origin.clone().addScaledVector(dir,w.reach));
      if(melee){if(hit)impact(hit,w,dir,shooter);continue}
      const aircraft=game.gameplay.air?.hit(origin,dir,hit?.distance??w.reach);
      if(aircraft)hit=aircraft;
      const arrive=()=>{
        if(hit?.tag==='flyer'){
          hit.entity.health-=w.damage*1.88;
          if(hit.entity.health<=0)game.gameplay.air.falling(hit.entity);
        }else if(hit)impact(hit,w,dir,shooter);
      };
      if(w.id==='plasma'&&hit)hit.arrive=arrive;
      else arrive();
      game.gameplay.energy.trace(w.id,emitter,hit?.point||origin.clone().addScaledVector(dir,w.reach),hit);
    }
  }
  function fire(target){
    const w=list[active];
    if(!p||p.vehicle||!p.controlsEnabled||!p.character.alive||reloadTime>0||cooldown>0)return false;
    if(active&&!w.clip){reload();return false}
    if(active)w.clip--;
    cooldown=w.interval;
    if(!target){
      const c=game.camera,d=c.getWorldDirection(new T.Vector3());
      const h=game.physics?.raycast(c.position,d,w.reach+9,{ignore:p.character});
      target=active&&h?h.point:c.position.clone().addScaledVector(d,w.reach+9);
    }
    shoot(p.character,w,target,game.input.action('aim'));
    kick=clamp(kick+.22);return true;
  }
  function npcFire(c,target,id='lance'){
    if(c&&c.alive&&target)shoot(c,inventory.get(id),target);
  }
  function update(dt){
    if(!p)return;
    time+=dt;cooldown=Math.max(0,cooldown-dt);kick=Math.max(0,kick-dt*1.21);
    if(p.health>0&&p.health<35&&time-lastHurt>12)p.health=Math.min(35,p.health+dt*3);
    if(!!p.vehicle!==holstered){holstered=!!p.vehicle;select(active)}
    if(reloadTime>0){
      reloadTime-=dt;
      if(reloadTime<=0){
        const w=list[active],n=Math.min(w.ammo,w.capacity-w.clip);
        w.ammo-=n;w.clip+=n;reloadTime=0;
      }
    }
    if(game.state!=='playing'||game.debug?.fixed||game.debug?.freecam||!p.controlsEnabled||p.vehicle||p.character.transition)return;
    const input=game.input;
    if(input.pressed('KeyQ'))select((active+3)%4);
    if(input.pressed('KeyE'))select((active+1)%4);
    for(let i=0;i<4;i++)if(input.pressed('Digit'+(i+1)))select(i);
    if(input.pressed('KeyR'))reload();
    if(input.action('attack')||input.mouse?.leftPressed)fire();
  }
  game.events.on('vehicle:hitPed',({vehicle,ped,speed})=>{
    if(!speed||speed<2.5||ped?.vehicle||!ped?.alive)return;
    const impulse=point(vehicle.velocity).multiplyScalar(.51);impulse.y+=2;
    hurt(ped,clamp(speed*5.6,5,110),impulse,vehicle.driver);
    if(ped.alive)ped.play?.('fall');
    if(p&&vehicle===p.vehicle)game.meridian.report('hit');
    game.gameplay.peds.flee(vehicle.position,19);
  });
  game.events.on('vehicle:destroyed',({vehicle})=>{
    if(!vehicle)return;
    const center=vehicle.position;
    for(const c of game.characters?.peds||[]){
      const r=c.position.distanceTo(center);
      if(r>6.4)continue;
      hurt(c,115*(1-r/6.4),point(c.position).sub(center).normalize().multiplyScalar(6).add(up),vehicle);
    }
    if(vehicle===p?.vehicle)damagePlayer(150,vehicle);
  });
  return {list,select,reload,fire,npcFire,hurt,damagePlayer,model,update,get reloadTime(){return reloadTime}};
}
