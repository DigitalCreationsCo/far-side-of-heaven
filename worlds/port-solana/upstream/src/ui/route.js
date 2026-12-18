// A* over directed roads with virtual start/end junctions. Splitting the
// nearest segments avoids a U-turn to the previous block at each reroute.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function navigation(roads,blocked) {
  const nodes=roads?.nodes||[],edges=roads?.edges||[];
  const links=nodes.map(()=>[]);
  const cost=e=>e.kind==='alley'||e.kind==='service'?1.5:e.kind==='street'?1.12:1;
  for(const e of edges){
    if(e.lanesFwd)links[e.from].push([e.to,e,1]);
    if(e.lanesBack)links[e.to].push([e.from,e,-1]);
  }
  function project(p) {
    // Use the city's spatial cells for through traffic. A queue or blocked
    // segment still gets the full search, including pad connectors.
    const near=roads?.nearestCorridor?.(p.x,p.y??40,p.z);
    if(near && !blocked?.(near.edge.id)){
      const e=edges[near.edge.id],at=near.t*e.length;
      let j=1;
      while(j<e.lengths.length-1&&e.lengths[j]<at)++j;
      return {e,at,j,x:near.point[0],y:near.point[1],z:near.point[2]};
    }
    let best=Infinity,result;
    for(const e of edges){
      if(!e.lanesFwd&&!e.lanesBack||blocked?.(e.id))continue;
      const pts=e.points;
      for(let j=1;j<pts.length;j++){
        const a=pts[j-1],b=pts[j],dx=b[0]-a[0],dz=b[2]-a[2];
        const d=dx*dx+dz*dz;
        if(!d)continue;
        const u=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[2])*dz)/d));
        const x=a[0]+dx*u,z=a[2]+dz*u,dy=p.y==null?0:p.y-(a[1]+(b[1]-a[1])*u);
        const score=(p.x-x)**2+(p.z-z)**2+dy*dy*2;
        if(score<best){
          best=score;result={e,x,y:a[1]+(b[1]-a[1])*u,z,j,at:e.lengths[j-1]+(e.lengths[j]-e.lengths[j-1])*u};
        }
      }
    }
    return result;
  }
  function solve(a,b) {
    const start=project(a),end=project(b);
    if(!start||!end)return [];
    const s=start.e,t=end.e;
    const segment=(e,l,h,dir=1)=>{
      const pts=e.points.slice(l,h).map(p=>({x:p[0],y:p[1],z:p[2]}));
      return dir===1?pts:pts.reverse();
    };
    if(s===t && (start.at<=end.at?s.lanesFwd:s.lanesBack)){
      return [start,...segment(s,Math.min(start.j,end.j),Math.max(start.j,end.j),start.at<end.at?1:-1),end];
    }
    const dist=new Float64Array(nodes.length).fill(Infinity),prev=[],queue=[];
    function offer(id,d,parent) {
      if(d>=dist[id])return;
      dist[id]=d;prev[id]=parent;
      const f=d+distance(nodes[id],end);
      let l=0,h=queue.length;
      while(l<h){const m=(l+h)>>1;if(queue[m].f>f)l=m+1;else h=m}
      queue.splice(l,0,{id,d,f});
    }
    if(s.lanesFwd)offer(s.to,(s.length-start.at)*cost(s),null);
    if(s.lanesBack)offer(s.from,start.at*cost(s),null);
    let limit=Infinity,goal=-1;
    while(queue.length){
      const {id,d,f}=queue.pop();
      if(f>=limit)break;
      if(d>dist[id])continue;
      const last=id===t.from&&t.lanesFwd?end.at:id===t.to&&t.lanesBack?t.length-end.at:Infinity;
      if(d+last*cost(t)<limit){limit=d+last*cost(t);goal=id}
      for(const [to,e,dir] of links[id])if(!blocked?.(e.id))offer(to,d+e.length*cost(e),{id,e,dir});
    }
    if(goal===-1)return [];
    const mid=[];
    let k=goal;
    while(prev[k]){
      const {id,e,dir}=prev[k];
      mid.push(segment(e,1,-1,dir),nodes[id]);
      k=id;
    }
    const head=k===s.to?segment(s,start.j,-1):segment(s,1,start.j,-1);
    const tail=goal===t.from?segment(t,1,end.j):segment(t,end.j,-1,-1);
    return [start,...head,...mid.reverse().flat(),nodes[goal],...tail,end];
  }
  let point=null,path=[],length=0,from=null,wait=0;
  function set(origin,target) {
    point=target;from={x:origin.x,z:origin.z,y:origin.y};
    path=target&&distance(origin,target)>28?solve(origin,target):[];
    length=0;
    if(target){
      let prev=origin;
      for(const pt of path){length+=distance(prev,pt);prev=pt}
      length+=distance(prev,target);
    }
    wait=.65;
  }
  return {
    set,get point(){return point},get path(){return path},get length(){return length},
    advance(dt,p,driving=false) {
      if(!point)return;
      if(distance(point,p)<(driving?11:3.3)){set(p,null);return true}
      wait-=dt;
      if(wait<=0 && (distance(from,p)>(driving?5:1.2)||Math.abs(p.y-from.y)>7))set(p,point);
    }
  };
}

// The two graphs share a pin, never the route. Ramps and queue connectors
// are directed, and the authority can close an edge after a route was set.
export function guidance(game){
  const ground=navigation(game.city?.roads);
  const graph=game.city?.airways;
  const air=graph?.edges?.length?navigation({nodes:graph.nodes,nearestCorridor:graph.nearestCorridor,
    edges:graph.edges.map(e=>({...e,lanesFwd:1,lanesBack:0}))},id=>game.gameplay?.air?.closed?.has(id)):null;
  let current=ground,dirty=false;
  function choose(){
    return air&&game.player?.vehicle?.flight?air:ground;
  }
  game.events.on('air:closed',()=>dirty=true);
  return {
    get point(){return current.point},get path(){return current.path},get length(){return current.length},
    set(origin,pin){current=choose();current.set(origin,pin);dirty=false},
    advance(dt,p,driving){
      if(!current.point)return;
      if(current!==choose()||dirty)this.set(p,current.point);
      return current.advance(dt,p,driving);
    }
  };
}
