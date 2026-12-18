import {isLaunchPad} from './common.js';

// A parked vehicle keeps the berth after its pilot leaves. Resolve flying
// intent and the actual footprint separately: manual parking and an aborted
// final approach may have no current flight.pad at all.
const cell=(x,z)=>Math.floor(x/48)*65536+Math.floor(z/48);
export function padTraffic(game,pads,routes,closed,queues,stats){
  const cells=new Map(),blocked=[],byId=new Map(),outgoing=[],access=[];
  for(const r of routes){
    if(r.kind==='queue'||r.dock||!(r.length>.1))continue;
    (outgoing[r.from]??=[]).push(r);
  }
  for(const pad of pads){
    const r=routes[pad.inbound];
    if(!r?.dock||r.launch||isLaunchPad(pad))continue;
    byId.set(pad.id,r);(access[r.from]??=[]).push(r);
    const w=(pad.radius||7)+6;
    for(let i=Math.floor((pad.x-w)/48);i<=Math.floor((pad.x+w)/48);i++)
    for(let j=Math.floor((pad.z-w)/48);j<=Math.floor((pad.z+w)/48);j++){
      const key=i*65536+j;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(r);
    }
  }
  function mark(r,v){
    if(!r||r.blocked||r.resident?.vehicle===v&&!v.playerControlled&&v!==game.player?.vehicle)return;
    blocked.push(r);r.blocked=true;
  }
  function inspect(v){
    const f=v.flight,p=v.position;
    if(f?.nav==='land'||f?.mode==='landing'&&f.pad)mark(byId.get(f.pad?.id??f.padId),v);
    if(!p)return;
    const nearby=cells.get(cell(p.x,p.z));
    if(!nearby)return;
    for(const r of nearby){
      const pad=r.dock,h=p.y-pad.y;
      if(h< -2||h>5.8)continue;
      const radius=(pad.radius||7)+Math.min(6,(v.spec?.l||4)*.5);
      if((p.x-pad.x)**2+(p.z-pad.z)**2<=radius*radius)mark(r,v);
    }
  }
  let clock=0;
  function refresh(now){
    clock=now;
    for(const r of blocked)r.blocked=false;
    blocked.length=0;
    if(game.vehicles?.list)for(const v of game.vehicles.list)inspect(v);
    if(game.player?.vehicle)inspect(game.player.vehicle);
  }
  function open(r,a){
    if(!r?.dock||r.launch||r.blocked||closed.has(r.id)||r.clearUntil>clock)return false;
    if(r.resident&&r.resident!==a)return false;
    const departing=r.departing;
    if(departing){
      const p=departing.vehicle?.position||departing.position,q=r.dock;
      if(departing.id===r.departureId&&!departing.disabled&&Math.abs(p.y-q.y)<5.8&&
         (p.x-q.x)**2+(p.z-q.z)**2<((q.radius||7)+departing.span*.5)**2)return false;
      r.departing=null;
    }
    const head=queues.get(r.dock.id)?.[0];
    return !head||head===a;
  }
  function cancel(a){
    if(a.arrival?.resident===a)a.arrival.resident=null;
    a.arrival=null;a.via=null;
  }
  function reserve(a,r){
    if(!open(r,a))return false;
    if(a.arrival!==r)cancel(a);
    a.arrival=r;r.resident=a;return true;
  }
  // Search the live directed network only when a reservation is displaced.
  // The closest reachable free site wins. Reconstruct the path backwards
  // so follow() consumes a single edge at each successive junction.
  const seen=new Uint32Array(Math.max(outgoing.length,access.length)+1),parent=[],nodes=[];
  let generation=0;
  function alternate(a,from,excluded){
    cancel(a);
    const pad=excluded.dock;
    generation++;nodes.length=0;nodes.push(from);seen[from]=generation;
    let best=null,score=Infinity;
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i];
      if(access[n])for(const r of access[n]){
        if(r===excluded||!open(r,a))continue;
        const q=r.dock,d=(q.x-pad.x)**2+(q.y-pad.y)**2+(q.z-pad.z)**2;
        if(d<score){best=r;score=d}
      }
      if(outgoing[n])for(const e of outgoing[n]){
        if(seen[e.to]===generation||closed.has(e.id))continue;
        parent[e.to]=e;seen[e.to]=generation;nodes.push(e.to);
      }
    }
    if(!best||!reserve(a,best))return;
    const via=a.via=[best];
    for(let n=best.from;n!==from;){
      const e=parent[n];via.push(e);n=e.from;
    }
    stats.padDiversions++;
    return via.pop();
  }
  // Pull up into the original approach corridor. Rejoining its real entry
  // node avoids teleporting to the next airfield or cutting through a tower.
  function abort(a,r){
    const p=a.vehicle?.position||a.position,pad=r.dock,entry=r.points[0];
    const points=[[p.x,p.y,p.z]],lengths=[0];
    function add(x,y,z){
      const q=points.at(-1),d=Math.hypot(x-q[0],y-q[1],z-q[2]);
      if(d<.05)return;
      points.push([x,y,z]);lengths.push(lengths.at(-1)+d);
    }
    const last=r.points.at(-2),turn=r.points.at(-3)||entry;
    if(Math.hypot(p.x-pad.x,p.z-pad.z)<(pad.radius||7)+8){
      const dx=turn[0]-pad.x,dz=turn[2]-pad.z;
      const inv=1/(Math.hypot(dx,dz)||1);
      add(p.x+dx*inv*9,Math.max(p.y+4,last[1]),p.z+dz*inv*9);
      add(...turn);
    }
    add(...entry);
    if(points.length===1)add(p.x,p.y+1,p.z);
    const r0={id:-a.id,kind:'goAround',points,lengths,length:lengths.at(-1),speed:22,
      from:r.to,to:r.from,routes:outgoing[r.from]||[],docks:[],flow:[]};
    a.route=r0;a.distance=0;a.speed=Math.max(3,Math.min(a.speed,14));
    a.rank=0;a.wait=0;a.yield=a.shift=0;a.state='depart';
    if(a.vehicle){
      a.vehicle.flight.takeoff?.(9);
      const [x,y,z]=points[1];a.vehicle.flight.goTo?.(a.goal.set(x,y,z),14);
    }
    a.next=alternate(a,r.from,r);
    stats.padAborts++;
  }
  return {open,reserve,cancel,abort,alternate,refresh,byId};
}
