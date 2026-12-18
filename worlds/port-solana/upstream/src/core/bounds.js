// Opt-in geometry diagnostics. The common path reads four scalars after Three
// has already computed the bound. Only failed bounds scan their attributes.
export function firstInvalidPosition(position){
  if(!position?.array)return null;
  const stride=position.isInterleavedBufferAttribute?position.data.stride:position.itemSize;
  const offset=position.isInterleavedBufferAttribute?position.offset:0;
  for(let i=0;i<position.count;i++)for(let c=0;c<3;c++){
    const index=offset+stride*i+c;
    const value=position.array[index];
    if(!Number.isFinite(value)||c>=position.itemSize)return {
      vertex:i,component:'xyz'[c],index,value:c>=position.itemSize?'missing':String(value)
    }
  }
  return null
}
export function validateBounds(g,source,ownerOf){
  const proto=g.THREE.BufferGeometry.prototype,compute=proto.computeBoundingSphere;
  const pending=new Map(),seen=new WeakSet();
  const failures=g.debug.badBounds=[];
  function flush(final=false){
    if(!pending.size)return;
    const matched=new Map();
    g.scene.traverse(o=>{if(o.geometry&&pending.has(o.geometry))matched.set(o.geometry,o)});
    for(const [geo,record] of pending){
      const mesh=matched.get(geo);
      if(!mesh&&!final)continue;
      const material=mesh?.material;
      record.mesh=mesh?.name||mesh?.parent?.name||geo.name||material?.name||
        (mesh?mesh.type+'#'+mesh.id:'unattached geometry #'+geo.id);
      record.meshId=mesh?.id;record.material=material?.name||material?.type;
      record.owner=record.module==='engine'&&mesh?ownerOf(mesh):record.module;
      pending.delete(geo);
      failures.push(record);
      console.error('[bounds] non-finite bounding sphere '+JSON.stringify(record))
    }
  }
  proto.computeBoundingSphere=function(){
    const result=compute.apply(this,arguments),b=this.boundingSphere;
    if(!b||Number.isFinite(b.radius)&&Number.isFinite(b.center.x)&&
      Number.isFinite(b.center.y)&&Number.isFinite(b.center.z)||seen.has(this))return result;
    seen.add(this);
    const position=this.getAttribute('position');
    const record={geometry:this.name||this.type,id:this.id,module:source(),
      firstNonFinite:firstInvalidPosition(position),vertices:position?.count,
      radius:String(b.radius),center:b.center.toArray().map(String),stack:new Error().stack};
    if(!record.firstNonFinite)for(const [i,attr] of (this.morphAttributes.position||[]).entries()){
      const bad=firstInvalidPosition(attr);
      if(bad){record.firstNonFinite={...bad,morph:i};break}
    }
    pending.set(this,record);
    // The constructor may be called before the owner names or attaches the
    // mesh. Retry after all module initializers and at the end of this tick.
    queueMicrotask(()=>flush());
    return result
  };
  g.events.on('ready',()=>flush(true));
  g.onBeforeRender(()=>{if(pending.size)flush(true)});
  return ()=>{flush(true);proto.computeBoundingSphere=compute}
}
