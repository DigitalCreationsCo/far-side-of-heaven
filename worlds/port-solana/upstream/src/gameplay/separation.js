import {clamp} from './common.js';

// The full flight integrator runs at a different cadence from the strategic
// route solver. Use real hulls and velocities for the short-range controller.
// The player's cruise pilot takes the upper passing slot, commuters dip below.
const horizontal=(v,x,z)=>v.x*x+v.z*z;
export function localAirspace(game,stats){
  const live=[];
  const radius=v=>Math.hypot(v.boxHalf?.x||2,v.boxHalf?.z||3);
  function rebuild(agents){
    live.length=0;
    for(const a of agents)if(a.vehicle&&!a.disabled&&a.state!=='fall')live.push(a);
  }
  function conflict(a,v,entering){
    const p=a.position,q=v.position,dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y;
    if(Math.abs(dy)>11||dx*dx+dz*dz>170**2)return false;
    const r=radius(v)+a.span*.69+2.9;
    if(Math.abs(dy)<5.6&&dx*dx+dz*dz<r*r)return true;
    const u=v.velocity,ax=u.x-a.velocity.x,az=u.z-a.velocity.z;
    const t=clamp(-(dx*ax+dz*az)/(ax*ax+az*az+.001),0,entering?2.2:1.45);
    return Math.abs(dy+(u.y-a.velocity.y)*t)<5.6&&(dx+t*ax)**2+(dz+t*az)**2<r*r;
  }
  function clear(a,entering=false){
    const pilot=game.player?.vehicle;
    if(pilot&&conflict(a,pilot,true))return false;
    if(!entering)for(const b of live)if(b!==a&&b.vehicle&&conflict(a,b.vehicle,false))return false;
    return true;
  }
  function protect(a,goal,speed){
    const v=a.vehicle,p=v.position,u=v.velocity;
    // A climbing Interceptor can travel 12 m vertically while braking.
    // Account for this before entering a commuter's altitude band.
    const pursuit=a.state==='pursue',verticalStop=pursuit?u.y*u.y/44:0;
    let lower=-Infinity,upper=Infinity;
    for(let i=-1;i<live.length;i++){
      const b=live[i],w=i<0?game.player?.vehicle:b.vehicle;
      if(!w||w===v||w.destroyed)continue;
      const q=w.position,dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y,d2=dx*dx+dz*dz;
      if(d2>135**2||Math.abs(dy)>21+verticalStop)continue;
      const vx=w.velocity.x-u.x,vz=w.velocity.z-u.z;
      const t=clamp(-(dx*vx+dz*vz)/(vx*vx+vz*vz+.01),0,1.38);
      const space=radius(v)+radius(w)+(pursuit?6.5:3.5);
      const near=(dx+t*vx)**2+(dz+t*vz)**2;
      if(near>space**2)continue;
      const sep=Math.max(w.height,v.height)+(pursuit?5.5:2.5);
      const wy=q.y+clamp(w.velocity.y*.33,-5,5);
      // Preserve the current vertical order until the rear of the other
      // craft clears. Never merge laterally and change shelves at once.
      if(Math.abs(dy)>1.15){
        if(dy>0)upper=Math.min(upper,Math.min(q.y,wy)-sep);
        else lower=Math.max(lower,Math.max(q.y,wy)+sep);
      }else if(!b||a.id>b.id){
        upper=Math.min(upper,q.y-sep-1.8);
      }else lower=Math.max(lower,q.y+sep*.64);
      const along=dx*a.direction.x+dz*a.direction.z;
      if(along>0&&Math.abs(dy)<sep&&near<(space-2)**2){
        const lead=horizontal(w.velocity,a.direction.x,a.direction.z);
        speed=Math.min(speed,Math.max(0,lead+(along-space-2)*.83));
      }
    }
    if(lower<=upper)goal.y=clamp(goal.y,lower,upper);
    else goal.y=Math.abs(p.y-lower)<Math.abs(p.y-upper)?lower:upper;
    return speed;
  }
  function prepare(a,clock){
    const v=a.vehicle,p=v.position,dir=a.direction;
    let limit=Infinity,pass=a.passUntil>clock,need=0;
    const fx=dir.x,fz=dir.z;
    for(let i=-1;i<live.length;i++){
      const b=live[i],u=i<0?game.player?.vehicle:b.vehicle;
      if(!u||u===v||u.destroyed)continue;
      const dx=u.position.x-p.x,dz=u.position.z-p.z,dy=u.position.y-p.y;
      const d2=dx*dx+dz*dz;if(d2>165**2||Math.abs(dy)>15)continue;
      const forward=dx*fx+dz*fz,lateral=dz*fx-dx*fz;
      const vel=u.velocity,velX=vel.x-v.velocity.x,velZ=vel.z-v.velocity.z;
      const time=clamp(-(dx*velX+dz*velZ)/(velX*velX+velZ*velZ+.0001),0,2.45);
      const closest=(dx+velX*time)**2+(dz+velZ*time)**2;
      const space=radius(v)+radius(u)+1.36;
      const same=b?(a.route===b.route||a.next===b.route||a.route===b.next):a.route.id===u.flight?.edgeId||a.next?.id===u.flight?.edgeId;
      const along=horizontal(vel,fx,fz);
      const parallel=same||along>.69*u.speed&&Math.abs(lateral)<space*.88;
      const passingRoom=!a.route.dock&&a.route.kind==='corridor'&&a.route.tier>=40&&v.flight.agl>13;
      if(parallel&&forward>0&&Math.abs(lateral)<space&&forward<135){
        // Start the pass early, then wait for vertical clearance before
        // taking up speed. A passing craft must finish clearing the leader.
        const gap=space+Math.max(9,v.speed*.97);
        const canPass=passingRoom&&!b?.passing&&a.route.length-a.distance>58&&
          a.route.speed*a.factor>along+3.25&&forward>space+10&&forward<gap+32;
        if(canPass||a.passing&&forward<gap+18&&!b?.passing)pass=true;
        if(Math.abs(dy)<Math.max(v.height,u.height)+1.65){
          limit=Math.min(limit,Math.max(0,along+.74*(forward-gap)),
            Math.sqrt(Math.max(0,along*along+1.7*v.spec.accel*(forward-space-3.1))));
        }
      }
      if(closest>space*space||Math.abs(dy+(vel.y-v.velocity.y)*time)>5.9)continue;
      const giveWay=!b||b.state!=='cruise'||a.id>b.id;
      if(!parallel&&b&&b.passing&&!giveWay&&pass&&time<2.1){
        pass=false;a.passUntil=0;need=3.75;
      }
      if(!parallel&&giveWay&&a.route.kind!=='corridor'&&forward>0){
        limit=Math.min(limit,Math.max(0,(forward-space-3)*.64));
      }
      if(!parallel&&passingRoom&&giveWay){
        pass=true;
        if(time<1.65&&Math.abs(dy)<5.5&&forward>0)limit=Math.min(limit,Math.max(0,(forward-space)*.63));
      }
      if(b&&b.route.kind!=='corridor'&&a.route.kind==='corridor'&&Math.abs(dy)<8&&closest<space**2){
        if(b.vehicle.velocity.y<0){need=6.5;pass=false;a.passUntil=0}
        else pass=true;
      }
      if(d2<(space+4)**2&&Math.abs(dy)<4.6&&passingRoom){
        if(giveWay)pass=true;
        else if(!pass)need=3.65;
      }
    }
    if(pass&&!a.passing)stats.overtakes++;
    if(limit<v.speed-.15)stats.braking++;
    if(pass&&a.passUntil<=clock)a.passUntil=clock+3.8;
    a.passing=pass;a.shelf=pass?-7.7:need;a.safeSpeed=limit;
  }
  // A virtual commuter approaching a pilot in the same corridor sees them
  // as a moving leader, including through a merge onto the pilot's next edge.
  function pilotLimit(a,limit,desired){
    const v=game.player?.vehicle,f=v?.flight;if(!v||!f||f.nav!=='lane')return limit;
    let gap=Infinity;
    if(f.edgeId===a.route.id)gap=f.distance-a.distance;
    else if(f.edgeId===a.next?.id)gap=a.route.length-a.distance+f.distance;
    else if(f.nextEdgeId===a.route.id)gap=f.distance-f.edge.length-a.distance;
    if(gap>0&&gap<desired+50&&Math.abs(v.position.y-a.position.y)<5.5){
      stats.pilotLeads++;return Math.min(limit,Math.max(0,v.speed+.76*(gap-desired)));
    }
    return limit;
  }
  return {live,rebuild,clear,prepare,protect,pilotLimit};
}
