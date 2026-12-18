import * as T from 'three';
import {diversions} from './diversion.js';
import {padTraffic} from './pads.js';
import {localAirspace} from './separation.js';
import {clamp,angle,isLaunchPad} from './common.js';

const out=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),tangent=new T.Vector3(),scale=new T.Vector3();
const view=new T.Vector3(),relative=new T.Vector3();
const rot=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),matrix=new T.Matrix4();
const palette=[0xdee5e4,0x98a9ae,0xe8b356,0xa15243,0x6c8b97,0x525361,0xe2d0aa,0xf6f3ea].map(c=>new T.Color(c));
const types=['family_pod','cruiser','air_taxi','skimmer','air_bus','hauler'];
const tint=new T.Color(1,1,1),alert=new T.Color(2.9,.93,.29);
const spans={family_pod:5.58,cruiser:4.14,air_taxi:6.28,skimmer:5.68,air_bus:11.76,hauler:8.04,interceptor:6.9};
const headway=(route,span)=>clamp(17+route.speed*.74+span*.6,32,78);
const key=p=>Math.floor(p.x/32)*65536+Math.floor(p.z/32)*128+Math.floor(p.y/32);
function point(route,d,p,dir){
  const pts=route.points,len=route.lengths;
  let i=1,j=pts.length-1;while(i<j){const k=(i+j)>>1;if(len[k]<d)i=k+1;else j=k}
  const a=pts[i-1],b=pts[i],l=Math.max(.001,len[i]-len[i-1]),t=clamp((d-len[i-1])/l);
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  p.set(a[0]+x*t,a[1]+y*t,a[2]+z*t);
  if(dir)dir.set(x/l,y/l,z/l);
  return p;
}
export function createAir(game,api){
  const graph=game.city?.airways||{edges:[],nodes:[]},pads=game.city?.pads||[];
  const rng=game.rng('gameplay/sky'),agents=[],closed=new Set(),queues=new Map(),claims=new Map();
  const cells=new Map(),buckets=[],free=[],forces=[],wrecks=[];
  const populated=[],nearFlows=[];
  const routes=graph.edges.map(e=>{
    const pts=e.points,lengths=e.lengths||[0];
    if(!e.lengths)for(let i=1;i<pts.length;i++)lengths.push(lengths[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1],pts[i][2]-pts[i-1][2]));
    return {...e,points:pts,lengths,length:lengths.at(-1),
      speed:Math.min(71,e.speed||e.speedLimit||43),routes:[],docks:[],flow:[]};
  });
  const through=routes.filter(r=>r.kind==='corridor'&&r.length>22);
  for(const r of routes){
    for(const id of r.next||graph.nodes[r.to]?.outgoing||[]){
      const e=routes[id];if(e&&e.length>.1&&e.kind!=='queue')r.routes.push(e);
    }
  }
  for(const pad of pads){
    if(!routes[pad.inbound]||!routes[pad.outbound])continue;
    const q=routes[pad.inbound];
    q.dock=pad;
    // Launch aprons carry a staged shuttle even between departures.
    if(isLaunchPad(pad)){q.launch=true;continue}
    for(const id of graph.nodes[q.from]?.incoming||[])if(routes[id])routes[id].docks.push(q);
  }
  const low=game.render?.quality==='low',cap=low?320:848;
  const near=api.aviation.batch('pod',58),cargo=api.aviation.batch('hauler',21),far=api.aviation.batch('distant',cap);
  const pursuit=api.aviation.batch('interceptor',6);
  const strobes=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:new T.Color(32,35,36),toneMapped:false}),96);
  strobes.name='Upper hull pulse lamps';strobes.frustumCulled=false;strobes.visible=false;
  strobes.instanceMatrix.setUsage(T.DynamicDrawUsage);game.scene.add(strobes);
  const stats={padDiversions:0,padAborts:0,pilotLeads:0,braking:0,overtakes:0,prevented:0,diverted:0,violations:0,merges:0,tiers:0,landed:0,yielded:0,avoided:0,released:0,falling:0,decisions:0,closed:0};
  const local=localAirspace(game,stats);
  const berths=padTraffic(game,pads,routes,closed,queues,stats);
  function record(){return {position:new T.Vector3(),direction:new T.Vector3(),velocity:new T.Vector3(),goal:new T.Vector3()}}
  for(let i=0;i<cap;i++)free.push(record());
  const native=game.vehicles?.types?.includes('skimmer');
  let clock=0,serial=0,scan=0,quota=0,refresh=0,seeded=false;
  function seedLocalFlows(camera){
    seeded=true;
    // Seed alternating streams along the visible district. Opposite directions
    // are separate graph edges. Keep capacity for distant through traffic.
    for(const r of through){
      if(point(r,r.length*.5,p1).distanceToSquared(camera)>442**2)continue;
      const n=Math.max(1,Math.round(r.length/headway(r,6)));
      for(let j=0;j<n;j++)nearFlows.push({r,d:(j+.39+rng()*.22)*r.length/n});
    }
    for(let i=nearFlows.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1)),e=nearFlows[i];nearFlows[i]=nearFlows[j];nearFlows[j]=e;
    }
    nearFlows.length=Math.min(nearFlows.length,Math.floor(cap*.53));
  }
  function follow(a){
    const r=a.route;
    if(r.dock)return null;
    if(a.via?.length){
      const e=a.via.pop();
      if(e.from===r.to&&!closed.has(e.id)&&berths.open(a.arrival,a))return e;
      const redirect=berths.alternate(a,r.to,a.arrival);
      if(redirect)return redirect;
    }
    if(r.docks.length&&(a.requestDock||rng()<.19)){
      const start=Math.floor(rng()*r.docks.length);
      for(let i=0;i<r.docks.length;i++){
        const q=r.docks[(start+i)%r.docks.length];
        if(berths.reserve(a,q))return q;
      }
    }
    const choices=r.routes,n=choices.length;
    if(!n)return null;
    const idx=Math.floor(rng()*n);
    let result=null,best=-2;
    for(let i=0;i<n;i++){
      const e=choices[(idx+i)%n];
      if(e.launch||closed.has(e.id)||e.to===r.from&&n>1)continue;
      if(e.kind==='ramp'&&rng()<.48)return e;
      const a=e.points[0],b=e.points[1],c=r.points.at(-2),d=r.points.at(-1);
      const score=((b[0]-a[0])*(d[0]-c[0])+(b[2]-a[2])*(d[2]-c[2]))/(e.lengths[1]*(r.length-r.lengths.at(-2))||1)+rng()*.97;
      if(score>best){best=score;result=e}
    }
    return result;
  }
  function spawn(route,d,kind){
    if(!route||!route.length||closed.has(route.id)||route.dock&&!berths.open(route))return;
    const a=free.pop()||record();
    a.id=++serial;a.route=route;a.distance=d;a.type=kind||types[Math.floor(rng()*types.length)];
    a.tint=palette[Math.floor(rng()*palette.length)];a.scale=a.type==='air_bus'?1.53:a.type==='hauler'?1.25:1;
    a.span=spans[a.type]||5.6;
    a.factor=.71+rng()*.28;a.speed=route.speed*a.factor;a.next=null;a.state='cruise';
    a.yield=0;a.shift=0;a.roll=0;a.lift=0;a.release=0;a.wait=0;a.gap=1000;a.limit=100;a.claim=null;
    a.passUntil=a.shelf=0;a.safeSpeed=Infinity;a.passing=false;a.diversion=null;a.nextCheck=0;
    a.requestDock=false;a.arrival=null;a.via=null;a.vehicle=null;a.heat=0;a.health=100;a.fall=0;a.event=false;a.disabled=false;
    point(route,d,a.position,a.direction);a.heading=Math.atan2(a.direction.x,a.direction.z);
    a.velocity.copy(a.direction).multiplyScalar(a.speed);
    if(!route.dock&&game.player?.vehicle&&!local.clear(a,true)){free.push(a);stats.prevented++;return}
    a.wait=clock+.16*(a.id*.618034%1);a.limit=a.speed;a.next=follow(a);
    if(route.dock)join(a);
    agents.push(a);return a;
  }
  function sendToPad(pad){
    berths.refresh(clock);
    const r=routes[pad?.inbound];if(!berths.open(r))return;
    const a=spawn(r,0,'air_taxi');if(a)a.event=true;return a;
  }
  function join(a){
    if(!berths.reserve(a,a.route)){berths.abort(a,a.route);return}
    const id=a.route.dock.id;
    let q=queues.get(id);if(!q)queues.set(id,q=[]);
    if(!q.includes(a))q.push(a);
    a.state='approach';a.wait=0;a.joined=clock;a.rank=q.indexOf(a);
  }
  function freeDock(a){
    berths.cancel(a);
    const id=a.route?.dock?.id,q=queues.get(id);
    if(q){const i=q.indexOf(a);if(i>=0)q.splice(i,1);if(!q.length)queues.delete(id)}
  }
  function depart(a){
    const e=routes[a.route.dock.outbound];
    // Keep the next arrival in its hold until the departing hull clears the deck.
    a.route.clearUntil=clock+2.6;
    a.route.departing=a;a.route.departureId=a.id;
    freeDock(a);
    if(!e){a.disabled=true;return}
    a.state='depart';a.route=e;a.distance=0;a.speed=1;a.next=follow(a);
    if(a.vehicle)a.vehicle.flight?.takeoff?.(6);
  }
  function retire(vehicle){
    if(api.stream)api.stream.retire(vehicle);else game.vehicles.remove(vehicle);
  }
  function aircraft(type,options){
    return api.stream?api.stream.car(type,options):game.vehicles.spawn(type,options);
  }
  function release(a){
    freeDock(a);
    if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
    if(a.vehicle&&!a.vehicle.playerControlled&&a.vehicle!==game.player?.vehicle)retire(a.vehicle);
    a.vehicle=null;free.push(a);stats.released++;
  }
  const control=diversions(game,routes,through,closed,stats,point,local);
  const {closeAt,detour,gates}=control;
  function falling(a){
    if(!a||a.state==='fall')return;
    a.fall=clock;a.state='fall';a.health=0;a.vehicle?.flight?.fall(1.9);
    if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
    a.velocity.copy(a.direction).multiplyScalar(a.speed*.48);stats.falling++;
    freeDock(a);
  }
  function descend(a,dt){
    const p=a.position;
    if(a.vehicle)p.copy(a.vehicle.position);
    else{
      a.roll+=dt*2.63;a.heading+=dt*1.76;
      a.velocity.y=Math.max(-52,a.velocity.y-13.1*dt);p.addScaledVector(a.velocity,dt);
    }
    if(clock>=a.heat){a.heat=clock+.056;api.vfx.spawn('smoke',p,{scale:1.22});api.vfx.spawn('fire',p,{scale:.48})}
    const touchdown=a.vehicle?a.vehicle.flight.agl<.12:
      p.y<=(game.physics?.groundAt?.(p.x,p.z,p.y+1.43)?.y??1.8)+.28;
    if(touchdown||clock-a.fall>38){
      if(a.vehicle){
        if(!a.vehicle.destroyed)a.vehicle.explode();
        else if(touchdown)api.vfx.landing?.(p,a.vehicle);
        if(wrecks.length>=6)retire(wrecks.shift().vehicle);
        wrecks.push({vehicle:a.vehicle,until:clock+27});a.vehicle=null;
      }else api.vfx.spawn('explosion',p,{scale:1.15});
      a.disabled=true;
    }
  }
  function index(){
    for(const f of populated)f.length=0;populated.length=0;
    for(const b of buckets)b.length=0;buckets.length=0;
    for(const a of agents){
      if(a.state==='cruise'){
        const flow=a.route.flow;if(!flow.length)populated.push(flow);
        flow.push(a);
      }
      // Only local decisions consult this index. Include a buffer for the
      // query radius and travel between rebuilds.
      if(a.range>514**2&&!forces.length)continue;
      const k=key(a.position);let cell=cells.get(k);
      if(!cell)cells.set(k,cell=[]);
      if(!cell.length)buckets.push(cell);
      cell.push(a);
    }
  }
  function decide(a){
    const r=a.route,p=a.position,dir=a.direction;
    let limit=r.speed*a.factor,yielding=0,gap=1000;
    if(a.next&&closed.has(a.next.id)){berths.cancel(a);a.next=follow(a)}
    const left=r.length-a.distance;
    if(closed.has(r.id)&&left>15){limit=Math.min(limit,14);yielding=1.5}
    if(a.next&&left<Math.max(33,a.speed*1.05)){
      const owner=claims.get(a.next.id);
      if(!owner||owner===a||owner.claim!==a.next.id||owner.expires<clock){
        claims.set(a.next.id,a);a.claim=a.next.id;a.expires=clock+2.6;
      }else if(owner.route!==r)limit=Math.min(limit,Math.max(0,(left-11)*.83));
    }
    if(a.state==='cruise'){
      const desired=headway(r,a.span);
      let lead=null;
      for(const other of r.flow){
        const ahead=other.distance-a.distance;
        if(other===a||other.route!==r||ahead<0||ahead>=gap)continue;
        gap=ahead;lead=other;
      }
      if(left<desired+36&&a.next)for(const other of a.next.flow){
        const ahead=left+other.distance;
        if(other.route!==a.next||ahead>=gap)continue;
        gap=ahead;lead=other;
      }
      limit=local.pilotLimit(a,limit,desired);
      if(lead&&gap<desired+36&&Math.abs(p.y-lead.position.y)<5.8){
        limit=Math.min(limit,Math.max(0,lead.speed+(gap-desired)*.74));
      }
    }
    if(a.state==='approach'){
      const queue=queues.get(r.dock.id),n=Math.max(0,queue?.indexOf(a)||0)+(r.clearUntil>clock?1:0);
      a.rank=n;
      gap=left-n*16;
      limit=Math.min(limit,Math.max(0,gap*.76));
      if(n)yielding=Math.min(12,n*7.6);
      if(!n&&left<1.2){
        if(!a.vehicle||a.vehicle.parked){
          a.state='landed';a.release=clock+4.7;a.speed=0;stats.landed++;
          a.velocity.setScalar(0);
          if(!a.vehicle){
            a.position.set(r.dock.x,r.dock.y+.61*a.scale,r.dock.z);
            a.heading=r.dock.heading||0;a.roll=0;
          }
        }else if(clock-a.joined>32){a.disabled=true;freeDock(a)}
      }
    }
    if(a.position.distanceToSquared(game.camera.position)<420**2){
      const k=key(p);
      for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++){
        const cell=cells.get(k+x*65536+z*128+y);if(!cell)continue;
        for(const b of cell){
          if(b===a||b.state==='fall'||b.vehicle&&a.vehicle)continue;
          out.subVectors(b.position,p);
          const ahead=out.dot(dir),r2=out.lengthSq();
          const combined=(a.span+b.span)*.46+.33;
          if(ahead < -.1||ahead>46||r2-ahead*ahead>combined*combined)continue;
          if(!a.route.dock&&dir.dot(b.direction)<.5){yielding=(a.id>b.id?1:-1)*Math.min(5.64,combined*.61);continue}
          gap=Math.min(gap,ahead);
          limit=Math.min(limit,Math.max(0,b.speed+(ahead-8-a.speed*.52)*.96),Math.max(0,(ahead-6)*1.38));
        }
      }
      for(const b of forces){
        if(b.state==='fall'||b.position.distanceToSquared(p)>43**2)continue;
        if(!a.yield)stats.yielded++;
        yielding=4.7;limit=Math.min(limit,15);break;
      }
      const v=game.player?.vehicle;
      if(v&&v.flight?.nav!=='lane'&&v.position.distanceToSquared(p)<22**2){yielding=4;limit=Math.min(limit,17)}
    }
    a.limit=limit;a.gap=gap;a.yield=yielding;stats.decisions++;
  }
  function advance(a,dt){
    if(a.vehicle?.destroyed||a.vehicle?.health<=143)falling(a);
    if(a.state==='fall'){descend(a,dt);return}
    if(a.state==='landed'){
      if(clock>a.release)depart(a);
      return;
    }
    let r=a.route;
    if(a.arrival&&!berths.open(a.arrival,a)){
      if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
      a.claim=null;
      if(r.dock){
        freeDock(a);berths.abort(a,r);r=a.route;
        if(!a.next)a.next=follow(a);
      }else{
        a.next=berths.alternate(a,r.to,a.arrival)||follow(a);
      }
    }
    if(closed.size&&closed.has(r.id)){
      berths.cancel(a);
      if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
      a.claim=null;
      if(control.divert(a,dt))a.next=follow(a);
      return;
    }
    const physical=a.vehicle&&a.state==='cruise';
    if(physical){
      // Anchor the route cursor to the measured hull instead of integrating
      // a second, faster copy through the steering target.
      const v=a.vehicle;
      point(r,a.distance,p1,tangent);
      const advance=relative.subVectors(v.position,p1).dot(tangent);
      a.distance=Math.max(0,a.distance+advance);
      if(a.next&&r.length-a.distance<Math.max(.6,v.speed*.115))a.distance=r.length;
      a.position.copy(v.position);a.velocity.copy(v.velocity);
      if(a.nextCheck<clock){local.prepare(a,clock);a.nextCheck=clock+.047}
    }
    if(a.wait<clock){a.wait=clock+(a.range<400**2?.091:.38)+(a.id%17)*(a.range<400**2?.001:.011);decide(a)}
    if(a.state==='landed'||a.disabled)return;
    const accel=clamp(a.limit-a.speed,-dt*27,dt*11);
    a.speed=Math.max(0,a.speed+accel);
    if(!physical)a.distance+=a.speed*dt;
    if(a.distance>=r.length){
      if(r.dock){a.distance=r.length}
      else if(!a.next){
        if(r.routes.length){a.distance=r.length-.04;a.next=follow(a);a.speed=0}
        else a.disabled=true;
        return;
      }else{
        if(a.next.kind==='ramp')stats.tiers++;
        if(a.claim!=null&&claims.get(a.claim)===a)claims.delete(a.claim);
        a.claim=null;stats.merges++;
        a.distance-=r.length;a.route=a.next;a.next=follow(a);
        if(a.route.dock)join(a);else a.state='cruise';
      }
    }
    const old=a.heading,h=a.route;
    point(h,a.distance,a.position,a.direction);
    // Blend tangents over the last part of a curve and bank into a merge.
    if(a.next&&h.length-a.distance<18){
      point(a.next,4,p1,tangent);
      a.direction.lerp(tangent,.64*(1-clamp((h.length-a.distance)/18))).normalize();
    }
    const heading=Math.abs(a.direction.y)>.98&&a.state!=='cruise'
      ?(h.dock?.heading??a.heading):Math.atan2(a.direction.x,a.direction.z);
    a.heading+=angle(heading-old)*Math.min(1,dt*10);
    a.roll+=(clamp(-angle(heading-old),-.56,.56)-a.roll)*Math.min(1,dt*5);
    a.shift+=(a.yield-a.shift)*Math.min(1,dt*3);
    a.position.x-=a.direction.z*a.shift;a.position.z+=a.direction.x*a.shift;
    if(a.state==='approach'&&a.rank)a.position.y+=Math.min(24,a.rank*7.5);
    a.velocity.copy(a.direction).multiplyScalar(a.speed);
    if(a.vehicle){
      const v=a.vehicle;
      if(v.destroyed){falling(a);return}
      if(a.state==='approach'&&!a.rank&&!(h.clearUntil>clock)&&queues.get(h.dock.id)?.[0]===a){
        if(v.flight.mode!=='landing'&&!v.parked)v.flight.land(h.dock);
      }else{
        if(physical&&a.state==='cruise'){
          let requested=Math.min(a.speed,a.safeSpeed,v.spec.vmax);
          const look=Math.max(9,v.speed*.53,requested*requested/(2*v.spec.accel)+2);
          const d=a.distance+look;
          if(d>h.length&&a.next){
            point(a.next,d-h.length,a.goal,tangent);
            const turn=1-clamp(tangent.dot(a.direction));
            if(turn>.21)requested=Math.min(requested,Math.sqrt(Math.max(22,v.spec.accel*(h.length-a.distance+6)/turn)));
          }else point(h,d,a.goal);
          a.goal.x-=a.direction.z*a.shift;a.goal.z+=a.direction.x*a.shift;
          a.goal.y+=a.shelf;
          v.flight.goTo(a.goal,local.protect(a,a.goal,requested));
          a.position.copy(v.position);a.velocity.copy(v.velocity);
        }else{
          a.goal.copy(a.position).addScaledVector(a.direction,a.state==='approach'?0:Math.max(7,a.speed*.47));
          v.flight.goTo(a.goal,a.state==='approach'?Math.max(4,a.speed):a.speed);
        }
      }
    }
  }
  function intercept(target,slot=0){
    const a={position:target.clone(),velocity:new T.Vector3(),direction:new T.Vector3(),goal:new T.Vector3(),
      heading:0,slot,state:'pursue',span:spans.interceptor,type:'interceptor',speed:0,health:100,scale:1.17,roll:0,tint,heat:0};
    a.position.x+=(slot%2?1:-1)*(8+slot*2);
    a.position.y+=9+slot*3;a.position.z-=12+slot*3;
    if(native){
      a.vehicle=aircraft('interceptor',{position:a.position.toArray(),heading:0,airborne:true,speed:6});
      if(a.vehicle?.lights)a.vehicle.lights.siren=true;
    }
    forces.push(a);return a;
  }
  function dismiss(a){
    const i=forces.indexOf(a);if(i<0)return;
    if(a.vehicle&&a.vehicle!==game.player?.vehicle&&!a.vehicle.playerControlled)retire(a.vehicle);
    forces.splice(i,1);
  }
  function chase(a,dt){
    if(a.vehicle?.destroyed||a.vehicle?.health<=143||a.health<=0)falling(a);
    if(a.state==='fall'){descend(a,dt);return}
    const v=api.air.target&&api.lead||game.player?.vehicle,t=api.air.target||game.meridian?.attention||game.player?.position;
    if(!t)return;
    const offset=a.slot%2?1:-1,h=api.air.heading??v?.heading??game.player?.heading??0;
    // Leave the pilot's turning circle clear during an automated diversion.
    // Ease the escort spacing back in after the climb to the new corridor.
    const diverting=v?.flight?.nav==='lane'&&closed.has(v.flight.edgeId);
    a.clearance=diverting?1:Math.max(0,(a.clearance||0)-dt*.36);
    const dist=v||t.y>12?11:7;
    const x=offset*(5.8+2*a.slot+6*a.clearance),z=-dist-a.slot*5.2-10*a.clearance;
    const desired=a.goal.set(t.x+Math.cos(h)*x+Math.sin(h)*z,Math.max(8,t.y+3.3+a.slot*2.1+Math.sin(clock*1.24+a.slot)*.91+13*a.clearance),
      t.z-Math.sin(h)*x+Math.cos(h)*z);
    for(const b of forces){
      if(b===a)continue;
      out.subVectors(a.position,b.position);
      const r=out.lengthSq();if(r<69)desired.addScaledVector(out,clamp((69-r)/24,0,2));
    }
    // Predict closest approach to nearby commuters in a bounded neighbourhood.
    const k=key(a.position);
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++){
      const cell=cells.get(k+x*65536+z*128+y);if(!cell)continue;
      for(const b of cell){
        if(b.state==='fall')continue;
        out.subVectors(a.position,b.vehicle?.position||b.position);
        if(out.lengthSq()>39**2)continue;
        p2.subVectors(a.velocity,b.vehicle?.velocity||b.velocity);
        const soon=clamp(-out.dot(p2)/(p2.lengthSq()+.01),0,.86);
        out.addScaledVector(p2,soon);
        const radius=(a.span+b.span)*.5+1.48,d=out.length();
        if(d>=radius)continue;
        if(d>.05)desired.addScaledVector(out,(radius-d)*1.33/d);
        desired.y+=(radius-d)*.68;stats.avoided++;
      }
    }
    if(a.vehicle){
      if(a.vehicle.playerControlled){a.disabled=true;return}
      const requested=clamp(a.position.distanceTo(desired)*1.8+(v?.speed||0),9,90);
      // The pursuit spring may span an occupied flight tier. Keep the hull
      // above or below conflicting commuters until their paths separate.
      // On a tight turn the two rear quarter targets exchange sides. Stack
      // the outside escort above the leader before their headings cross.
      if(v&&!api.air.target)for(const b of forces){
        if(b===a||b.slot>=a.slot||b.state==='fall')continue;
        const d=a.position.distanceToSquared(b.position);
        if(d<36**2)desired.y=Math.max(desired.y,b.position.y+9*clamp((36-Math.sqrt(d))/14));
      }
      a.vehicle.flight?.goTo?.(desired,local.protect(a,desired,requested));
      a.position.copy(a.vehicle.position);a.heading=a.vehicle.heading;
      a.speed=a.vehicle.speed;a.direction.set(Math.sin(a.heading),0,Math.cos(a.heading));a.velocity.copy(a.vehicle.velocity);
    }else{
      p1.subVectors(desired,a.position).multiplyScalar(1.61);
      if(v)p1.add(v.velocity);
      p1.clampLength(0,92);a.velocity.lerp(p1,Math.min(1,dt*3));
      a.position.addScaledVector(a.velocity,dt);a.speed=a.velocity.length();
      p2.subVectors(t,a.position).normalize();a.direction.copy(p2);
      const dh=angle(Math.atan2(p2.x,p2.z)-a.heading);
      a.roll+=(clamp(-dh,-.58,.58)-a.roll)*Math.min(1,dt*4.6);
      a.heading+=dh*Math.min(1,dt*5);
    }
  }
  function render(a){
    if(a.vehicle)return;
    const p=a.position,dist=game.camera.position.distanceToSquared(p);
    if(dist>2400**2||dist>68**2&&relative.subVectors(p,game.camera.position).dot(view)<-14)return;
    const urgent=a.type==='interceptor';
    const high=urgent||dist<114**2;
    const batch=urgent?pursuit:!high?far:a.type==='hauler'||a.type==='air_bus'?cargo:near;
    // Powered lift changes altitude without pitching the entire hull
    // vertical on the last approach segment or the first departure leg.
    const pitch=a.state==='landed'?0:a.state==='approach'||a.state==='depart'
      ?clamp(-a.direction.y*.088,-.08,.08):-Math.asin(clamp(a.direction.y,-1,1));
    rot.setFromEuler(euler.set(pitch,a.heading,a.roll,'YXZ'));
    scale.set(a.scale,a.scale,a.scale*(a.type==='air_bus'?1.57:1));
    batch.add(matrix.compose(p,rot,scale),a.tint,urgent&&Math.sin(clock*11)>0?alert:tint);
    if(!urgent&&strobes.count<96&&(clock*(.84+(a.id%17)*.019)+a.id*.618034)%1<.049){
      out.set(0,1.04*a.scale,-.52*a.scale).applyQuaternion(rot).add(p);
      scale.setScalar(clamp(Math.sqrt(dist)*.00076,.044,.69));
      strobes.setMatrixAt(strobes.count++,matrix.compose(out,rot,scale));
    }
    if(dist<46**2&&game.render.heat?.emit&&a.state!=='landed'){
      out.set(0,0,-2.18).applyQuaternion(rot).add(p);
      game.render.heat.emit({position:out,direction:p1.set(0,-.1,-1).applyQuaternion(rot),radius:.39,length:2.47,strength:.38});
    }
  }
  let tick=0;
  function update(dt){
    clock+=dt;tick++;control.update();berths.refresh(clock);
    const camera=game.camera.position;
    game.camera.getWorldDirection(view);
    strobes.count=0;
    if(!seeded)seedLocalFlows(camera);
    for(let i=wrecks.length-1;i>=0;i--){
      const w=wrecks[i];
      if(clock<w.until&&camera.distanceToSquared(w.vehicle.position)<274**2)continue;
      retire(w.vehicle);wrecks.splice(i,1);
    }
    if(through.length&&agents.length<cap)for(let n=0;n<20&&agents.length<cap;n++){
      if(nearFlows.length){
        const initial=nearFlows.pop();spawn(initial.r,initial.d);continue;
      }
      let lane=through[Math.floor(rng()*through.length)];
      if(n%3!==0)for(let j=0;j<9;j++){
        const test=through[Math.floor(rng()*through.length)];
        if(point(test,test.length*.5,p1).distanceToSquared(camera)<920**2){lane=test;break}
      }
      const d=rng()*lane.length;
      if(lane.flow.some(a=>Math.abs(a.distance-d)<31))continue;
      spawn(lane,d);
    }
    if(clock>=scan){scan=clock+.097;index()}
    if(clock>=refresh){quota=1;refresh=clock+.33}
    if(native)local.rebuild(agents);
    let active=local.live.length;
    for(let i=agents.length-1;i>=0;i--){
      const a=agents[i];
      a.range=a.position.distanceToSquared(camera);
      if(a.vehicle){
        if(a.vehicle===game.player?.vehicle||a.vehicle.playerControlled){a.vehicle=null;a.disabled=true}
        else if(a.range>135**2&&a.state!=='fall'){
          retire(a.vehicle);a.vehicle=null;active--;
        }
      }
      if(a.disabled){release(a);agents[i]=agents.at(-1);agents.pop();continue}
      if(native&&quota&&a.range<93**2&&active<7&&!a.vehicle&&a.state==='cruise'&&api.stream?.available?.(a.type)!==false&&local.clear(a)){
        quota--;active++;local.live.push(a);a.nextCheck=0;
        a.vehicle=aircraft(a.type,{position:a.position.toArray(),airborne:true,heading:a.heading,speed:a.speed});
      }
      if(a.range>410**2&&a.state==='cruise'){
        a.lift+=dt;
        if((i+tick)%5===0||a.lift>.105){advance(a,a.lift);a.lift=0}
      }else{advance(a,dt+a.lift);a.lift=0}
      render(a);
    }
    for(let i=forces.length-1;i>=0;i--){
      const a=forces[i];chase(a,dt);
      if(a.disabled)dismiss(a);else render(a);
    }
    near.finish();cargo.finish();far.finish();pursuit.finish();
    strobes.visible=strobes.count>0;if(strobes.visible)strobes.instanceMatrix.needsUpdate=true;
  }
  function hit(origin,dir,max){
    let best=max,target;
    for(const group of [forces,agents])for(const a of group){
      if(a.state==='fall'||a.vehicle||a.position.distanceToSquared(origin)>max*max)continue;
      p1.subVectors(a.position,origin);
      const d=p1.dot(dir);
      if(d<0||d>best||p1.lengthSq()-d*d>1.85*a.scale*a.scale)continue;
      best=d;target=a;
    }
    return target&&{point:origin.clone().addScaledVector(dir,best),normal:dir.clone().negate(),tag:'flyer',entity:target};
  }
  return {agents,forces,wrecks,routes,through,queues,stats,closed,berths,gates,detour,spawn,sendToPad,closeAt,intercept,dismiss,falling,hit,update,point,target:null,heading:null};
}
