// A path keeps its survey, curb, turning graph and address IDs. Narrow the
// physical induction strip independently of that historical right of way.
const {max,floor,atan2,PI}=Math
const demand={market:[55,1.68],promenade:[43,2.1],plaza:[29,2.9],greenway:[16,4.6]}
export function publicWays(city,at){
 const {roads,pedGraph:graph}=city
 city.podLanes=[];city.crowdHints=[];city.publicPlantings=[]
 for(const e of roads.edges){
  if(e.precinct!=='terraces'||e.elevated||e.portal||!['street','avenue'].includes(e.kind))continue
  const broad=e.kind==='avenue',lo=e.start,hi=e.length-e.end,L=hi-lo
  const market=broad&&(e.name==='Calle Marisol'||e.name==='Coral Gate Blvd'&&e.id>=253&&e.id<=257)
  const kind=e.surfaceType=market?'market':e.id%5===3?'plaza':broad?'promenade':'greenway'
  const offset=broad?-3.3:0,width=3.15,speedLimit=market?4:broad?6:4.8
  const start=lo+(lo?3.25:0),end=hi-(e.end?3.25:0)
  const samples=(a,b)=>[a,...e.lengths.filter(d=>d>a&&d<b),b]
  const points=samples(start,end).map(d=>{const p=at(e,d,offset);return [p.x,p.y,p.z]})
  e.speedLimit=speedLimit
  e.podLane={edgeId:e.id,offset,width,speedLimit,points,laneIds:e.laneIds.slice(),shared:true}
  city.podLanes.push(e.podLane)
  for(const id of e.laneIds){
   const lane=roads.lanes[id],route=points.map(p=>p.slice())
   Object.assign(lane,{offset,points:lane.dir===1?route:route.reverse(),speedLimit,serviceOnly:true,sharedTrack:e.id})
  }
  if(broad)e.cycleway={offset:-6.72,width:2.6,modes:['bike','board']}
  // Split the gardens into islands. The breaks serve crossings and the
  // centre of every block, including the kerbside boarding gates.
  const n=max(1,floor((L-5)/15)),step=(L-7)/n
  e.gardenIslands=[];e.frontages=[]
  for(let j=0;j<n;j++){
   const d=lo+3.5+step*(j+.5)
   if(step<7)continue
   for(const side of broad?[0]:[-1,1]){
    const i=e.id+j+(side<0?2:0)
    const rill=i%4===1||broad&&j%2===1
    e.gardenIslands.push({d,offset:side*2.74,length:step-3.35,width:broad?2.48:1.79,rill})
   }
  }
  const [targetVisible,spacing]=demand[kind],prompts=[]
  e.crowdHint={edgeId:e.id,kind,targetVisible,spacing,prompts}
  city.crowdHints.push(e.crowdHint)
  function prompt(d,s,role,yaw,id){
   const p=at(e,d,s)
   prompts.push({x:p.x,y:p.y+(Math.abs(s)>e.width*.5?.15:.045),z:p.z,heading:atan2(-p.dz,p.dx)+yaw,role,id})
  }
  if(broad){
   const bays=max(1,floor((L-5)/7.7)),pitch=(L-5)/bays
   for(let j=0;j<bays;j++){
    const d=lo+2.5+pitch*(j+.5)
    const purpose=market?['stall','cafe','stall','stall','cafe'][j%5]:['cafe','art','lounge','bot','stall'][(e.id+j)%5]
    e.frontages.push({d,offset:3.03,purpose,style:(j*5+e.id)%7})
    if(purpose==='stall'){
     prompt(d-.29,2.79,'vendor',.16)
     prompt(d+.72,4.57,'customer',PI+.18)
     prompt(d-.68,4.44,'customer',PI-.34)
    }else if(purpose==='cafe'){
     const side=(j+e.id)%2?1:-1
     prompt(d+1.37*side,4.37,'guest',PI+side*.38)
     prompt(d+1.39*side+.812,4.65,'guest',PI+1.23)
    }
   }
   // The centre of the promenade is a proper graph link. Join the existing
   // corner nodes so a walker can continue to either pavement or crosswalk.
   const s=6.64
   function corner(node,d){
    const p=at(e,d,s)
    let closest,dist=Infinity
    for(const c of roads.nodes[node].corners)if(c.edge===e.id){
     const q=graph.nodes[c.id],r=(q.x-p.x)**2+(q.z-p.z)**2
     if(r<dist){dist=r;closest=c.id}
    }
    return closest
   }
   let prev=corner(e.from,lo)
   function join(id){
    if(prev!=null&&id!=null)graph.edges.push({a:prev,b:id,edge:e.id,width:3.21,crosswalk:false,promenade:true})
    prev=id
   }
   for(const d of samples(lo+1,hi-1)){
    const p=at(e,d,s),id=graph.nodes.length
    graph.nodes.push({id,x:p.x,y:p.y+.045,z:p.z});join(id)
   }
   join(corner(e.to,hi))
  }
  for(let j=0,d=lo+3;d<hi-3;d+=spacing,j++){
   const sway=Math.sin(j*4.241+e.id*1.779)
   const side=j%2?1:-1,walk=broad?6.76+side*.91+sway*.49:side*(e.width*.5+e.sidewalk.left*.762)
   prompt(d+.44*Math.cos(j*2.04),walk,'walker',side*PI*.5,j)
   // The median and booth customers stay on the inside of the loop.
   // The centreline ends ahead of the pedestrian links at each corner.
   const centre=broad?6.81:side*(e.width*.5+e.sidewalk.left*.688)
   const a=at(e,lo+2.71,centre)
   prompts.at(-1).loop={x:a.x,z:a.z,dx:a.dx,dz:a.dz,length:L-5.42,radius:broad?.824:.366}
  }
 }
}
