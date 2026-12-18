import * as T from 'three';
import {edgePoint} from '../world/city/layout.js';

// A short round trip between neighbouring blocks. Use the cycleway towards
// the mail pads, the outer shoulder of the shared pod strip on the way back.
// The surveyed track ends double as the two stop lines at each junction.
function circuit(blocks){
  const legs=[];
  let length=0,prev;
  function add(p,limit=2.75,stop=null){
    if(prev){
      const x=p.x-prev.x,z=p.z-prev.z,d=Math.hypot(x,z);
      if(d<.001)return;
      legs.push({a:prev,b:p,start:length,d,yaw:Math.atan2(x,z),limit,stop});
      length+=d;
    }
    prev=p;
  }
  function at(b,d,offset){
    const p=edgePoint(b.e,d,offset);p.y+=.045;return p;
  }
  function turn(b,dir){
    const r=(b.pod-b.bike)*.5,c=b.bike+r,d=dir===1?b.hi:b.lo;
    for(let j=1;j<=6;j++){
      const t=Math.PI*j/6;
      add(at(b,d+dir*r*Math.sin(t),c-dir*r*Math.cos(t)),1.23);
    }
  }
  const first=blocks[0],last=blocks.at(-1);
  for(const b of blocks){
    const {e,pad,station:d,bike}=b;
    add(at(b,b.lo,bike));
    // Dock nose first at the kerb. Keep both axles on the level strip,
    // including the outside tyre as the courier pivots to leave.
    const side=Math.max(-e.width*.5+.56,b.offset+pad.radius+.4);
    add(at(b,d-3.1,bike));
    add(at(b,d-1.48,bike-.47),1.47);
    add(at(b,d-.55,side+.78),1.19);
    add(at(b,d,side),.96,{pad});
    add(at(b,d+.54,side+.78),.91);
    add(at(b,d+1.4,bike-.46),1.19);
    add(at(b,d+2.25,bike),1.38);
    add(at(b,b.hi,bike),2.75,b===last?null:{node:e.to,edge:e.id});
  }
  turn(last,1);
  for(let i=blocks.length-1;i>=0;i--){
    const b=blocks[i];
    if(b!==last)add(at(b,b.hi,b.pod));
    add(at(b,b.lo,b.pod),2.75,b===first?null:{node:b.e.from,edge:b.e.id});
  }
  turn(first,-1);
  return {legs,length};
}

function routes(city){
  const chains=[],end=new Map();
  for(const track of city.podLanes){
    const e=city.roads.edges[track.edgeId];
    if(!e.cycleway)continue;
    const o=edgePoint(e,0),station=(x,z)=>(x-o.x)*o.dx+(z-o.z)*o.dz;
    const pad=city.deliveryPads.find(p=>p.edgeId===e.id&&(p.z-o.z)*o.dx-(p.x-o.x)*o.dz<0);
    if(!pad)continue;
    const a=track.points[0],b=track.points.at(-1);
    const key=e.name+'/',chain=end.get(key+e.from)??[];
    if(!chain.length)chains.push(chain);
    chain.push({e,pad,station:station(pad.x,pad.z),offset:(pad.z-o.z)*o.dx-(pad.x-o.x)*o.dz,
      bike:e.cycleway.offset,pod:track.offset-track.width*.34,lo:station(a[0],a[2]),hi:station(b[0],b[2])});
    end.set(key+e.to,chain);
  }
  const loops=[];
  for(const chain of chains){
    if(chain.length<2)continue;
    for(let i=0;i<chain.length;){
      const group=chain.slice(i,i+(chain.length-i===3?3:2));i+=group.length;
      const fleet=city.deliveryBots.filter(b=>group.some(v=>v.e.id===b.edgeId));
      if(fleet.length)loops.push({...circuit(group),fleet});
    }
  }
  return loops;
}

// City already owns the courier models, material, shadows and instance
// storage. Pack nearby couriers into those same buffers after tile culling.
// Recompute the bounds because a courier can leave its original tile.
function bindInstances(game,bots,batches){
  const matrix=new T.Matrix4(),near=[];
  batches.sort((a,b)=>b.count-a.count);
  for(const m of batches){
    const s=m.geometry.attributes.schedule;
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix);
      const a=matrix.elements;
      const bot=bots.find(b=>Math.abs(b.source.position[0]-a[12])<.01&&Math.abs(b.source.position[2]-a[14])<.01);
      if(bot){bot.phase=s.getX(i);bot.id=s.getY(i)}
    }
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    s.setUsage(T.DynamicDrawUsage);
  }
  function draw(){
    near.length=0;
    const eye=game.camera.position,r=game.render.quality==='low'?63:84;
    for(const b of bots)if(b.position.distanceToSquared(eye)<r*r)near.push(b);
    let cursor=0;
    for(const m of batches){
      m.count=Math.min(near.length-cursor,m.instanceMatrix.count);
      m.visible=m.count>0;
      if(!m.visible)continue;
      const s=m.geometry.attributes.schedule;
      for(let i=0;i<m.count;i++){
        const b=near[cursor++];
        matrix.makeRotationY(b.source.heading).setPosition(b.position);
        m.setMatrixAt(i,matrix);s.setXY(i,b.phase,b.id);
      }
      s.needsUpdate=m.instanceMatrix.needsUpdate=true;
      m.computeBoundingSphere();m.computeBoundingBox();
      m.castShadow=true;
    }
  }
  game.onBeforeRender(draw);
  return {near,draw};
}

