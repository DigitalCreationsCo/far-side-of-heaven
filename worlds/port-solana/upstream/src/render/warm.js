import {Scene,Group,Mesh,SkinnedMesh,DetachedBindMode,BufferAttribute,BufferGeometry,MeshDepthMaterial,BackSide,DoubleSide,FrontSide,Matrix4,Frustum,Sphere,StaticDrawUsage} from 'three';

// The renderer already compiles invisible objects. Add the combinations only
// its shadow pass would encounter, preserving each mesh's attribute layout.
function casterPrograms(scene){
  const group=new Group(),templates=new Map(),seen=new Set();
  scene.traverse(o=>{
    if(!o.castShadow||!o.isMesh||!o.material)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(!m)continue;
      const custom=o.customDepthMaterial;
      const side=m.shadowSide??(m.side===DoubleSide?DoubleSide:m.side===FrontSide?BackSide:FrontSide);
      const key=custom?'custom'+custom.id:[side,m.alphaMap?.id,m.map?.id,m.alphaTest,m.alphaToCoverage,m.displacementMap?.id].join('/');
      const id=[key,!!o.isInstancedMesh,!!o.instanceColor,!!o.isSkinnedMesh,
        o.geometry.morphAttributes.position?.length||0,!!o.isBatchedMesh].join('|');
      if(seen.has(id))continue;
      seen.add(id);
      let depth=custom||templates.get(key);
      if(!depth){
        depth=new MeshDepthMaterial({side,alphaTest:m.alphaToCoverage?.5:m.alphaTest});
        depth.map=m.map||null;depth.alphaMap=m.alphaMap||null;
        depth.displacementMap=m.displacementMap||null;
        templates.set(key,depth)
      }
      // compileAsync traverses, it never attaches or renders these proxies.
      group.children.push(Object.create(o,{material:{value:depth},children:{value:[]}}))
    }
  });
  return group
}
// ANGLE specializes the input assembler at draw time. Residents and service
// robots share one textile program but have different coverage encodings.
// Submit one clipped, indexed triangle from the alternate skin layout in the
// real HDR pass. Private attributes allow immediate disposal of the probe VAO.
export function serviceLayout(game){
  const source=game.characters?.robots?.find(bot=>bot.object?.geometry?.attributes.psResident?.normalized)?.object;
  if(!source?.isSkinnedMesh||!source.skeleton||Array.isArray(source.material))return;
  const base=source.geometry,geo=new BufferGeometry();
  for(const [name,a] of Object.entries(base.attributes)){
    if(a.isInterleavedBufferAttribute||!a.array)return;
    const n=a.itemSize,block=new a.array.constructor(n*3);
    for(let i=0;i<3;i++){
      const offset=n*(base.index?.array[i]??i);
      block.set(a.array.subarray(offset,offset+n),n*i)
    }
    geo.setAttribute(name,new BufferAttribute(block,n,a.normalized))
  }
  geo.setIndex([0,1,2]);
  const proxy=new SkinnedMesh(geo,source.material);
  proxy.name='Service skin layout preload';proxy.bindMode=DetachedBindMode;
  proxy.bind(source.skeleton,source.bindMatrix);proxy.frustumCulled=false;
  proxy.receiveShadow=source.receiveShadow;
  proxy.position.y=-2*game.camera.far;
  return proxy
}
// Reserve a MiB for live instance transforms and animation masks.
const limit=1024*1024;
export function createUploads(g){
  const {renderer:r}=g,queue=new Map();
  const cached=new WeakSet(),layers=new Set();
  // Auxiliary scenes composite against HDR without the city's lights. Three
  // includes light counts in its program key, even for unlit ShaderMaterials.
  function composite(object){
    if(object?.material&&object.geometry)layers.add(object)
  }
  const stats={queued:0,frames:0,bytes:0,peak:0,bootBytes:0,bootFrames:0,geometries:0,textures:0,depthVariants:0};
  function schedule(object,bytes,send){
    if(!object||cached.has(object)||queue.has(object)||!bytes)return;
    queue.set(object,{bytes,send});stats.queued=queue.size
  }
  function mesh(o){
    const geo=o.geometry;
    if(!geo?.isBufferGeometry||o.isSprite||!r.initGeometry||o.isSkinnedMesh&&!o.skeleton)return;
    // Buildings have their own upload phase and subsequently free CPU arrays.
    if(!geo.attributes.position?.array)return;
    let bytes=0;
    for(const a of [geo.index,...Object.values(geo.attributes),o.instanceMatrix,o.instanceColor]){
      const attr=a?.isInterleavedBufferAttribute?a.data:a;
      if(!attr?.array||cached.has(attr))continue;
      bytes+=attr.array.byteLength;cached.add(attr)
    }
    if(bytes)schedule(o,bytes,()=>{r.initGeometry(o);stats.geometries++})
  }
  function texture(t){
    if(!t?.isTexture||t.isRenderTargetTexture||t.isDepthTexture||t.isVideoTexture||
       !t.version||!t.image||r.properties.get(t).__version===t.version)return;
    const image=t.image;
    const bytes=image.data?.byteLength||image.width*image.height*4;
    if(bytes)schedule(t,bytes,()=>{r.initTexture(t);stats.textures++})
  }
  function flush(boot=false){
    if(!queue.size)return;
    let bytes=0;
    for(const [item,work] of queue){
      // Atomic GPU objects larger than the entire budget are resident at boot.
      if(bytes&&bytes+work.bytes>limit)break;
      work.send();cached.add(item);queue.delete(item);bytes+=work.bytes;
      if(bytes>=limit)break
    }
    stats.queued=queue.size;
    if(boot){stats.bootBytes+=bytes;stats.bootFrames++}
    else{stats.frames++;stats.bytes+=bytes;stats.peak=Math.max(stats.peak,bytes)}
  }
  async function prime(scene,camera,candidates){
    const started=performance.now();
    const props=casterPrograms(scene),geo=new BufferGeometry();
    stats.depthVariants=props.children.length;
    const main=r.compileAsync(scene,camera);
    for(const m of candidates)if(!r.properties.get(m).currentProgram)props.add(new Mesh(geo,m));
    const extra=props.children.length?r.compileAsync(props,camera,scene):null;
    const materials=new Set(candidates);
    scene.traverse(o=>{
      // Existing owners use invisible Preload proxies in the main scene.
      if(!o.visible&&o.name.startsWith('Preload '))composite(o);
      if(o.isMesh||o.isPoints||o.isLine)mesh(o);
      if(Array.isArray(o.material))for(const m of o.material)materials.add(m);
      else if(o.material)materials.add(o.material)
    });
    // Gameplay parks resident rigs off scene. The crowd can inherit either
    // of their two meshes at any time, including immediately after a cut.
    // Its proxy geometries share static attributes with the templates.
    // Prime those once, leaving only the small private coverage mask dynamic.
    stats.wardrobeBytes=0;stats.wardrobeMeshes=0;
    if(g.params?.wardrobePrime!=='0'){
      for(const roster of [g.characters?.peds,g.gameplay?.stream?.rigs]){
        if(!roster)continue;
        for(const actor of roster){
          const body=actor.rig?.mesh;
          if(!body)continue;
          for(const geometry of [actor.streetGeometry,actor.fineGeometry]){
            if(!geometry||cached.has(geometry.attributes.position))continue;
            const proxy=Object.create(body,{geometry:{value:geometry}});
            mesh(proxy);
            const work=queue.get(proxy);
            if(work){stats.wardrobeBytes+=work.bytes;stats.wardrobeMeshes++}
          }
        }
      }
    }
    const overlay=new Scene();
    for(const o of layers){
      mesh(o);
      for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
      // Compile the actual attributes and instancing flags without reparenting.
      overlay.children.push(Object.create(o,{children:{value:[]}}))
    }
    stats.composites=overlay.children.length;layers.clear();
    const offscreen=stats.composites?r.compileAsync(overlay,camera):null;
    for(const m of materials){
      if(!m)continue;
      for(const item of Object.values(m))if(item?.isTexture)texture(item);
      for(const slot of Object.values(r.properties.get(m).uniforms||{}))texture(slot?.value)
    }
    stats.programSubmitMs=performance.now()-started;
    // Leave offscreen districts in the normal streaming queue. Keep all
    // potentially visible casters, initial dynamic data and large textures
    // resident on first use, even if their origin is behind the camera.
    const distant=[],sphere=new Sphere(),view=new Frustum();
    if(g.params?.streamBoot!=='0'){
      scene.updateMatrixWorld();camera.updateMatrixWorld();
      view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
        camera.coordinateSystem,camera.reversedDepth);
      for(const [o,task] of queue){
        if(!o.isMesh||o.isSkinnedMesh||!o.frustumCulled||task.bytes>1048576||
          o.geometry.attributes.position?.usage!==StaticDrawUsage)continue;
        const bound=o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere;
        if(!bound||bound.isEmpty())continue;
        sphere.copy(bound).applyMatrix4(o.matrixWorld);
        const range=sphere.distanceToPoint(camera.position);
        if(range<(o.castShadow?700:175)||view.intersectsSphere(sphere))continue;
        distant.push({o,task,range});queue.delete(o)
      }
      distant.sort((a,b)=>a.range-b.range)
    }
    stats.deferred=distant.length;
    stats.deferredBytes=distant.reduce((n,item)=>n+item.task.bytes,0);
    // The upload budget is per interactive frame. During loading yield on
    // elapsed time instead of idling an entire frame for every small batch.
    let slice=performance.now();
    while(queue.size){
      flush(true);
      if(queue.size&&performance.now()-slice>8){await g.yieldFrame();slice=performance.now()}
    }
    stats.uploadDoneMs=performance.now()-started;
    await Promise.all([main,extra,offscreen]);geo.dispose();
    for(const {o,task} of distant)queue.set(o,task);
    stats.queued=queue.size;stats.totalPrimeMs=performance.now()-started
  }
  const reset=()=>queue.clear();
  g.events.on('render:lost',reset);
  return {prime,stats,mesh,texture,composite,flush}
}
