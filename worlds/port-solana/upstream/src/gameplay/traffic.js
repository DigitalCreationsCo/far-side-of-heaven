import {Grid,angle,clamp,d2,focus,path,project,sample,seedOf,sq} from './common.js';

const vehicleLength=v=>v.length||4.6;
const projection={}, target={}, sample2={};

function network(city) {
  const roads=city?.roads, lanes=new Map(), spawns=new Grid(70), parking=new Grid(70);
  if(!roads)return {lanes,spawns,parking};
  const edges=new Map(roads.edges.map(e=>[e.id,e])), nodes=new Map(roads.nodes.map(n=>[n.id,n]));
  const widths=new Map(),parallel=new Map();
  for(const e of edges.values())for(const i of [e.from,e.to])widths.set(i,Math.max(widths.get(i)||0,e.width*.5));
  for(const lane of roads.lanes){
    const edge=edges.get(lane.edge);
    if(!edge||lane.points.length<2)continue;
    const line=path(lane.points);
    if(line.length<1)continue;
    const start=nodes.get(lane.dir===1?edge.from:edge.to),end=nodes.get(lane.dir===1?edge.to:edge.from);
    function margin(node,p,h) {
      if(node?.kind==='end')return Math.min(6.5,line.length*.21);
      if(lane.from!=null||!node||node.kind!=='intersection')return 0;
      const offset=Math.abs((p.x-node.x)*Math.sin(h)+(p.z-node.z)*Math.cos(h));
      return clamp((widths.get(node.id)||5)+1.1-offset,0,line.length*.27);
    }
    const lo=margin(start,line.first,line.segments[0].h),hi=line.length-margin(end,line.last,line.segments.at(-1).h);
    const l={...line,lo,hi,lane,edge,start,end,next:[],sides:[],limit:lane.speedLimit||edge.speedLimit||12};
    const key=edge.id+':'+lane.dir;
    if(!parallel.has(key))parallel.set(key,[]);
    parallel.get(key).push(l);lanes.set(lane.id,l);
    for(let s=lo+6;s<hi-5;s+=13) {
      const p=sample(l,s);
      spawns.add(p,{...p,s,line:l});
    }
  }
  for(const l of lanes.values()){
    l.sides=parallel.get(l.edge.id+':'+l.lane.dir).filter(other=>Math.abs(other.lane.index-l.lane.index)===1);
    for(const id of l.lane.next||[]){
      const n=lanes.get(id);
      if(n)l.next.push(n);
    }
  }
  for(const spot of city.parkingSpots||[]){
    // Leave repeatable gaps along the kerb rather than filling every adjacent bay.
    const k=Math.sin(spot.x*173.81+spot.z*41.19)*32541.65;
    if(k-Math.floor(k)<.7)parking.add(spot,spot);
  }
  return {lanes,spawns,parking};
}

function connect(l,n) {
  const a=sample(l,l.hi), b=sample(n,n.lo), pts=[], span=Math.sqrt(d2(a,b));
  if(span<.25)return null;
  const turn=angle(b.h-a.h),k=Math.abs(turn)>2.7?6.9:span*(Math.abs(turn)>.8?.53:.34);
  const ax=a.x+Math.sin(a.h)*k,az=a.z+Math.cos(a.h)*k;
  const bx=b.x-Math.sin(b.h)*k,bz=b.z-Math.cos(b.h)*k;
  for(let i=0;i<=8;i++){
    const t=i/8,w=1-t;
    pts.push([w*w*w*a.x+3*w*w*t*ax+3*w*t*t*bx+t*t*t*b.x,a.y+(b.y-a.y)*t,
      w*w*w*a.z+3*w*w*t*az+3*w*t*t*bz+t*t*t*b.z]);
  }
  return path(pts);
}

