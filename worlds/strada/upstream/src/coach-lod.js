import {BufferAttribute,BufferGeometry,DoubleSide,Matrix4,Vector3} from 'three'

// Only the rear chase cameras use the compact draw. The geometric proof
// in tools/coach-lod.mjs covers every eye inside this sloping prism.
export const chasePrism=Object.freeze({x:.58,k:.405,lo:-.59,hi:.35,near:4.91,far:10.11})

// BEGIN generated chase ranges
// Each pair gives triangles to keep, then triangles to skip.
const ranges=[
  {vertices:86536,triangles:112860,hash:1216151064,visible:78671,steps:[
    8960,80,108,4,1,1,46,80,48,4,1,1,26,12,1,1,12,10,1,1,42,80,44,10,1,1,12,32,1,1,2,14,1,7,
    1,1,32,80,34,6,1,15,4,70,30,80,30,100,30,80,30,100,1,1,28,80,30,102,28,80,28,104,28,80,28,104,28,80,
    28,104,28,80,28,104,28,80,28,102,32,76,30,1,1,104,24,84,22,1,1,106,26,84,24,1,1,104,26,84,24,1,1,102,
    2,2,24,84,24,3,1,100,1,1,24,88,22,1,3,102,24,88,22,1,1,104,26,84,26,102,26,88,24,1,1,98,1,1,
    26,88,26,1,1,98,1,1,28,80,30,100,28,84,26,1,1,98,32,80,30,1,1,94,32,1,1,80,32,1,1,92,34,80,
    34,92,34,80,34,92,34,80,34,86,2,4,32,84,32,90,36,80,34,1,1,86,38,80,36,1,1,78,2,4,38,80,38,74,
    4,2,44,76,40,1,1,4,2,1,1,48,66,1,1,72,66,1,1,16,84,72,168,72,168,72,168,72,168,72,168,72,168,72,
    168,72,168,72,168,72,168,72,168,1,1,68,172,68,172,68,172,68,172,68,172,68,172,68,172,1,1,64,176,64,176,64,176,1,
    1,60,180,60,180,1,1,56,184,56,184,56,184,56,122,4,1,1,56,56,58,4,1,1,29,1,24,10,1,1,54,56,56,10,
    1,1,24,6,1,1,16,16,1,1,50,56,52,16,1,1,16,48,1,1,48,56,50,86,48,56,48,88,1,1,46,56,48,90,
    46,56,46,92,1,1,44,56,46,94,44,56,44,96,44,56,44,96,1,1,42,56,44,98,42,56,42,100,42,1,1,52,44,100,
    1,1,42,52,44,102,42,52,42,104,42,52,1,1,40,104,40,56,40,106,1,1,36,56,38,110,36,56,1,1,34,112,1,1,
    1,1,30,60,1,1,31,117,1,1,1,1,24,64,27,125,1,1,18,72,20,132,1,1,10,80,1,1,10,68,3596,3596,78,66,
    56,44,76,68,54,46,74,70,1,1,48,50,70,78,42,54,8,1,1,168,1,5,1,1,4,54,78,66,54,1,1,44,74,1,
    1,68,52,1,1,46,72,1,1,70,48,1,1,50,68,1,1,78,42,54,10,168,2,4,6,54,16,416,16,416,18,120,3583,2,
    2,1,2,4,1,13,2,4,62,44,50,48,48,48,47,49,46,52,40,2,1,53,2,2,1,1,32,64,32,64,30,68,28,68,
    30,64,3451,1,4,2,1,1,4,16,6,2,15,1,2,1,1,2,1,2,1,28,4,2,9,3,1,1,2,40,8,728,428,3,
    1,1,5,618,2,34,5,7,6,4,132,112,14,954,1124,4,8,1,10,1,1600,4,724,46,1,45,4,44,4,42,1,1,4,40,
    1,1,6,42,6,46,2,44,1,1,2,94,1,47,2,46,2,44,1,1,2,44,4,44,4,44,4,44,1,1,2,44,234,40,
    4,4,2,930,3,5,7,1,4,30,5,1,490,1352,2,44,4,44,4,42,6,40,1,1,6,42,1,1,4,46,2,44,4,94,
    2,46,2,46,2,44,4,44,4,44,4,44,4,44,4,44,234,43,7,934,3,3,1,1,8,32,7,1,486,1306,1280,1,1,1,
    1125,1,2,1,1,1,2910,7390,6424,18,1,1,72,14,1,1,76,6,1,1,2,2,1,1,78,6,5,1,80,2,1,1,1,1,
    86,2,1,1,1,1,5,1,4588,1,1,18,74,14,78,6,2,1,1,2,80,6,86,2,90,2,13927,1,
  ]},
  {vertices:97972,triangles:121302,hash:1414319959,visible:92634,steps:[
    8280,1,1,36,164,36,164,36,164,36,164,36,164,36,164,36,164,36,170,24,88,42,52,12,52,84,1,1,30,52,32,86,1,1,
    28,1,1,48,32,90,28,52,28,90,30,52,28,1,1,90,28,52,28,90,30,52,28,1,1,88,30,52,30,86,1,1,28,56,
    28,1,1,84,1,1,28,56,28,1,1,84,30,56,28,1,1,84,28,60,28,82,30,60,28,1,1,80,28,64,28,80,28,1,
    1,60,30,78,32,60,30,1,1,74,34,60,32,1,1,68,38,60,34,1,1,62,42,60,36,1,3,1,1,54,46,56,44,1,
    1,48,50,56,48,1,1,24,8,1,1,2,60,52,58,1,1,2,8,1,1,2,74,1,1,48,152,48,152,48,152,48,152,48,
    152,48,152,48,152,48,152,48,152,48,152,48,152,48,152,1,1,44,156,44,156,44,156,44,156,44,156,1,1,40,160,40,160,40,
    160,40,160,40,160,1,1,36,164,36,164,36,164,36,164,1,1,32,168,32,168,32,168,32,168,32,1,1,164,36,164,36,164,36,
    164,36,164,36,164,36,164,36,164,36,164,36,82,42,40,36,40,86,1,1,36,36,38,90,1,1,34,36,36,94,1,1,32,36,
    1,1,32,98,1,1,28,40,30,104,1,1,24,40,26,112,1,1,20,40,1,1,20,120,1,1,8,56,10,128,1,1,4,56,
    1,1,4,266,2496,2496,100,44,80,20,100,44,80,20,100,44,80,20,100,44,80,20,18,154,1,3,1,1,20,46,100,44,80,20,
    100,44,80,20,100,44,80,20,98,1,1,44,78,1,1,20,17,155,2,2,20,1,1,46,32,400,32,400,20,116,3485,1,5,1,
    4,2,1,1,2,12,4,2,60,1,2,7,1,25,2,2,2,2,53,45,50,48,48,1,1,44,51,45,50,48,44,5,1,44,
    2,4,40,1,1,2,1,45,2,2,44,1,1,48,1,1,44,48,2,2,1,1,40,1,1,52,44,1,3,1,1,41,2186,1,
    4,2,1,1,6,2,26,4,1,13,2,4,13,1,2,2,1,25,2,2,7,3,1,33,2,2,2,264,380,1,9,5,1,1,
    5,18,1,10,1,360,2,9,1,12,5,7,5,5,9,3,150,1,1,68,22,954,3478,42,8,40,8,40,8,38,1,1,8,38,
    10,36,1,1,8,1,1,36,8,1,1,42,4,44,6,42,8,42,6,42,6,40,1,1,6,40,8,40,6,1,1,40,8,40,
    1,1,6,40,204,840,10,10,286,16,1,1,14,6,1,1,24,4,1,1,36,2,1,1,70,156,1,1,3,1,9,1,20,34,
    24,56,24,56,24,30,2,6,2,6,3,5,2,1,1,4,2,7,1,7,1,8,1,5,1,1,5,1,16,660,2,1,1,10,
    2,32,4,6,10,2,8,4,8,2,20,1,1,6,4,6,8,2,16,66,1,1,2,2,1,1,22,16,6,68,1,1,26,16,
    6,1,1,42,6,1,1,40,8,40,8,38,10,38,10,36,12,36,1,1,8,42,4,44,4,1,1,42,1,1,4,1,1,42,
    6,42,6,40,8,40,8,40,8,40,8,40,8,40,204,840,10,10,286,16,16,6,26,4,36,1,1,2,72,156,12,1,23,34,
    24,56,24,56,24,31,1,6,2,6,4,4,4,4,2,6,4,4,2,8,2,1,1,2,6,1,17,660,1,1,2,10,1,34,
    3,6,1,1,8,2,8,4,8,2,17,1,4,6,4,6,8,2,10,1,5,66,2,1,1,2,6,1,17,16,6,68,2,1,
    25,16,324,1,4491,7324,396,1,173,4,1,1,138,2,1,1,4408,1060,132,1,7,116,570,4,140,2,142,1,146,1,4120,1060,136,1,
    3,230,
  ]},
  {vertices:79489,triangles:120296,hash:1550886121,visible:83511,steps:[
    7568,49,79,6,1,1,72,48,74,34,1,1,50,48,52,58,1,1,4,2,44,45,43,2,6,62,1,1,2,1,2,1,1,1,
    44,36,2,1,44,1,6,66,1,1,2,4,44,36,44,2,6,70,1,5,1,1,42,36,44,4,2,75,1,4,42,36,42,4,
    2,76,1,5,42,36,42,4,2,82,42,36,42,88,42,36,42,88,42,36,42,88,42,36,42,88,1,1,46,24,48,92,28,56,
    1,1,24,1,1,94,1,1,28,56,28,1,1,92,28,60,24,1,1,92,1,3,26,60,26,3,1,88,28,64,24,1,1,1,
    1,86,3,1,26,64,28,90,28,60,28,90,28,64,26,1,1,86,30,64,28,1,1,84,30,64,30,82,32,64,30,80,2,2,
    30,64,30,3,1,74,4,2,30,64,30,2,2,1,1,74,1,1,32,64,30,1,2,77,34,64,32,1,1,74,36,64,31,1,
    2,1,1,70,38,64,30,1,5,1,1,66,40,64,38,1,1,58,46,64,31,1,12,1,1,46,52,1,1,60,32,1,19,1,
    1,36,58,60,56,1,1,24,66,60,64,1,1,8,74,60,148,60,148,60,148,60,148,60,148,60,148,60,148,60,148,60,148,60,
    148,60,148,60,148,60,150,56,152,56,152,56,152,56,152,56,152,56,152,56,152,56,152,1,1,52,156,52,156,52,156,52,156,52,
    156,52,156,52,156,52,156,1,1,48,123,1,36,48,122,2,36,48,122,1,37,48,125,1,34,48,35,1,88,2,34,48,34,2,
    88,2,34,48,34,2,88,2,34,48,34,2,88,2,34,48,34,2,45,1,42,2,34,48,34,2,44,6,1,1,36,2,34,48,
    34,2,1,1,3,1,32,52,34,48,34,92,1,1,32,48,34,94,1,1,30,48,32,98,30,48,30,100,1,1,28,48,1,1,
    28,102,26,52,26,108,1,1,20,52,22,114,1,1,18,52,20,120,16,52,1,1,14,124,1,1,12,56,14,62,2704,2410,1,65,
    2,34,1,1,6,56,8,28,1,1,1,1,8,56,12,12,14,2,58,70,76,24,12,4,54,74,76,24,12,4,1,1,50,76,
    56,8,12,24,12,6,1,1,46,78,1,1,52,16,1,1,4,24,4,1,1,238,12,1,1,2,56,1,1,70,76,24,12,4,
    52,1,1,74,76,24,12,4,50,1,1,76,54,1,1,8,12,24,12,6,46,1,1,78,54,16,4,1,1,24,6,238,16,416,
    16,416,18,120,3201,1,4,4,1,13,2,4,63,37,2,2,54,44,52,44,51,45,50,48,48,46,50,48,48,48,45,1,2,48,
    44,2,1,49,2,2,1,1,36,52,2,6,36,60,36,60,36,1,1,56,38,60,2000,4,1,13,2,4,13,1,2,2,1,25,
    2,2,7,41,2,130,2,352,324,1,5,30,1,10,1,1,2,465,4,8,4,7,1,24,5,7,7,2,81,92,10,954,3236,44,
    1,1,2,42,1,1,4,42,6,42,6,40,1,1,6,38,1,1,8,44,4,44,4,92,1,1,2,44,1,1,2,44,4,44,
    4,44,4,42,1,1,4,42,6,44,4,44,214,800,4,2,117,3,430,1058,4,42,6,42,6,42,6,40,8,38,1,1,8,44,
    4,44,4,92,1,1,2,44,4,44,4,44,4,44,4,42,6,42,1,1,4,44,4,44,214,800,2,2,117,3,432,1014,5616,46,
    1,11,1,2,1,8,4,52,8,1,23,34,6,1,2,1,22,30,1,1,6,1,2,1,24,30,2,1,1,4,1,1,8,1,
    17,28,1,2,1,6,8,1,1,2,16,30,4,1,1,4,26,4,10,40,6,40,6,40,6,40,4,1,1,40,6,40,286,3,
    5,6,4,110,3,3,324,108,413,3,1476,198,244,34,2,10,2,10,4,8,4,52,32,34,32,30,36,30,4,4,28,28,4,6,
    10,2,16,30,6,4,26,4,10,40,6,40,6,40,6,40,6,40,6,40,282,1,9,5,3,114,3,3,324,108,413,3,1476,198,
    816,816,19054,1,1,10,12,1,53,1,1,1,13,1,1,10,1292,128,10628,2,44,8,1,1,3266,2,68,4,10,4,188,1,5,304,
    428,2,1,1,42,8,3268,2,1,1,66,4,10,4,188,1,7,302,428,4855,1,1,1,140,2,2,6,78,1,1,4,80,1,1,
    1,1317,4,144,1,1,1,1,2,78,6,80,4,4992,
  ]},
]
// END generated chase ranges

