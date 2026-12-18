import * as T from 'three'

// A point contains XYZ, metric UV and optional road survey attributes. Duplicate
// vertices at hard edges so face normals remain crisp at curbs and coping stones.
class Faces {
 constructor(extra){ this.pos=[];this.uv=[];this.index=[];this.data=extra?[]:null }
 vertex(p) {
  this.pos.push(p[0],p[1],p[2])
  this.uv.push(p[3]??p[0],p[4]??p[2])
  if(this.data)this.data.push(p[5]||0,p[6]||0,p[7]||0,p[8]||0)
  if(this.colors)this.colors.push(this.tint.r,this.tint.g,this.tint.b)
 }
 face(a,b,c,d) {
  const n=this.pos.length/3
  this.vertex(a);this.vertex(b);this.vertex(c)
  if(d)this.vertex(d)
  if((b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2])){
   this.index.push(n,n+2,n+1); if(d)this.index.push(n,n+3,n+2)
  }else{
   this.index.push(n,n+1,n+2); if(d)this.index.push(n,n+2,n+3)
  }
 }
 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  if(this.data)g.setAttribute('survey',new T.Float32BufferAttribute(this.data,4))
  if(this.colors)g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.setIndex(this.index);g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
}
// Shadow passes consume a fixed prefix of the same immutable index buffer.
// Keep broad soffits and sunshades at every range, but stop redrawing clips,
// fins and seam covers in the distant cascades.
function casterRanges(g){
 const p=g.attributes.position.array,idx=g.index.array
 const tiers=[[],[],[]]
 for(let j=0;j<idx.length;j+=3){
  const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2]
  const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2]
  const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2]
  const area2=(v*z-w*y)**2+(w*x-u*z)**2+(u*y-v*x)**2
  tiers[area2>.72?0:area2>.036?1:2].push(idx[j],idx[j+1],idx[j+2])
 }
 idx.set(tiers[0]);idx.set(tiers[1],tiers[0].length)
 const count=tiers[0].length+tiers[1].length
 idx.set(tiers[2],count)
 g.userData.casterRanges=[idx.length,count,tiers[0].length,tiers[0].length]
}
function shellShadow(renderer,scene,camera,sun,geometry){
 geometry.drawRange.count=geometry.userData.casterRanges[sun.userData.psCascade??0]
}
function resetShadow(renderer,scene,camera,sun,geometry){
 geometry.drawRange.count=Infinity
}
export function batches(game,city,materials){
 const tiles=new Map()
 // Same material, shadow policy and collision semantics. Merge the static
 // hardware within its cell and carry the finish tint per vertex.
 const group={bed:'wet'}
 const colors={}
 for(const source of Object.keys(group)){
  const destination=group[source],mat=materials[destination]
  colors[source]=materials[source].color.clone()
  colors[destination]=mat.color.clone()
  mat.color.set(0xffffff);mat.vertexColors=true
  materials[source].dispose()
 }
 function add(source,a,b,c,d){
  const kind=group[source]||source
  // Join adjacent 200 m cells in the always-visible base layers. The expensive
  // furnishings use smaller independent tiles and are culled separately.
  // A super-long, narrow glass balustrade has a sphere spanning several
  // blocks behind the viewer. Smaller cells avoid drawing that glass.
  const size=kind==='ribbon'?200:kind==='shell'?400:800
  const k=kind+'/'+Math.floor(a[0]/size)+'/'+Math.floor(a[2]/size)
  let bucket=tiles.get(k)
  if(!bucket)tiles.set(k,bucket={kind,mesh:new Faces(kind==='cycle'||kind==='basin'||kind==='road'||kind==='walk'||kind==='curb'||kind==='smartway'||kind==='ribbon')})
  if(colors[source]){
   bucket.mesh.tint=colors[source]
   bucket.mesh.colors??=[]
  }
  bucket.mesh.face(a,b,c,d)
 }
 function flush(){
  const receivers=[]
  for(const [name,{kind,mesh}] of tiles){
   const g=mesh.geometry()
   const object=new T.Mesh(g,materials[kind==='gardenwalk'?'atrium':kind==='cycle'?'smartway':kind]); object.name='PS · '+name
   object.receiveShadow=true;object.castShadow=kind==='shell'||kind==='awning'
   if(kind==='shell'){
    casterRanges(g)
    object.onBeforeShadow=shellShadow;object.onAfterShadow=resetShadow
   }
   object.matrixAutoUpdate=false;city.group.add(object)
   if(!object.castShadow&&kind!=='basin'){
    g.computeBoundingBox()
    if(kind==='stator'||kind==='flux')casterRanges(g)
    receivers.push(object)
   }
   const tag={cycle:'sidewalk',gardenwalk:'skybridge',smartway:'road',ribbon:'road',atrium:'sidewalk',road:'road',walk:'sidewalk',promenade:'sidewalk',planted:'median',island:'sidewalk',lawn:'grass',landing:'dock',court:'lot'}[kind]
   if(tag)game.physics.addSurfaceMesh(g,null,{tag})
   city.stats.baseTriangles+=g.index.count/3
  }
  tiles.clear()
  // A sphere enclosing an 800 m strip frequently contains the camera
  // despite the entire strip being behind it. Reject these flat tiles
  // by their actual footprint. Keep all casters for the sun cascades.
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),previous=new T.Matrix4()
  game.onBeforeRender(()=>{
   const c=game.camera
   c.updateMatrixWorld()
   matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
   if(matrix.equals(previous))return
   previous.copy(matrix)
   frustum.setFromProjectionMatrix(matrix)
   // Allow the renderer to jitter the lens after this callback.
   for(const p of frustum.planes)p.constant+=6
   for(const mesh of receivers){
    const {geometry:g}=mesh,box=g.boundingBox
    mesh.visible=frustum.intersectsBox(box)
    if(!mesh.visible||!g.userData.casterRanges)continue
    // At cruising height small trim triangles fall below a pixel.
    // Only nonstructural lighting channels and their mounting rails
    // shorten the index prefix. Deck, paving and collision stay intact.
    const height=c.position.y-box.max.y
    const tier=height>266?2:height>132?1:0
    g.drawRange.count=g.userData.casterRanges[tier]
   }
  })
 }
 return {add,flush}
}
export function wall(add,kind,a,b,bottom,top) {
 const L=Math.hypot(a[0]-b[0],a[1]-b[1])
 add(kind,[a[0],bottom,a[1],0,bottom],[b[0],bottom,b[1],L,bottom],[b[0],top,b[1],L,top],[a[0],top,a[1],0,top])
}
export function surface(game,name,base,opts={}){
 if(game.materials?.list().includes(name))return game.materials.make(name,{meters:true,side:T.DoubleSide,...opts})
 const material=new T.MeshStandardMaterial({color:opts.color??base,side:T.DoubleSide,roughness:.83})
 return game.render.prepareMaterial(material,opts)
}