function chooseNext(a,rng) {
  const l=a.line;
  let n=null,best=0;
  for(const option of l.next) {
    const delta=Math.abs(angle(option.segments[0].h-l.segments.at(-1).h));
    const weight=delta>2.7?.001:delta>.55?.45:1;
    const rank=Math.pow(rng(),1/weight);
    if(rank>best||!n){best=rank;n=option}
  }
  a.next=n;a.join=n?connect(l,n):null;
  a.turn=n?angle(n.segments[0].h-l.segments.at(-1).h):0;
  a.crossing=false;a.committed=false;a.gap=0;
}
function follow(a,look) {
  let l=a.line,s=a.s+look;
  if(!a.crossing&&s<=l.hi)return sample(l,s,target);
  if(!a.next)return sample(l,l.hi,target);
  if(!a.crossing)s-=l.hi;
  if(a.join&&s<=a.join.length)return sample(a.join,s,target);
  return sample(a.next,a.next.lo+s-(a.join?.length||0),target);
}
export function steerTo(v,p) {
  const x=p.x-v.position.x,z=p.z-v.position.z;
  const lateral=x*Math.cos(v.heading)-z*Math.sin(v.heading);
  const wheelbase=vehicleLength(v)*.61;
  return clamp(Math.atan2(2*wheelbase*lateral,x*x+z*z)/.53,-1,1);
}
function population(game,p) {
  const h=game.time?.hours??17,busy=h>=7&&h<10||h>=16&&h<19;
  let n=p.x<-730?24:p.x>850?48:p.z<-850?32:p.x<0?40:51;
  n*=h<5?.45:h>=21&&p.x<850?.62:busy?1.2:1;
  if(p.x>1030&&p.x<1150&&h>=16&&h<=21)n=72;
  return Math.min(72,Math.round(n*(game.render?.quality==='low'?.58:1)));
}
export function createTraffic(game){
  const rng=game.rng('gameplay/cars'),net=network(game.city),cars=[],parked=[],byVehicle=new Map();
  const grid=new Grid(18),claims=new Map(),sirens=[];
  const exit={};
  function blockedExit(a){
    const next=a.next;
    if(!next)return true;
    const q=sample(next,next.lo,exit),fx=Math.sin(q.h),fz=Math.cos(q.h);
    const need=vehicleLength(a.vehicle)+3.25;
    for(const v of grid.near(q,need+7)){
      if(v===a.vehicle||Math.abs(v.position.y-q.y)>2.5)continue;
      const x=v.position.x-q.x,z=v.position.z-q.z,along=x*fx+z*fz;
      if(along<-.6||along>need+vehicleLength(v)*.5||Math.abs(x*fz-z*fx)>1.97)continue;
      if(v.speed<2.9||v.controls.brake>.3||v.parked)return true;
    }
    return false;
  }
  function approachSiren(v){
    const h=v.heading,fx=Math.sin(h),fz=Math.cos(h);
    for(const s of sirens){
      if(v===s||Math.abs(s.position.y-v.position.y)>3)continue;
      const x=s.position.x-v.position.x,z=s.position.z-v.position.z;
      const along=x*fx+z*fz;
      if(along<4&&along>-46&&Math.abs(x*fz-z*fx)<5.6&&Math.cos(s.heading-h)>.65)return true;
    }
    return false;
  }
  function laneOffset(v,side,range){
    const fx=Math.sin(v.heading),fz=Math.cos(v.heading);
    for(const b of grid.near(v.position,range+7)){
      if(b===v||Math.abs(b.position.y-v.position.y)>2.5)continue;
      const x=b.position.x-v.position.x,z=b.position.z-v.position.z;
      const along=x*fx+z*fz;
      if(!side){
        if(along<0&&along> -range-vehicleLength(b)*.5&&Math.abs(x*fz-z*fx)<2.35)return false;
        continue;
      }
      if(along< -5||along>range)continue;
      const offset=x*fz-z*fx;
      if(Math.sign(offset)===Math.sign(side)&&Math.abs(offset)>.83&&Math.abs(offset-side)<2.38)return false;
    }
    return true;
  }
  let clock=0,nextSpawn=0,warm=true,serial=0,warmStart=0,streamingUntil=0,spawnTurn=0;
  const previous={x:0,z:0};
  function rebuild() {
    grid.clear();sirens.length=0;
    for(const v of game.vehicles?.list||[]){
      if(v.spec?.rail||v.flight?.agl>4)continue;
      grid.add(v.position,v);if(v.lights?.siren)sirens.push(v);
    }
  }
  function clearNear(p,space=7) {
    if(game.player&&d2(p,game.player.position)<25)return false;
    for(const v of grid.near(p,space+5)){
      if(Math.abs(v.position.y-p.y)<2.8&&d2(v.position,p)<sq(space+(vehicleLength(v)-4.6)*.5))return false;
    }
    return true;
  }
  function addCar(p,park=false,type) {
    if(!game.vehicles?.spawn)return null;
    const kind=type||(park&&rng()<.44?(rng()<.52?'skimmer':'family_pod'):'hover_pod');
    if(game.gameplay?.stream?.available?.(kind)===false||!clearNear(p,park?5.35:9))return null;
    const opts={position:[p.x,p.y,p.z],heading:p.h??p.heading,seed:seedOf(rng),parked:park};
    const v=game.gameplay?.stream?game.gameplay.stream.car(kind,opts):game.vehicles.spawn(kind,opts);
    if(!v)return null;
    const a={vehicle:v,line:p.line,s:p.s,seq:++serial,think:clock,since:clock,panic:0,reverse:0,avoid:0,
      desired:.78+rng()*.3,delay:0,lastHorn:-10,stop:0,temper:rng(),driver:null,park};
    if(!park){
      chooseNext(a,rng);
      v.engineRunning=true;
    }
    (park?parked:cars).push(a);byVehicle.set(v,a);grid.add(v.position,v);
    return a;
  }
  function spawnBatch(anchor,slots,num,park,min,max) {
    if(num<=0)return;
    const options=slots.near(anchor,max);
    for(let i=0;i<Math.min(options.length,num*6+16)&&num>0;i++){
      const j=i+Math.floor(rng()*(options.length-i)),s=options[j];
      options[j]=options[i];options[i]=s;
      const dist=d2(s,anchor);
      if(!park&&anchor.x>1030&&anchor.x<1150&&game.time.hours>=16&&game.time.hours<21&&s.line.edge.kind!=='beach_drive'&&rng()<.69)continue;
      if(dist>max*max||dist<min*min||s.line?.reserved||(!park&&s.line.edge.kind==='alley'&&rng()<.7))continue;
      if(!warm&&dist<85*85&&isVisible(s))continue;
      if(game.gameplay?.life?.reserved.has(s))continue;
      if(addCar(s,park))num--;
    }
  }
  function isVisible(s){
    const c=game.camera, e=c.matrixWorld?.elements;
    return !e||(s.x-c.position.x)*e[8]+(s.z-c.position.z)*e[10]<0;
  }
  function dropDriver(a) {
    const c=a.driver;
    if(!c)return;
    if(a.vehicle.driver===c)a.vehicle.driver=null;
    c.vehicle=null;
    if(game.gameplay?.stream)game.gameplay.stream.release(c);else c.remove?.();
    a.driver=null;
  }
  function remove(a,stolen=false) {
    if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
    if(a.driver&&a.vehicle.driver===a.driver)dropDriver(a);
    if(!stolen){
      if(game.gameplay?.stream)game.gameplay.stream.retire(a.vehicle);
      else game.vehicles.remove(a.vehicle);
    }
    const list=a.park?parked:cars,idx=list.indexOf(a);
    if(idx>=0)list.splice(idx,1);
    byVehicle.delete(a.vehicle);
  }
  function carjacked({vehicle,driver}) {
    const a=byVehicle.get(vehicle);
    if(a){
      if(a.driver===driver)a.driver=null;
      remove(a,true);
    }
    if(driver&&driver!==game.player?.character){
      driver.vehicle=null;
      const door=vehicle.doorPosition?.('left');
      if(door)driver.position.copy(door);
      game.gameplay.peds.adopt?.(driver,true);
    }
  }
  game.events.on('vehicle:carjacked',carjacked);
  function recover({vehicle,other,impulse}) {
    const a=byVehicle.get(vehicle);
    if(!a||a.park||impulse<1.5)return;
    if(vehicle.speed<3&&clock>a.avoid){a.reverse=clock+.9;a.avoid=clock+3.7}
    if(other===game.player?.vehicle){a.panic=clock+5;vehicle.controls.horn=true;a.lastHorn=clock}
  }
  game.events.on('vehicle:collision',recover);
  function flee(p,radius) {
    for(const a of cars){
      const v=a.vehicle,pos=v.position,r=d2(pos,p);
      if(Math.abs((p.y??pos.y)-pos.y)>15||r>radius*radius||a.panic>clock||a.abandoned||v.destroyed)continue;
      a.panic=clock+4+rng()*3;
      const ahead=(p.x-pos.x)*Math.sin(v.heading)+(p.z-pos.z)*Math.cos(v.heading);
      const close=r<23**2;
      a.reaction=close&&a.driver&&a.temper<.33?'leave':
        close&&ahead>0&&a.temper<.57?'back':a.temper<.79?'brake':'veer';
      a.reactUntil=clock+(a.reaction==='leave'?4:a.reaction==='back'?2.4:1.28);
      a.away=Math.sign((pos.x-p.x)*Math.cos(v.heading)-(pos.z-p.z)*Math.sin(v.heading))||1;
    }
  }
  function changeLane(a) {
    const v=a.vehicle,l=a.line;
    if(!l.sides.length||a.crossing||a.committed||l.hi-a.s<35||a.s-l.lo<18)return false;
    const n=l.sides[Math.floor(rng()*l.sides.length)];
    project(n,v.position,projection);
    sample(n,projection.s,sample2);
    for(const b of grid.near(sample2,14)){
      if(b===v)continue;
      const x=b.position.x-sample2.x,z=b.position.z-sample2.z;
      if(Math.abs(x*Math.cos(sample2.h)-z*Math.sin(sample2.h))<2&&x*x+z*z<180)return false;
    }
    a.line=n;a.s=projection.s;a.switchUntil=clock+2;
    a.switchSide=angle(headingTo(v.position,sample2)-v.heading);
    chooseNext(a,rng);return true;
  }
  function headingTo(p,t){return Math.atan2(t.x-p.x,t.z-p.z)}
  function drive(a,dt,anchor) {
    const v=a.vehicle,p=v.position,c=v.controls,speed=v.speed||0;
    const distance=d2(p,anchor)+sq((p.y??0)-(anchor.y??0));
    const far=distance>125*125;
    if(a.think>clock)return;
    const step=far?.15:.05;
    a.think=clock+step;
    if(v.health<=0||a.abandoned){c.brake=1;c.throttle=0;return}
    if(!a.crossing&&!a.committed&&clock<a.reactUntil&&a.reaction!=='veer'){
      const backing=a.reaction==='back'&&speed<2.4&&laneOffset(v,0,5);
      c.throttle=backing?.34:0;c.reverse=backing;c.brake=backing?0:1;c.steer=0;
      v.lights.indicatorL=v.lights.indicatorR=true;
      if(a.reaction==='leave'&&a.driver&&speed<.64){
        const driver=a.driver,door=v.doorPosition('left');
        v.exit(driver);a.driver=null;a.abandoned=true;v.openDoor('left',true);
        driver.position.copy(door);driver.velocity.set(0,0,0);driver.play('exitCar');
        game.gameplay.peds.adopt(driver,true);
        const agent=game.gameplay.peds.byChar.get(driver);
        if(agent){agent.threatX=p.x;agent.threatZ=p.z;agent.think=clock+.12}
      }
      return;
    }
    if(distance<42*42&&!a.driver&&!v.driver&&game.characters?.create&&
      (game.characters.peds?.length||0)<90) {
      const driver=(game.gameplay.stream?.take||game.characters.create)({seed:seedOf(rng),role:'ped'});
      if(driver){driver.vehicle=v;driver.seat=0;driver.position.copy(p);v.driver=a.driver=driver;}
    }else if(a.driver&&distance>64*64)dropDriver(a);
    let l=a.line;
    project(a.crossing?a.join:l,p,projection);
    a.s=projection.s;
    if(!a.crossing&&a.s>=l.hi-.35&&a.next){
      a.crossing=true;a.s=0;
    }
    if(a.crossing&&(!a.join||a.s>=a.join.length-.42)){
      if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
      a.claim=null;l=a.line=a.next;
      a.s=l.lo;
      chooseNext(a,rng);
    }
    const panic=a.panic>clock,remaining=a.crossing?0:l.hi-a.s,half=vehicleLength(v)*.5;
    const look=clamp(3.6+speed*.42+(a.switchUntil>clock?4:0),4,14);
    const goal=follow(a,look);
    const yielding=!a.crossing&&!a.committed&&remaining>14&&sirens.length&&approachSiren(v);
    if(yielding)a.yieldUntil=clock+1.08;
    const pullOver=clock<a.yieldUntil&&!a.crossing&&remaining>12;
    const passing=clock<a.passUntil&&!a.crossing&&remaining>9;
    const veer=clock<a.reactUntil&&a.reaction==='veer'&&!a.crossing&&laneOffset(v,a.away*1.16,11);
    const offset=veer?a.away*1.16:passing?a.pass:pullOver&&laneOffset(v,-1.48,13)?-1.48:0;
    a.offset=(a.offset||0)+clamp(offset-(a.offset||0),-step*1.87,step*1.87);
    goal.x+=Math.cos(goal.h)*a.offset;goal.z-=Math.sin(goal.h)*a.offset;
    let steer=steerTo(v,goal),desired=l.limit*a.desired*(panic?1.36:1);
    if(l.edge.kind==='beach_drive'&&!panic&&game.time.hours>=16&&game.time.hours<21)desired*=.77;
    if(pullOver)desired=Math.min(desired,1.1);
    if(passing)desired=Math.min(desired,4.2);
    const turnSoon=remaining<Math.max(17,speed*1.7)&&Math.abs(a.turn)>.35;
    if(turnSoon)desired=Math.min(desired,(Math.abs(a.turn)>2.7?2.6:5)+remaining*.26);
    if(Math.abs(steer)>.4)desired=Math.min(desired,7);
    let gap=1e3,lead=0,blocked=false,queue=false,signalHold=false;
    if(remaining<45&&!a.crossing&&!a.committed){
      const node=l.end,id=node?.id;
      const state=node?.signal?game.city.roads.signalState?.(id,l.edge.id):'green';
      const protectedTurn=a.turn>.5&&game.city.roads.turnSignal?.(id,l.edge.id)==='green';
      const red=!protectedTurn&&(state==='red'||state==='yellow'&&remaining>half+speed*.7+1);
      const owner=claims.get(id);
      const conflict=owner&&owner!==a&&(owner.crossing||owner.expires>clock)&&
        (Math.abs(Math.sin(owner.line.segments.at(-1).h-l.segments.at(-1).h))>.45||a.turn>.45||owner.turn>.45||a.next===owner.next);
      const noSpace=remaining<27&&blockedExit(a);
      if(!a.next||red&&!panic||conflict||noSpace){
        gap=remaining-half-.3;signalHold=true;
      } else if(remaining<half+Math.max(3,speed*.7)){
        a.committed=true;
        if(node?.kind==='intersection'){
          claims.set(id,a);a.claim=id;a.expires=clock+7;
        }
      }
    }
    const fx=Math.sin(v.heading),fz=Math.cos(v.heading);
    const reach=clamp(speed*2.2+9,11,48);
    const walls=game.meridian?.walls;
    if(walls?.height){
      const ahead=walls.clearance(p,v.heading)-half;
      if(ahead<gap){gap=ahead;signalHold=true}
    }
    for(const b of grid.near(p,reach)){
      if(b===v||Math.abs(p.y-b.position.y)>2.7)continue;
      const x=b.position.x-p.x,z=b.position.z-p.z,along=x*fx+z*fz;
      if(along<=0||along>reach)continue;
      const side=x*fz-z*fx,dh=b.heading-v.heading;
      if(Math.abs(side)>((v.width||1.9)+(b.width||1.9))*.5+.18)continue;
      if(!panic&&!a.crossing&&!signalHold&&remaining>16&&along<18&&!passing&&
        (b.parked||b.health<=0||byVehicle.get(b)?.abandoned||b.speed<.3&&b.playerControlled)&&!pullOver&&Math.abs(side)<1.83){
        a.obstacle=b;
      }
      // At a curved exit the forward tangent often points at a parked
      // car or the opposing stop bar. Test the swept route before braking.
      if(a.crossing&&(b.parked||b.speed<1.2||Math.cos(dh)<0)){
        const margin=.5*(v.width+b.width)+.13;
        project(a.join,b.position,projection);
        if(projection.s<=a.s||projection.error>margin*margin){
          project(a.next,b.position,projection);
          if(projection.error>margin*margin)continue;
        }
      }
      const distance=along-half-(Math.abs(Math.cos(dh))*vehicleLength(b)+Math.abs(Math.sin(dh))*(b.width||2))*.5;
      if(distance<gap){
        gap=distance;lead=(b.speed||0)*Math.cos(dh);blocked=true;
        const neighbor=byVehicle.get(b);
        queue=!!neighbor&&!neighbor.park&&b.health>0&&Math.cos(dh)>.7;
        if((b.playerControlled||b.health<=0)&&along<10&&Math.abs(side)>.7)steer-=Math.sign(side)*.33;
      }
    }
    if(a.obstacle){
      const b=a.obstacle;a.obstacle=null;
      const sign=(b.position.x-p.x)*fz-(b.position.z-p.z)*fx<.25?1:-1;
      if(laneOffset(v,sign*2.67,23)){
        a.pass=sign*2.67;a.passUntil=clock+5.6;
      }
    }
    const player=game.player;
    if(!far&&player&&!player.vehicle){
      const dx=player.position.x-p.x,dz=player.position.z-p.z,ahead=fx*dx+fz*dz;
      if(ahead>0&&Math.abs(dx*fz-dz*fx)<1.55&&Math.abs(p.y-player.position.y)<2.5&&ahead-half<gap){
        gap=ahead-half;lead=0;blocked=true;
        if(ahead<8&&speed>4)steer+=dx*fz>dz*fx?-.45:.45;
      }
    }
    if(!far&&game.gameplay.peds.grid){
      for(const ped of game.gameplay.peds.grid.near(p,12)){
        const q=ped.character.position,x=q.x-p.x,z=q.z-p.z,along=x*fx+z*fz;
        if(along>0&&along<13&&Math.abs(x*fz-z*fx)<1.55&&Math.abs(q.y-p.y)<2&&along-half<gap){
          gap=along-half;lead=0;blocked=true;
        }
      }
    }
    a.delay=(speed<.6&&blocked&&!queue&&!signalHold)?a.delay+step:0;
    if(a.delay>2+a.temper*3&&clock-a.lastHorn>6)a.lastHorn=clock;
    if(a.delay>4&&(!a.switchUntil||clock>=a.switchUntil)&&changeLane(a))a.delay=0;
    if(blocked&&gap>7&&gap<24&&lead<speed*.72&&clock>(a.laneCheck||0)&&!signalHold){
      a.laneCheck=clock+2.8;
      if(rng()<.24)changeLane(a);
    }
    if(a.delay>5&&!a.crossing&&clock>a.avoid){a.reverse=clock+1;a.avoid=clock+4;a.delay=0}
    const following=Math.max(0,speed*(panic?.74:1.13)+speed*(speed-lead)/6.7)+1.65;
    const accel=2.85*(1-(speed/Math.max(desired,.1))**4-sq(following/Math.max(gap,.1)));
    const emergency=gap<Math.max(2.3,(speed-lead)*.78);
    a.accel=emergency?accel:(a.accel||0)+clamp(accel-(a.accel||0),-step*12,step*5.4);
    a.accel=clamp(a.accel,-7,4);
    c.throttle=clamp(a.accel/4.6);c.brake=clamp(-a.accel/6);
    if(gap<1.76&&lead<.5){c.brake=1;c.throttle=0}
    c.reverse=clock<a.reverse;
    if(c.reverse){steer*= -1;c.throttle=.42;c.brake=0}
    else if(clock<a.avoid&&!signalHold&&!queue){steer+=(a.temper>.5?.55:-.55);c.throttle=.48;c.brake=0}
    if(a.crossing&&!c.reverse&&speed<1.6&&gap>1.1){c.brake=0;c.throttle=Math.max(c.throttle,.37)}
    c.steer=clamp(steer,-1,1);c.horn=clock-a.lastHorn<.38;
    if(v.lights){
      const indicate=pullOver?-1:passing?a.pass:a.switchUntil>clock?a.switchSide:turnSoon?a.turn:0;
      v.lights.brake=c.brake>.02||turnSoon&&speed>desired;
      v.lights.indicatorL=indicate>.35;v.lights.indicatorR=indicate<-.35||a.stop>clock;
    }
  }
  function update(dt){
    if(!game.vehicles||!net.lanes.size)return;
    clock+=dt;
    const anchor=focus(game);
    const travel=d2(anchor,previous);
    if(travel>300**2){warmStart=clock;warm=true;nextSpawn=0}
    else if(travel>dt*dt*6.25)streamingUntil=clock+.7;
    previous.x=anchor.x;previous.z=anchor.z;
    rebuild();
    for(const list of [cars,parked])for(let i=list.length-1;i>=0;i--){
      const a=list[i],v=a.vehicle;
      if(v.playerControlled||game.player?.vehicle===v){remove(a,true);continue}
      const dist=d2(v.position,anchor);
      if(dist>(a.park?285**2:385**2)||v.health<=0&&dist>105**2){remove(a);continue}
      if(!a.park)drive(a,dt,anchor);
    }
    if(clock<nextSpawn)return;
    const n=Math.round(population(game,anchor)*(anchor.y>90?.06:.43)),parkTarget=Math.min(62,Math.round(n*1.58));
    if(!warm&&clock<streamingUntil){
      // Alternate road and parking jobs while streaming. Keep each construction
      // pass to a single vehicle, even when a large block just entered range.
      nextSpawn=clock+.058;
      const park=(++spawnTurn%3!==0||cars.length>=n)&&parked.length<parkTarget;
      if(park)spawnBatch(anchor,net.parking,1,true,0,230);
      else if(cars.length<n)spawnBatch(anchor,net.spawns,1,false,45,330);
      return;
    }
    nextSpawn=clock+(warm?.018:.26);
    const elapsed=clock-warmStart;
    const range=elapsed<.25?73:elapsed<.5?165:330;
    const added=1;
    spawnBatch(anchor,net.spawns,Math.min(added,n-cars.length),false,warm?9:45,range);
    spawnBatch(anchor,net.parking,Math.min(warm?2:1,parkTarget-parked.length),true,0,Math.min(230,range));
    if(elapsed>1.55)warm=false;
  }
  return {cars,parked,grid,byVehicle,network:net,addCar,update,flee,clearNear,remove};
}