// Updating a Blender model without rebuilding its proof must fall back
// to full detail. Include both the actual positions and the index order.
export function coachHash(body){
  const p=body.attributes.position.array
  const words=new Uint32Array(p.buffer,p.byteOffset,p.length)
  let hash=2166136261
  for(let i=0;i<words.length;i++)hash=Math.imul(hash^words[i],16777619)
  const index=body.index.array
  for(let i=0;i<index.length;i++)hash=Math.imul(hash^index[i],16777619)
  return hash>>>0
}

const cache=new WeakMap(),views=new WeakMap()
const local=new Matrix4(),eye=new Vector3()

function subset(body,rule){
  // Copy exact source triangle runs in their original order. Vertex IDs
  // still address the paint, moving wing, seals and linkages as authored.
  const src=body.index.array,dst=new Uint32Array(3*rule.visible)
  let from=0,to=0
  for(let i=0;i<rule.steps.length;i+=2){
    const end=from+3*rule.steps[i]
    dst.set(src.subarray(from,end),to)
    to+=end-from
    from=end+3*rule.steps[i+1]
  }
  dst.set(src.subarray(from),to)
  return dst
}

function bind(owner,indices){
  const g=new BufferGeometry()
  // Share the live attribute dictionary as well as its buffers. Damage
  // can add glass or trim attributes on first contact and remove them
  // again on repair. Only the primitive index list differs here.
  g.attributes=owner.attributes
  // Cached and damage-aware shells share the same index array. Distinct
  // BufferAttributes give each owner its own GPU disposal lifetime.
  g.setIndex(new BufferAttribute(indices,1))
  g.boundingSphere=owner.boundingSphere
  g.boundingBox=owner.boundingBox
  function release(){
    owner.removeEventListener('dispose',release)
    cache.delete(owner)
    g.dispose()
  }
  owner.addEventListener('dispose',release)
  return g
}

