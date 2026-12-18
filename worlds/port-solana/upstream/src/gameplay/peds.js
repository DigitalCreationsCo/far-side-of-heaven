import * as THREE from 'three';
import {Grid,clamp,d2,focus,heading,seedOf} from './common.js';

function footpaths(city) {
  const graph=city?.pedGraph,nodes=new Map(),spots=new Grid(36);
  if(graph){
    for(const n of graph.nodes)nodes.set(n.id,{...n,arcs:[]});
    for(const e of graph.edges){
      const a=nodes.get(e.a),b=nodes.get(e.b);
      if(!a||!b)continue;
      const len=Math.sqrt(d2(a,b));
      if(len<.1)continue;
      let signalEdge=e.signalEdge;
      if(e.crosswalk&&e.signalNode!=null&&signalEdge==null){
        const road=city.roads?.edges.find(r=>{
          if(r.from!==e.signalNode&&r.to!==e.signalNode)return false;
          const start=r.points[0],end=r.points.at(-1);
          return Math.abs((end[0]-start[0])*(b.x-a.x)+(end[2]-start[2])*(b.z-a.z))>
            .75*len*Math.hypot(end[0]-start[0],end[2]-start[2]);
        });
        signalEdge=road?.id;
      }
      const arc={a,b,e,len,signalEdge};
      a.arcs.push(arc);b.arcs.push(arc);
      if(e.crosswalk)continue;
      const promenade=city.roads?.edges?.[e.edge]?.kind==='beach_drive';
      for(let at=1.8;at<len-1.1;at+=promenade?1.93:3.6){
        const t=at/len;
        const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,arc};
        spots.add(p,p);
        if(promenade){
          p.promenade=true;
          const sign=at%3.86>1.93?1:-1;
          const side={...p,x:p.x+sign*(b.z-a.z)/len*1.2,z:p.z-sign*(b.x-a.x)/len*1.2};
          spots.add(side,side);
        }
      }
    }
  }
  if(!spots.map.size)for(const s of city?.pedSpawns||[])spots.add(s,s);
  // Wide strips of open sand between the boardwalk, towers and surf.
  if(city?.surfaceAt)for(let z=-1410;z<1410;z+=12){
    for(let x=1160+(z%7);x<1241;x+=13){
      if(city.surfaceAt(x,z)!=='sand')continue;
      const p={x,y:city.groundHeight(x,z),z,beach:true};
      if(p.y>.25)spots.add(p,p);
    }
  }
  return {nodes,spots};
}
export function createPeds(game) {
  const rng=game.rng('gameplay/sidewalk'),people=[],far=[],grid=new Grid(3.75),paths=footpaths(game.city);
  const byChar=new Map(),refuges=new Grid(26);
  const footprints=new Map((game.buildings?.footprints||[]).map(b=>[b.lotId,b]));
  let sheltered=0;
  for(const lot of game.city?.lots||[]){
    if(!['shop','deco_hotel','apartment','office','beach_club'].includes(lot.zoning)||!lot.front?.point)continue;
    const [x,z]=lot.front.point,[dx,dz]=lot.front.dir;
    const b=footprints.get(lot.id);
    const q=b?{x:b.x+dx*(b.d*.5+.47),z:b.z+dz*(b.d*.5+.47),shop:true}
      :{x:x-dx*.92,z:z-dz*.92,shop:true};
    refuges.add(q,q);
  }
  const danger={x:0,z:0,until:0};
  let clock=0,nextSpawn=0,reported=-30,warmStart=0,spawnTurn=0,streamingUntil=0;
  const previous=new THREE.Vector3();
  const pool=game.gameplay.stream,cafes=new Grid(34),occupied=new Set();
  let rowId=0,seatCount=0;
  function indexSeats(){
    const chairs=game.buildings?.cafeSeats;
    while(chairs&&rowId<chairs.length){
      const s=chairs[rowId++];cafes.add(s,s);
    }
  }
  function unsafe(p){
    if(danger.until>clock&&Math.abs((p.y??2)-(danger.y??2))<16&&d2(danger,p)<danger.radius**2)return true;
    // Flames outlast a single panic response. Keep tables empty while a
    // wreck burns nearby, including when another incident moves the crowd.
    const fires=game.gameplay.vfx?.fires;
    if(fires)for(let i=0;i<fires.length;i++)if(Math.abs(fires[i].p.y-(p.y??2))<13&&d2(fires[i].p,p)<39**2)return true;
    return false;
  }
  function seatCustomers(anchor,n){
    indexSeats();
    if(!rowId||seatCount>=18||n<=0)return;
    const places=cafes.near(anchor,66);
    // Fill tables around the viewer before the next hotel down the strip.
    places.sort((a,b)=>d2(anchor,a)-d2(anchor,b));
    for(let i=0;i<places.length&&n>0;i++){
      const seat=places[i];
      if(occupied.has(seat)||game.gameplay.incidents?.fallen.has(seat)||d2(seat,anchor)>65**2||unsafe(seat))continue;
      const score=Math.sin(seat.x*4.3+seat.z*1.76);
      if(score<-.49||grid.near(seat,1).some(b=>d2(b.character.position,seat)<.54))continue;
      const a=spawn({...seat,seat:true});
      if(!a)continue;
      a.seat=seat;occupied.add(seat);seatCount++;n--;
      a.character.position.copy(seat);a.character.heading=seat.heading;
      act(a,'sit',600);
    }
  }
  function stand(a){
    if(!a.seat)return;
    occupied.delete(a.seat);a.seat=null;seatCount--;
    a.activity=0;
  }
  function free(c){
    if(pool)pool.release(c);else c.remove?.();
  }
  function plan(a,at) {
    const p=a.character.position;
    if(!at||!at.arcs.length){
      const dir=at?rng()*6.28:a.character.heading||0;
      const q={x:p.x+Math.sin(dir)*7,z:p.z+Math.cos(dir)*7};
      if(a.beach){
        q.z=p.z+a.beachDir*(9+rng()*8);q.x=p.x+rng()*7-3;
        if(game.city?.surfaceAt?.(q.x,q.z)!=='sand'){a.beachDir*=-1;q.x=p.x;q.z=p.z+a.beachDir*6}
      }
      a.to=q;a.node=null;return;
    }
    let arc=at.arcs[Math.floor(rng()*at.arcs.length)];
    if(at.arcs.length>1)for(let i=0;i<5&&(arc===a.arc||arc.e.crosswalk&&rng()<.48);i++)arc=at.arcs[Math.floor(rng()*at.arcs.length)];
    const n=arc.a===at?arc.b:arc.a;
    a.arc=arc;a.node=n;
    const side=a.offset*Math.min(1,(arc.e.width||2)*.35);
    a.to={x:n.x-(n.z-at.z)*side/arc.len,z:n.z+(n.x-at.x)*side/arc.len};
    a.wait=arc.e.crosswalk;
  }
  function spawn(s,isFar=false,c=null){
    const h=rng()>.5?1:-1,offset=(rng()-.5)*1.48;
    const arc=s.arc,node=arc?(h>0?arc.b:arc.a):null;
    const dir=node?heading(s,node):h<0?Math.PI:0;
    const p=new THREE.Vector3(s.x-offset*Math.cos(dir),s.y,s.z+offset*Math.sin(dir));
    const speed=rng()<(s.beach?.34:.105)?2.65+rng()*.92:1.06+rng()*.61;
    const seed=c?.body?.seed??seedOf(rng);
    const age=22+Math.floor(rng()*45);
    const casual=['shorts','tank','polo','tee','floral','sundress'];
    const outfit=s.outfit??(s.beach?'beach':s.x>835?casual[seed%casual.length]:undefined);
    const identity={seed,age,outfit,role:s.synthetic?'android':'ped'};
    if(isFar){
      c=game.characters?.crowd?.create?.({...identity,position:p,heading:dir,speed});
    }else if(!c){
      const safe=game.physics?.collideCircle?.(p.x,p.z,p.y+.15,p.y+1.6,.38);
      if(!s.seat&&safe&&(Math.abs(safe.x-p.x)>.3||Math.abs(safe.z-p.z)>.3))return;
      c=pool?pool.take(identity):game.characters?.create?.(identity);
      if(!c)return;
      c.position.copy(p);c.heading=dir;
      if(c.body){identity.seed=c.body.seed;identity.outfit=c.body.outfit;identity.age=c.body.age}
    }
    if(!c)return;
    const a={character:c,identity,arc,node,to:node||null,speed,offset,beach:s.beach,beachDir:h,
      think:clock,activity:0,action:'',fear:0,threatX:0,threatZ:0,response:rng(),nextHit:0,far:isFar,
      lastX:p.x,lastZ:p.z,check:clock+2+rng(),deadAt:0};
    if(!a.to)plan(a);
    // Directed groups have their own movement targets.
    (isFar?far:people).push(a);
    if(!isFar){grid.add(c.position,a);byChar.set(c,a)}
    return a;
  }
  function adopt(c,scared=false) {
    const a=byChar.get(c)||spawn(c.position,false,c);
    if(a&&scared){a.fear=clock+5;a.threatX=c.position.x;a.threatZ=c.position.z+.5}
  }
  function act(a,action,duration){
    a.activity=clock+duration;a.action=action;a.character.play?.(action);
    a.character.setMove?.(0,0,0);
  }
  // Shop doors and the sheltered side of parked cars are candidate refuges.
  function refuge(a,p){
    const c=a.character,at=c.position;
    let best=19*19,goal;
    function test(q){
      const r=d2(at,q);
      if(r<best&&d2(q,p)>d2(at,p)+1&&Math.abs((q.y??at.y)-at.y)<1.2){best=r;goal=q}
    }
    for(const q of refuges.near(at,19))test(q);
    for(const v of game.gameplay.traffic.grid.near(at,14)){
      if(!v.parked||v.destroyed||v.medical||d2(v.position,p)<81||d2(v.position,at)>14**2)continue;
      const x=v.position.x,z=v.position.z,fx=Math.sin(v.heading),fz=Math.cos(v.heading);
      const side=Math.sign((x-p.x)*fz-(z-p.z)*fx)*(v.width*.5+.66);
      const t=(a.response-.5)*v.length*.65;
      test({x:x+side*fz+t*fx,z:z-side*fx+t*fz,y:v.position.y,car:v});
    }
    return goal;
  }
  function flee(p,radius=36,crime=false) {
    danger.x=p.x;danger.z=p.z;danger.y=p.y;danger.until=clock+9;danger.radius=radius;
    for(const a of people){
      const c=a.character;
      const r=d2(p,c.position);
      if(c.alive===false||Math.abs(c.position.y-(p.y??2))>16||r>radius*radius||a.responder)continue;
      const seat=a.seat;
      if(seat)game.gameplay.incidents?.tip(seat,a.response);
      stand(a);
      const fleeing=a.fear>clock;
      const dx=c.position.x-a.threatX,dz=c.position.z-a.threatZ;
      if(!fleeing||r<dx*dx+dz*dz){
        a.threatX=p.x;a.threatZ=p.z;
      }
      if(!fleeing){
        a.activity=0;a.angry=0;a.action='';a.wait=false;a.destination=null;
        c.play('idle');c.setLook(null);a.think=clock;
        // Start measuring progress from the moment they get up. A previous
        // seat or conversation must not count as a failed escape attempt.
        a.lastX=c.position.x;a.lastZ=c.position.z;a.check=clock+1.6+a.response;
        const filming=r>30**2&&a.response<.155;
        if(filming){
          c.heading=heading(c.position,p);c.setLook(new THREE.Vector3(p.x,p.y??2,p.z));
          act(a,'film',4.6+rng()*3);
        }else if(r>6**2&&a.response>.844){
          act(a,'cower',3.7+rng()*2.6);
        }else if(a.response<.29||seat&&a.response<.46){
          a.destination=refuge(a,p);
        }
        if(crime&&a.response<.17&&clock-reported>18){
          reported=clock;a.report=clock+1.65;
        }
      }
      if(r<36){a.activity=0;a.angry=0;a.destination=null}
      a.fear=Math.max(a.fear,clock+7+rng()*6);
    }
    for(const a of far){
      const q=a.character.position;
      if(d2(p,q)>(radius+24)**2)continue;
      a.threatX=p.x;a.threatZ=p.z;a.fear=clock+6;a.think=clock;a.wait=false;
    }
  }
  function retaliate(c) {
    const a=byChar.get(c);
    if(!a)return;
    // Some onlookers push back during a fist fight, then run if it escalates.
    if(a.response>.68&&game.player?.weapon?.id==='fists')a.angry=clock+6;
    else a.angry=0;
  }
  function canCross(a,p){
    const arc=a.arc;
    if(arc.e.signalNode!=null&&arc.signalEdge!=null&&game.city.roads.signalState?.(arc.e.signalNode,arc.signalEdge)!=='green')return false;
    const traffic=game.gameplay.traffic;
    for(const v of traffic.grid.near(p,16)){
      if(v.speed<1.5)continue;
      const q=v.position,x=p.x-q.x,z=p.z-q.z;
      if(x*x+z*z<160&&x*Math.sin(v.heading)+z*Math.cos(v.heading)>0)return false;
    }
    return true;
  }
  function step(a) {
    const c=a.character,p=c.position;
    let speed=a.speed;
    if(a.report&&clock>a.report){
      a.report=0;
      if(!game.meridian?.level)game.meridian.report?.('witness');
    }
    if(a.activity>clock)return;
    if(a.action){c.play?.('idle');c.setLook?.(null);a.action=''}
    if(a.wait&&a.fear<=clock){
      if(!canCross(a,p)){if(a.far)c.speed=0;else c.setMove(0,0,0);return}
      a.wait=false;
    }
    if(d2(a.to,p)<(a.far?2.1:.63)&&a.fear<=clock){
      plan(a,a.node);
      if(a.wait){if(a.far)c.speed=0;else c.setMove(0,0,0);return}
      if(!a.far&&!a.arc?.e.crosswalk&&clock>a.fear&&rng()<.17){
        act(a,rng()<.5?'talkPhone':'wave',2+rng()*4);return;
      }
    }
    let dx=a.to.x-p.x,dz=a.to.z-p.z;
    if(a.far){
      if(a.fear>clock){dx=p.x-a.threatX;dz=p.z-a.threatZ;speed=3.8}
      c.heading=Math.atan2(dx,dz);c.speed=speed;return;
    }
    if(clock>a.check){
      const stuck=Math.abs(a.lastX-p.x)+Math.abs(a.lastZ-p.z)<.36;
      a.lastX=p.x;a.lastZ=p.z;a.check=clock+2.6;
      if(stuck&&a.fear>clock){
        a.destination=null;
        if(clock+1.2<a.fear){act(a,'cower',1.8+rng()*2);return}
      }
      if(stuck&&a.arc)plan(a,a.node);
      if(stuck&&a.beach)a.beachDir*=-1;
    }
    const player=game.player;
    if(clock<a.angry&&player&&!player.vehicle){
      dx=player.position.x-p.x;dz=player.position.z-p.z;speed=3.2;
      if(dx*dx+dz*dz<2.1&&a.nextHit<clock){
        act(a,'punch',.55);a.nextHit=clock+1.3;
        game.gameplay.weapons.damagePlayer?.(6,c);return;
      }
    }else if(a.fear>clock){
      dx=p.x-a.threatX;dz=p.z-a.threatZ;speed=4.56+a.response;
      if(a.destination?.car?.speed>.6)a.destination=null;
      if(a.destination){
        const q=a.destination;
        dx=q.x-p.x;dz=q.z-p.z;
        if(dx*dx+dz*dz<.72){
          // The shop interior is shader-only. Retire the rig at the doorway.
          if(q.shop){sheltered++;retire(a);return}
          c.heading=heading(p,{x:a.threatX,z:a.threatZ});
          act(a,'cower',Math.max(1,a.fear-clock));return;
        }
      }else if(p.x>1075&&p.x<1122&&Math.abs(dx)>Math.abs(dz)*1.15){
        dz=(dz||a.response-.5)<0?-Math.abs(dx)*1.57:Math.abs(dx)*1.57;
      }
    }
    else if(a.arc?.e.crosswalk)speed=Math.max(1.8,speed);
    const len=Math.sqrt(dx*dx+dz*dz)||1;
    dx/=len;dz/=len;
    for(const b of grid.near(p,2.6)){
      if(b===a)continue;
      const x=p.x-b.character.position.x,z=p.z-b.character.position.z,r=x*x+z*z;
      if(r>6.25)continue;
      if(r<.0001){dx+=a.response>b.response?2:-2;continue}
      // Predict personal space a few steps ahead, passing to the right.
      const vx=dx*speed-(b.character.move?.x||0),vz=dz*speed-(b.character.move?.z||0);
      const t=clamp(-(vx*x+vz*z)/(vx*vx+vz*vz+.01),0,.72);
      const u=x+vx*t,v=z+vz*t;
      if(t>0&&u*u+v*v<1.21){
        const side=dx*z-dz*x;
        const f=(side<-.09?-1:1)*clamp(1.4-.28*r,.25,.98);
        const ox=dx;dx-=dz*f;dz+=ox*f;
        if(r<1.9)speed*=.77;
      }
      const k=clamp((1.42-r)/Math.max(r,.12),0,5);
      dx+=x*k;dz+=z*k;
    }
    if(player&&!player.vehicle){
      const x=p.x-player.position.x,z=p.z-player.position.z,r=x*x+z*z;
      if(r<2){const k=clamp((1.9-r)/Math.max(r,.16),0,4);dx+=x*k;dz+=z*k}
    }
    for(const v of game.gameplay.traffic.grid.near(p,11)){
      if(Math.abs(p.y-v.position.y)>2.4)continue;
      if(v.speed<2.3){
        if(a.fear>clock&&d2(p,v.position)<24){
          const fx=Math.sin(v.heading),fz=Math.cos(v.heading),x=p.x-v.position.x,z=p.z-v.position.z;
          const along=x*fx+z*fz,side=x*fz-z*fx;
          if(Math.abs(along)<v.length*.5+.79&&Math.abs(side)<v.width*.5+.79){
            const k=(Math.sign(side)||1)*1.52;
            dx+=fz*k;dz-=fx*k;
          }
        }
        continue;
      }
      const x=p.x-v.position.x,z=p.z-v.position.z,fx=Math.sin(v.heading),fz=Math.cos(v.heading);
      const ahead=x*fx+z*fz,lateral=x*fz-z*fx;
      if(ahead>0&&ahead<Math.min(13,v.speed*.85+3)&&Math.abs(lateral)<2.15){
        const sign=lateral<0?-1:1;
        dx=fz*sign;dz=-fx*sign;speed=5.6;break;
      }
    }
    const m=Math.sqrt(dx*dx+dz*dz)||1;
    c.setMove(dx/m,dz/m,speed);
  }
  function fill(anchor,near,min,max,count) {
    if(count<=0)return;
    // A cold stream used to seed every early group in the same short
    // stretch of street. Keep the overall population and place overflow on
    // the next block, past the expensive near-rig and shadow range. Never
    // despawn pedestrians who walk up to the camera.
    const urban=near&&min<29&&anchor.x<835;
    let space=Infinity;
    if(urban){
      space=5;
      for(const a of people)if(d2(anchor,a.character.position)<27**2)space--;
      max=Math.max(max,42);
    }
    const spots=paths.spots.near(anchor,max);
    for(let i=0;i<Math.min(45,spots.length)&&count>0;i++){
      const j=i+Math.floor(rng()*(spots.length-i)),s=spots[j];
      spots[j]=spots[i];spots[i]=s;
      const r=d2(anchor,s);
      const busy=anchor.x>1050&&anchor.x<1155&&game.time?.hours>=16&&game.time.hours<22;
      if(busy&&!s.promenade&&rng()<(near?.77:.59))continue;
      if(busy&&near&&s.x>1101&&anchor.x<1094&&rng()<.4)continue;
      if(r<min*min||r>max*max||game.player&&d2(game.player.position,s)<7)continue;
      if(space<=0&&r<30**2)continue;
      if(unsafe(s))continue;
      if(near&&grid.near(s,3).some(a=>d2(s,a.character.position)<(busy?1.97:5)))continue;
      if(!near&&far.some(a=>d2(s,a.character.position)<6))continue;
      const a=spawn(s,!near);
      if(!a)continue;
      count--;
      if(urban&&r<27**2)space--;
      if(near&&count>0&&(space>0||r>=32**2)&&rng()<(busy&&s.promenade?.235:.115)){
        const x=s.x+Math.sin(a.character.heading)*1.57,z=s.z+Math.cos(a.character.heading)*1.57;
        const partner={...s,x,z};
        if(grid.near(partner,2).some(t=>t!==a&&d2(partner,t.character.position)<1.1))continue;
        const b=spawn(partner);
        if(!b)continue;
        if(urban&&r<27**2)space--;
        count--;const duration=7+rng()*17;
        for(const [self,other] of [[a,b],[b,a]]){
          self.character.heading=heading(self.character.position,other.character.position);
          self.character.setLook?.(other.character.position.clone().add(new THREE.Vector3(0,1.5,0)));act(self,rng()<.5?'wave':'idle',duration);
        }
      }
    }
  }
  function transfer(a,index,toFar) {
    const c=a.character;
    const desc={...a.identity,position:c.position,heading:c.heading,speed:a.wait?0:a.speed};
    const next=toFar?game.characters.crowd.create(desc):pool?pool.take(desc):game.characters.create(desc);
    if(!next)return false;
    next.position.copy(c.position);next.heading=c.heading;next.phase=c.phase;
    if(toFar)free(c);else c.remove();
    byChar.delete(c);
    (toFar?people:far).splice(index,1);
    a.character=next;a.far=toFar;a.think=clock;a.action='';a.activity=0;
    (toFar?far:people).push(a);
    if(!toFar){byChar.set(next,a);grid.add(next.position,a)}
    return true;
  }
  function update(dt) {
    if(!game.characters)return;
    clock+=dt;const anchor=focus(game);
    const travel=d2(anchor,previous);
    if(travel>170**2){warmStart=clock;nextSpawn=0}
    else if(travel>dt*dt*6.25)streamingUntil=clock+.7;
    previous.copy(anchor);
    const aerial=anchor.y>69&&game.characters.crowd?.create;
    let promoted=false;
    grid.clear();
    for(const a of people)grid.add(a.character.position,a);
    game.gameplay.life?.obstacles(grid);
    for(const list of [people,far])for(let i=list.length-1;i>=0;i--){
      const a=list[i],c=a.character,r=d2(c.position,anchor);
      const distance=r+(c.position.y-anchor.y)**2;
      if(c.alive===false&&!a.deadAt)a.deadAt=clock;
      if(a.far&&distance<48**2&&!promoted&&(game.characters.peds?.length||0)<86&&people.length<76){
        promoted=transfer(a,i,false);
        if(promoted)continue;
      }
      if(!a.far&&!a.seat&&!a.sport&&distance>91**2&&r<234**2&&!a.deadAt&&far.length<260&&game.characters.crowd?.create){
        if(transfer(a,i,true))continue;
      }
      if((a.far?r>245**2:!a.sport&&r>91**2)||a.deadAt&&clock-a.deadAt>30){
        stand(a);
        if(a.far)c.remove?.();else free(c);
        list.splice(i,1);byChar.delete(c);continue;
      }
      if(clock<a.think||a.deadAt||a.sport||a.seat)continue;
      a.think=clock+(a.far?.31:r>42**2?.15:.074);step(a);
    }
    // Resolve residual contact after turns and blocked paths. Stationary people
    // retain their seat, and only one member of a pair performs the correction.
    for(const a of people){
      const c=a.character,p=c.position;
      if(a.seat||a.sport||a.deadAt||d2(p,anchor)>39**2)continue;
      for(const b of grid.near(p,1)){
        if(a===b||b.deadAt||(!b.seat&&!b.sport&&b.response>a.response))continue;
        const q=b.character.position,r=d2(p,q);
        const separation=b.radius?b.radius+.27:.778;
        if(r>=separation*separation||Math.abs(p.y-q.y)>.8)continue;
        const m=Math.sqrt(r),k=Math.min(.082,separation-m),dx=m>.001?(p.x-q.x)/m:1,dz=m>.001?(p.z-q.z)/m:0;
        const shift=b.seat||b.sport?k:k*.5;
        p.x+=dx*shift;p.z+=dz*shift;q.x-=dx*(k-shift);q.z-=dz*(k-shift);
      }
    }
    if(clock<nextSpawn)return;
    const elapsed=clock-warmStart,warm=elapsed<1.9;
    const streaming=!warm&&clock<streamingUntil;
    nextSpawn=clock+(warm?.058:streaming?.037:.27);
    const h=game.time?.hours??17;
    const density=(anchor.x<-710?.34:anchor.z<-850?.45:anchor.x>850?1:.86)*
      (h<5?.28:h>21&&anchor.x<830?.48:1)*(game.render?.quality==='low'?.5:1);
    const strip=anchor.x>1050&&anchor.x<1160&&h>=16&&h<22;
    const cap=Math.min(Math.round((strip?76:57)*density),88-(game.characters.peds?.length||0)+people.length);
    if(streaming){
      const turn=spawnTurn++%5;
      if(turn===0&&!aerial&&anchor.x>1010&&h>7&&h<23)seatCustomers(anchor,Math.min(1,cap-people.length));
      else if(turn===1&&!aerial&&!promoted)fill(anchor,true,30,80,Math.min(1,cap-people.length));
      else if(game.characters.crowd?.create)fill(anchor,false,aerial?0:72,202,Math.min(2,Math.round((aerial?213:156)*density)-far.length));
      return;
    }
    if(!aerial&&anchor.x>1010&&h>7&&h<23)seatCustomers(anchor,Math.min(warm?2:1,cap-people.length));
    if(!aerial)fill(anchor,true,warm?3:30,elapsed<.24?25:elapsed<.6?46:80,Math.min(warm?3:promoted?0:1,cap-people.length));
    if(game.characters.crowd?.create)fill(anchor,false,aerial?0:72,202,
      Math.min(warm?8:5,Math.round((aerial?213:156)*density)-far.length));
  }
  function retire(a){
    const i=people.indexOf(a);if(i<0)return;
    stand(a);people.splice(i,1);byChar.delete(a.character);free(a.character);
  }
  return {people,far,grid,byChar,paths,spawn,adopt,update,flee,retaliate,danger,unsafe,retire,get sheltered(){return sheltered},get clock(){return clock},get seated(){return seatCount}};
}
