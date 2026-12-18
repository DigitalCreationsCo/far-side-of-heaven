import * as T from 'three';
import {Grid,clamp} from './common.js';

// Sparse approach samples built once. Closing the district only examines
// nearby segments, never runs a city-wide graph search per craft.
export function diversions(game,routes,through,closed,stats,point,local){
  const grid=new Grid(120),centres=new Grid(160);
  const q=new T.Vector3(),axis=new T.Vector3(),tmp=new T.Vector3();
  for(const r of through){
    r.centre=point(r,r.length*.5,new T.Vector3());centres.add(r.centre,r);
    for(let i=1;i<r.points.length;i++){
      const p=r.points[i-1],end=r.points[i],l=r.lengths[i]-r.lengths[i-1];
      if(l<.01)continue;
      const x=(end[0]-p[0])/l,y=(end[1]-p[1])/l,z=(end[2]-p[2])/l;
      const item={p,l,x,y,z,d:r.lengths[i-1],r};
      for(let d=0;d<l;d+=85)grid.add(q.set(p[0]+x*d,p[1]+y*d,p[2]+z*d),item);
    }
  }
  const gates=[],scores=[],order=[],cache=new WeakMap();
  let revision=0,plans=0,lastVehicle=null;
  const last=new T.Vector3();
  function closeAt(p,active){
    closed.clear();gates.length=0;revision++;lastVehicle=null;
    if(active){
      const f=game.player?.vehicle?.flight;
      const nearest=centres.near(p,300);
      order.length=scores.length=0;
      // On a long corridor its centre can be outside this neighbourhood.
      const current=routes[f?.edgeId];
      if(current?.kind==='corridor'){order.push(current);scores.push(-1)}
      for(const r of nearest.length>=9?nearest:through){
        if(r===current)continue;
        const score=r.centre.distanceToSquared(p);
        if(order.length===9&&score>=scores[8])continue;
        let i=Math.min(8,order.length);
        while(i>0&&score<scores[i-1]){if(i<9){scores[i]=scores[i-1];order[i]=order[i-1]}i--}
        scores[i]=score;order[i]=r;
      }
      for(const e of order){
        if(!e)continue;
        closed.add(e.id);
        let d=e.length*.5;
        if(e.id===f?.edgeId){
          const v=game.player.vehicle,stop=16+v.speed*v.speed/(2.8*v.spec.accel);
          // Keep the rising wall outside the pilot's current stopping arc.
          d=f.distance+stop<e.length-2?Math.max(d,f.distance+stop):Math.max(0,f.distance-17);
        }
        const normal=new T.Vector3(),position=point(e,d,new T.Vector3(),normal);
        // City places opposing centrelines at +/- 0.248 of the entire
        // corridor width. A full-width panel would seal the open return lane.
        const width=(e.width||16)*.49*Math.min(1,d/23,(e.length-d)/23);
        gates.push({id:e.id,position,normal,width:Math.max(3.5,width),height:11.8,distance:d});
      }
    }
    stats.closed=closed.size;game.events.emit('air:closed',{edges:[...closed]});
  }
  function plan(p,r,c){
    let best=Infinity;
    for(const segment of grid.near(p,220)){
      const {p:o,l,x,y,z,d,r:e}=segment;
      if(closed.has(e.id))continue;
      const projection=clamp(x*(p.x-o[0])+y*(p.y-o[1])+z*(p.z-o[2]),0,l);
      const m=clamp(d+projection,4,e.length-6);
      const d2=point(e,m,q).distanceToSquared(p);
      if(d2>=best)continue;
      best=d2;c.edge=e;c.distance=m;c.exit.copy(q);
    }
    if(!c.edge)return;
    // Automated pilots and commuters approach the exit at distinct heights.
    // Crowd traffic always yields to a pilot below it before descending.
    c.high=Math.max(c.exit.y,p.y)+(c.pilot?13.5:23.5);c.lift.copy(p);c.lift.y=c.high;
    c.phase=1;
  }
  function steer(owner,p,speed,r){
    let c=cache.get(owner);
    if(!c||c.revision!==revision||c.id!==r.id||c.serial!==owner.id){
      c={goal:p.clone(),exit:new T.Vector3(),lift:new T.Vector3(),revision,id:r.id,serial:owner.id,pilot:owner===game.player?.vehicle,phase:0,speed:0,rejoin:false};
      cache.set(owner,c);
    }
    if(c.phase===0){
      c.goal.copy(p);c.speed=0;
      if(speed<=.78&&plans<2){plans++;plan(p,r,c)}
      if(!c.phase)return c;
    }
    if(c.phase===1){
      c.goal.copy(c.lift);c.speed=0;
      if(p.y>c.high-.98)c.phase=2;
    }
    if(c.phase===2){
      c.goal.copy(c.exit);c.goal.y=c.high;
      const d=Math.hypot(p.x-c.exit.x,p.z-c.exit.z);
      c.speed=Math.min(19,d*1.2,Math.sqrt(9*d));
      if(d<1.25&&speed<2.2)c.phase=3;
    }
    if(c.phase===3){
      c.goal.copy(c.exit);c.speed=1;
      if(p.distanceToSquared(c.exit)<2.25){if(!c.rejoin)stats.diverted++;c.rejoin=true}
    }
    return c;
  }
  function detour(v){
    const id=v.flight.edgeId;
    return closed.has(id)?steer(v,v.position,v.speed,routes[id]):null;
  }
  function divert(a,dt){
    const v=a.vehicle,p=a.position;
    if(v){p.copy(v.position);a.speed=v.speed}
    const c=steer(a,p,a.speed,a.route);
    if(c.rejoin){
      a.route=c.edge;a.distance=c.distance;a.next=null;a.wait=0;a.shift=a.yield=a.passUntil=a.shelf=0;
      point(a.route,a.distance,p,a.direction);a.heading=Math.atan2(a.direction.x,a.direction.z);
      return true;
    }
    if(v){
      axis.subVectors(c.goal,p);axis.y=0;
      if(axis.lengthSq()>1)a.direction.copy(axis.normalize());
      a.velocity.copy(v.velocity);a.heading=v.heading;
      v.flight.goTo(c.goal,local.protect(a,c.goal,c.speed));
      return false;
    }
    a.speed+=clamp(c.speed-a.speed,-18*dt,12*dt);
    if(!c.phase){p.addScaledVector(a.direction,dt*a.speed);return false}
    axis.subVectors(c.goal,p);const h=axis.y;axis.y=0;
    if(axis.lengthSq()>.01){const step=Math.min(axis.length(),dt*a.speed);axis.normalize();p.addScaledVector(axis,step);a.heading=Math.atan2(axis.x,axis.z);a.direction.copy(axis)}
    p.y+=clamp(h,-12*dt,12*dt);
    return false;
  }
  function update(){
    plans=0;
    const v=game.player?.vehicle;
    if(!closed.size||!v){lastVehicle=null;return}
    if(v===lastVehicle&&v.flight?.nav==='manual'&&last.distanceToSquared(v.position)<60**2){
      for(const gate of gates){
        const n=gate.normal,centre=gate.position;
        const from=q.subVectors(last,centre).dot(n),to=tmp.subVectors(v.position,centre).dot(n);
        // Count the arrival at the plane once, including exact centre hits.
        if(from===0||from*to>0||Math.abs(from-to)<1e-5)continue;
        q.lerp(tmp,from/(from-to));
        if(Math.abs(q.y)>gate.height*.5||Math.abs(q.x*n.z-q.z*n.x)>gate.width*.5)continue;
        stats.violations++;game.meridian?.report('airspace',1,true);
        game.events.emit('air:violation',{edge:gate.id,vehicle:v});break;
      }
    }
    last.copy(v.position);lastVehicle=v;
  }
  return {detour,divert,update,closeAt,gates};
}