function geometry(data,owner,indices){
  const rule=ranges[data.id],index=owner.index,position=owner.attributes.position
  if(!rule||position.count!==rule.vertices||index?.count!==3*rule.triangles)return
  let state=cache.get(owner)
  if(!state){
    state={compact:null,valid:false}
    cache.set(owner,state)
  }
  // A repaired clone receives fresh attribute revisions. Check it once
  // before allowing the short draw again, never in the steady-state loop.
  if(state.position!==position||state.index!==index||state.pv!==position.version||
     state.iv!==index.version||state.rule!==rule){
    state.valid=coachHash(owner)===rule.hash
    state.position=position;state.index=index
    state.pv=position.version;state.iv=index.version;state.rule=rule
    if(state.valid&&!state.compact)state.compact=bind(owner,indices??subset(owner,rule))
  }
  if(state.valid&&state.compact.attributes===owner.attributes)return state.compact
}

// Optional load-time preparation. Only the original STR1 owner pays
// for building the typed index array, even across vehicle changes.
export function prepareCoachView(data){
  if(data.lite||!data.body?.index)return
  return geometry(data,data.body)
}

function inChaseVolume(shell,camera){
  if(!camera?.isPerspectiveCamera||!shell.matrixWorld)return false
  const c=camera.matrixWorld.elements,s=shell.matrixWorld.elements
  // Protect against clipping a sheet ahead of the skipped detail. The
  // entire undeformed shell fits within 3.1 m of the origin.
  const dist=(c[12]-s[12])*c[8]+(c[13]-s[13])*c[9]+(c[14]-s[14])*c[10]
  if(dist<=camera.near+3.1)return false
  local.copy(shell.matrixWorld).invert()
  eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(local)
  const e=chasePrism,v=eye.y-e.k*eye.z
  return Math.abs(eye.x)<=e.x&&eye.z>=e.near&&eye.z<=e.far&&v>=e.lo&&v<=e.hi
}

// Bracket just the main render with this function and its returned
// restore callback. In particular, damage always receives the full shell.
export function beginCoachView(car,camera,eligible,panel){
  if(!eligible||!car?.visible||car.data.lite)return
  const {data,shell}=car,{material,geometry:owner}=shell
  const clone=owner!==data.body
  if(clone){
    if(panel?.car!==car||panel.damaged!==false||panel.disposed||
       panel.pristine!==data.body||panel.geometry!==owner||panel.material!==material)return
  }else if(material!==car.material)return
  if(!shell.visible||material.side!==DoubleSide||material.transparent||material.clippingPlanes||
     !material.depthTest||!material.depthWrite||material.alphaTest>0||material.wireframe||
     !owner.index||owner.drawRange.start||owner.drawRange.count<owner.index.count||
     !inChaseVolume(shell,camera))return
  const source=prepareCoachView(data)
  if(!source)return
  const compact=clone?geometry(data,owner,source.index.array):source
  if(!compact)return
  let view=views.get(car)
  if(view?.compact!==compact){
    view={compact,restore(){
      if(shell.geometry===compact)shell.geometry=owner
    }}
    views.set(car,view)
  }
  shell.geometry=compact
  return view.restore
}