export function groundCouriers(game){
  const city=game.city;
  if(!city.deliveryBots?.length||!city.podLanes?.length||!city.deliveryPads?.length)return null;
  const batches=city.group.children.filter(m=>m.isInstancedMesh&&m.name==='Street · courier');
  const loops=routes(city),bots=[],crossings=new Map();
  // One reservation per junction. The two separated ribbons of a single
  // circuit can use a green phase together, even with a queue at the light.
  for(const loop of loops)for(const l of loop.legs){
    const node=l.stop?.node;if(node==null)continue;
    if(!crossings.has(node))crossings.set(node,{owner:null,count:0});
    l.stop.gate=crossings.get(node);
  }
  const stats={moving:0,docked:0,waiting:0,deliveries:0,crossings:0};
  for(const loop of loops){
    const fleet=[],dock=loop.legs.find(l=>l.stop?.pad),count=loop.fleet.length;
    for(let j=0;j<count;j++){
      const s=(dock.start+dock.d+j*loop.length/count)%loop.length;
      let i=loop.legs.findIndex(l=>s<=l.start+l.d);
      // Start on a track, never partway across an uncontrolled crossing.
      if(loop.legs[i-1]?.stop?.node!=null)i--;
      const leg=loop.legs[i],position=new T.Vector3();
      const b={loop,source:loop.fleet[j],position,i,s:Math.min(s,leg.start+leg.d),
        speed:0,cruise:1.94+((bots.length*19+7)%31)*.022,wait:0,state:'moving',
        phase:0,id:0,leader:null,obstacle:{character:{position},radius:.52,sport:true,response:1}};
      fleet.push(b);bots.push(b);
    }
    for(let j=0;j<count;j++)fleet[j].leader=fleet[(j+1)%count];
  }
  // Preserve City's static presentation if a different layout is supplied.
  if(bots.length!==city.deliveryBots.length||batches.reduce((n,m)=>n+m.count,0)!==bots.length)return null;
  const {near,draw}=bindInstances(game,bots,batches);
  function update(dt){
    stats.moving=stats.waiting=stats.docked=0;
    for(const b of bots){
      const {legs,length}=b.loop;
      let leg=legs[b.i];
      const stop=leg.stop;
      if(b.state!=='moving'){
        b.wait-=dt;
        const clear=b.wait<=0&&(stop.pad||((!stop.gate.count||stop.gate.owner===b.loop)
          &&city.roads.signalState(stop.node,stop.edge)==='green'));
        if(clear){
          if(stop.pad)stats.deliveries++;
          else{stop.gate.owner=b.loop;stop.gate.count++;stats.crossings++}
          b.state='moving';leg=legs[++b.i];
        }
      }
      if(b.state==='moving'){
        const limit=Math.min(b.cruise,leg.limit);
        const next=legs[(b.i+1)%legs.length];
        const brake=leg.stop?0:next.limit;
        const gap=b.leader.s-b.s;
        const room=Math.max(0,(gap>0?gap:gap+length)-1.63);
        const target=Math.min(limit,Math.sqrt(brake*brake+3.6*(leg.start+leg.d-b.s)),room*1.23);
        b.speed=Math.min(target,b.speed+dt*1.63);
        b.s+=Math.min(room,b.speed*dt);
        if(b.s>=leg.start+leg.d-.0001){
          if(leg.stop){
            b.s=leg.start+leg.d;b.speed=0;
            b.state=leg.stop.pad?'docked':'waiting';
            b.wait=leg.stop.pad?3.25+b.cruise*.67:1.12;
          }else{
            const prev=legs[b.i-1]?.stop;
            if(prev?.gate)prev.gate.count--;
            b.i++;
            if(b.i===legs.length){b.i=0;b.s-=length}
            leg=legs[b.i];
          }
        }
      }
      stats[b.state]++;
      const u=(b.s-leg.start)/leg.d,p=b.position;
      p.lerpVectors(leg.a,leg.b,u);
      const src=b.source;
      p.toArray(src.position);
      const yaw=b.state==='docked'?leg.stop.pad.heading+Math.PI:leg.yaw;
      if(!dt)src.heading=yaw;
      else{
        const diff=yaw-src.heading;
        src.heading+=Math.max(-4.2*dt,Math.min(4.2*dt,Math.atan2(Math.sin(diff),Math.cos(diff))));
      }
    }
  }
  update(0);draw();
  function obstacles(grid){for(const b of near)grid.add(b.position,b.obstacle)}
  return {bots,stats,update,obstacles};
}
