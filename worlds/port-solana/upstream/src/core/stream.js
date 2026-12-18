import {Vector3,BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,Box3} from 'three';

// A compact all-range proxy based on the owner's structural elevations. Each
// ring can twist and move independently, preserving asymmetric silhouettes.
export function impostor({profile,sides=10,material=new MeshStandardMaterial({color:0x71848c})}){
  if(!profile||profile.length<2)throw Error('An impostor needs at least two elevations');
  const pos=[],indices=[],uv=[];
  for(let j=0;j<profile.length;j++){
    const [y,rx,rz=rx,x=0,z=0,rotation=0]=profile[j];
    const a=Math.cos(rotation),b=Math.sin(rotation);
    for(let i=0;i<=sides;i++){
      const q=i*Math.PI*2/sides,dx=Math.cos(q)*rx,dz=Math.sin(q)*rz;
      pos.push(x+dx*a+dz*b,y,z+dz*a-dx*b);uv.push(i/sides,j/(profile.length-1));
      const k=j*(sides+1)+i;
      if(j&&i<sides)indices.push(k-sides-1,k,k-sides,k-sides,k,k+1)
    }
  }
  const top=(profile.length-1)*(sides+1);
  for(let i=1;i<sides-1;i++)indices.push(0,i,i+1,top,top+i+1,top+i);
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));geo.setIndex(indices);
  geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new Mesh(geo,material);
  mesh.name='Distant silhouette';mesh.userData.shadow='none';return mesh
}

export function createFlightStreaming(g){
  const eye=g.camera.position,previous=new Vector3(),forecast=new Vector3(),velocity=new Vector3();
  const towers=new Set(),cells=[],pending=new Set();
  let cursor=0,first=true;
  const stats={active:0,pending:0,updates:0,prefetched:0,maxCallbackMs:0};
  function show(row){
    const d=row.bounds.distanceToPoint(eye);
    const l=d<row.nearDistance*(row.level===0?1.08:1)?0:
      d<row.farDistance*(row.level===1?1.08:1)?1:2;
    const [near,mid,far]=row.tiers;
    // A teleport can request more detail than one update can attach.
    // The current and next coarser proxies stay valid throughout the cut.
    const active=l===0&&near?.parent?near:l<2&&mid?.parent?mid:far;
    row.level=l;
    if(row.active===active)return;
    for(const m of row.tiers)if(m)m.visible=m===active;
    row.active=active
  }
  function mega(root,{near,mid,far,bounds,nearDistance=350,farDistance=1600}){
    if(!far)throw Error('Megastructures require a persistent far proxy');
    for(const obj of [near,mid,far])if(obj&&!obj.parent)root.add(obj);
    const row={tiers:[near,mid,far],bounds:bounds||new Box3().setFromObject(far),nearDistance,farDistance,level:-1};
    // The owner uploads all tiers while loading. Keep them attached for
    // shader prewarming, then detach distant detail trees from matrixWorld
    // traversal. The far silhouette and the GPU buffers remain resident.
    const release=[];
    for(const [tier,range] of [[near,nearDistance],[mid,farDistance]]){
      if(!tier||tier===far||tier.parent!==root)continue;
      release.push(stream({bounds:row.bounds,range:range*1.08+35,
        // Request the next finer mesh while its coarser neighbour is still
        // displaying. A boot-resident mesh is a no-op in the upload cache.
        prefetch:()=>tier.traverse(o=>{if(o.isMesh)g.render?.uploads?.mesh(o)}),
        lead:tier===near?Math.max(160,farDistance-nearDistance):280,load:()=>root.add(tier),
        unload:()=>{if(tier.parent===root)root.remove(tier)}},true))
    }
    towers.add(row);show(row);
    return ()=>{for(const cancel of release)cancel();towers.delete(row)}
  }
  function stream({bounds,load,unload,range=450,prefetch,lead=160},resident=false){
    const cell={bounds,load,unload,range,prefetch,lead,prepared:resident,active:resident,desired:resident};
    if(resident)stats.active++;
    cells.push(cell);
    return ()=>{
      const i=cells.indexOf(cell);if(i<0)return;
      cells.splice(i,1);pending.delete(cell);
      if(cell.active){cell.unload?.();stats.active--}
    }
  }
  function update(dt){
    // Keep the full vertical extent: a skybridge 400 m overhead should never
    // load just because its footprint overlaps a ground-level camera.
    const cut=first||eye.distanceToSquared(previous)>225;
    if(!cut&&dt>0)velocity.subVectors(eye,previous).multiplyScalar(1/dt).clampLength(0,100);
    else velocity.set(0,0,0);
    forecast.copy(eye).addScaledVector(velocity,2);previous.copy(eye);first=false;
    const count=cut?cells.length:Math.min(cells.length,Math.max(64,Math.ceil(cells.length/8)));
    for(let i=0;i<count;i++){
      if(cursor>=cells.length)cursor=0;
      const c=cells[cursor++];
      const current=c.bounds.distanceToPoint(eye),ahead=c.bounds.distanceToPoint(forecast);
      const d=Math.min(current,ahead);
      c.desired=d<c.range+(c.active?85:0);
      if(c.desired!==c.active||c.prefetch&&!c.prepared&&(cut||ahead<current)&&d<c.range+c.lead)pending.add(c);else pending.delete(c)
    }
    if(pending.size){
      const begin=performance.now();
      for(const c of pending){
        pending.delete(c);
        const t=performance.now();
        try{
          if(c.prefetch&&!c.prepared){c.prefetch();c.prepared=true;stats.prefetched++}
          if(c.active!==c.desired){
            if(c.desired)c.load();
            else{c.unload?.();c.prepared=false}
            c.active=c.desired;stats.active+=c.active?1:-1;stats.updates++
          }
        }catch(e){g.fail('stream',e);c.prefetch=null;c.load=c.unload=()=>{}}
        const end=performance.now();
        stats.maxCallbackMs=Math.max(stats.maxCallbackMs,end-t);
        if(end-begin>=.4)break
      }
    }
    for(const row of towers)show(row);
    stats.pending=pending.size
  }
  return {mega,stream,stats,forecast,update}
}
