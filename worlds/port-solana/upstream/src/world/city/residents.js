// Promenade visitors use the Characters atlas and its normal near-field
// promotion, collision avoidance and follow-camera fade. A small guard band
// prevents churn while an observer walks along or looks across a counter.
import {Vector3} from 'three'
const {sin,abs,min,max,hypot,atan2,PI}=Math
export function residents(game,city){
 const population=city.crowdOccupancy={active:0,kind:null,target:0}
 city.crowdHintsActive=false
 game.events.on('ready',()=>{
  const crowd=game.characters?.crowd
  if(!crowd?.create)return
  city.crowdHintsActive=true
  // Keep one fully animated conversation at a nearby table, with the
  // character system supplying the sitting, sipping and listening poses.
  const guests=[]
  if(game.characters.create&&city.cafeTables.length)for(let i=0;i<2;i++){
   const seat=city.cafeTables[0].seats[i]
   const c=game.characters.create({seed:5419+i*81,lod:1,position:[seat.x,seat.y,seat.z],heading:seat.heading})
   c.play('sit');c.object.visible=false;guests.push(c)
  }
  let table
  // Use the immutable, prewarmed appearance records for nearby shoppers.
  // A crowd member owns its own pose and dither masks. Never take an actor
  // out of the gameplay pool or build a new pair of meshes at the LOD cut.
  const wardrobe=[]
  for(const actor of game.gameplay?.stream?.rigs||[]){
   if(actor.role!=='ped'||!actor.fineGeometry||!actor.streetGeometry)continue
   wardrobe.push({body:actor.body,street:actor.streetGeometry,fine:actor.fineGeometry,
    material:actor.rig.mesh.material,idle:actor.idlePose,role:actor.role})
  }
  wardrobe.sort((a,b)=>a.body.seed-b.body.seed)
  population.wardrobe=wardrobe.length
  const blocks=[],live=new Map(),desired=new Set(),pool=[],view=new Vector3()
  const last=new Vector3(Infinity,Infinity,Infinity),direction=new Vector3()
  for(const hint of city.crowdHints){
   const edge=city.roads.edges[hint.edgeId],p=edge.points[0],q=edge.points.at(-1)
   const samples=[]
   for(const [j,prompt] of hint.prompts.entries()){
    const {x,z,y}=prompt
    const clear=game.physics.collideCircle(x,z,y+.2,y+1.78,.253)
    if((x-clear.x)**2+(z-clear.z)**2<.0001)samples.push({p:prompt,seed:78111+137*edge.id+j,score:0})
   }
   blocks.push({x:(p[0]+q[0])*.5,z:(p[2]+q[2])*.5,r:edge.length*.5+112,hint,samples})
  }
  function refresh(){
   const camera=game.camera,p=camera.position
   camera.getWorldDirection(view)
   if(last.distanceToSquared(p)<9**2&&view.dot(direction)>.868)return
   last.copy(p);direction.copy(view)
   desired.clear();pool.length=0
   let closest=Infinity,source=null
   if(p.y<32)for(const block of blocks){
    if((p.x-block.x)**2+(p.z-block.z)**2>block.r*block.r)continue
    for(const visitor of block.samples){
     const {role}=visitor.p
     const loc=live.get(visitor)?.position??visitor.p,dx=loc.x-p.x,dz=loc.z-p.z
     const d=dx*dx+dz*dz
     if(d>112*112)continue
     if(d<closest){closest=d;source=block.hint}
     const front=dx*view.x+dz*view.z,side=abs(dx*view.z-dz*view.x)
     const outside=front<0||side>front*1.12+1
     if(!live.has(visitor)&&d<(role==='walker'?8.75:2.09)**2)continue
     // Prefer shoppers ahead, with a reserve behind the observer.
     visitor.score=d+(outside?4650:0)+(role==='walker'?112:0)-(live.has(visitor)?590:0)
     pool.push(visitor)
    }
   }
   if(guests.length){
    let best=48**2,choice
    if(source&&p.y<14)for(const t of city.cafeTables){
     const [x,,z]=t.position,dx=x-p.x,dz=z-p.z
     const d=dx*dx+dz*dz+(dx*view.x+dz*view.z<0?900:0)-(table===t?280:0)
     if(d<best){best=d;choice=t}
    }
    for(let i=0;i<guests.length;i++){
     const c=guests[i]
     if(!c.alive||c.vehicle)continue
     c.object.visible=!!choice
     if(choice&&choice!==table){
      const seat=choice.seats[i]
      c.position.set(seat.x,seat.y,seat.z);c.lastFloor=seat.y;c.heading=seat.heading;c.play('sit')
     }
    }
    table=choice
   }
   const limit=source?min(source.targetVisible+6,60):0
   pool.sort((a,b)=>a.score-b.score)
   for(let i=0;i<min(limit,pool.length);i++)desired.add(pool[i])
   for(const [v,c] of live)if(!desired.has(v)){c.remove();live.delete(v)}
   for(const v of desired)if(!live.has(v)){
    const {x,y,z,role,heading}=v.p
    const speed=role==='walker'?.907:0
    const c=crowd.create({seed:v.seed,position:[x,y,z],speed,heading})
    if(wardrobe.length){
     const look=wardrobe[(Math.imul(v.seed,2654435761)>>>0)%wardrobe.length]
     c.body={...look.body,seed:v.seed,template:look.body.seed}
     c.look={...look,body:c.body}
     c.scale=c.body.height/1.797
    }
    c.publicRole=role
    live.set(v,c)
   }
   population.active=live.size;population.kind=source?.kind??null;population.target=source?.targetVisible??0
  }
  game.onBeforeRender(refresh)
  city.advanceWalkers=()=>{
   for(const [visitor,c] of live){
    if(!c.speed)continue
    // Follow the tangent to a capsule around the walking spine. This
    // turns people back on the other side without reversing in place,
    // and allows normal steering corrections from Characters to settle.
    const a=visitor.p.loop,x=c.position.x-a.x,z=c.position.z-a.z
    const t=max(0,min(a.length,x*a.dx+z*a.dz))
    const u=x-t*a.dx,v=z-t*a.dz,d=hypot(u,v)
    if(d<.018)continue
    const sway=sin(visitor.seed*1.461+city.roads.clock*.51)
    const bend=2.35*(a.radius*(1+.167*sway)-d)
    c.heading=atan2(v+bend*u,-u+bend*v)
    c.speed=.932+.084*sway
   }
  }
 })
}
