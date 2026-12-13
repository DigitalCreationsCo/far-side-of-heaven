// Low-cost geometric proxies for blocking the flight path before each model lands.
import * as T from 'three';
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const noop=()=>{};
function mesh(g,c,p,s,em=0){
 const o=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.38,metalness:.26,emissive:em}));
 o.position.copy(p);o.scale.copy(s);return o;
}
function sphere(c,p,s,em){return mesh(new T.SphereGeometry(1,24,12),c,p,s,em)}
function stubShip(type,l) {
 const ship=new T.Group(), a={}, big=l>100, foe=['hollow','flagship','sister','escort'].includes(type);
 const r=l*(big?.08:.23), off=l*(big?.047:.108), h=r*(big?.75:.36), c=foe?0x75534b:0xb7c6cf, e=foe?0xff541e:0x26adff;
 ship.name='blocking-'+type;
 ship.add(sphere(c,vec(),vec(r,h,l*.5)),sphere(foe?0xa35333:0x294694,vec(0,0,l*.12),vec(r*1.8,h*.37,l*.21)));
 a.cockpit=vec(0,h*.96,-l*.2);ship.add(sphere(0x283b57,a.cockpit,vec(r*.29,h*.54,l*.09)));
 a.engines=[-off,off].map(x=>vec(x,0,l*.49));
 for(const p of a.engines){ship.add(sphere(0x364157,vec(p.x,0,l*.31),vec(h*.56,h*.52,l*.18)),sphere(0x000000,p,vec(h*.4,h*.4,h*.2),e));}
 a.rcs=Array.from({length:16},(_,i)=>vec((i%2?1:-1)*r*.7,(i&2?1:-1)*h*.7,((i>>2)-1.5)*l*.2));
 a.rcsDirs=a.rcs.map(p=>p.clone().setZ(0).normalize());
 a.muzzle=vec(0,0,-l*.5);a.laser=vec(0,h,0);a.bay=vec(0,-h,l*.03);a.nozzle=vec(0,0,l*.5);
 a.turrets=a.rcs;a.bays=a.rcs.slice(0,4);a.spinal=vec(0,-h,-l*.5);a.reactor=vec(0,0,.29*l);
 const set=Object.fromEntries('wings bayDoors gear throttle damage spin launch radiatorHeat breakup'.split(' ').map(k=>[k,noop]));
 ship.userData={anchors:a,set,stub:true};return ship;
}
export async function createFighters(){
 return {makeWarden:()=>stubShip('warden',19),makeHollow:()=>stubShip('hollow',22),makeMissile:()=>stubShip('missile',4),
 swarm(kind,count){
  const g=new T.OctahedronGeometry(1).scale(5,2,9);
  const object=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:kind==='hollow'?0xa15638:0xcce0ff}),count);object.frustumCulled=false;
  const m=new T.Matrix4(),s=vec(1,1,1);
  return {object,setPose(i,pos,quat){object.setMatrixAt(i,m.compose(pos,quat,s));object.instanceMatrix.needsUpdate=true}};
 }};
}
export async function createWarden(){return {ships:{carrier:stubShip('carrier',1400),frigates:Array.from({length:6},()=>stubShip('frigate',415))},update:noop}}
export async function createHollow(){return {ships:{flagship:stubShip('flagship',2200),sister:stubShip('sister',2200),escorts:Array.from({length:6},()=>stubShip('escort',410))},update:noop}}
export async function createPlanets(){
 const far=new T.Group(),bodies={};
 for(const [name,r,c] of [['giant',60000000,0xcba37e],['volcano',1720000,0xbc923f],['ocean',6371000,0x237599]]){
   const obj=sphere(c,vec(-r*.6,-r*.7,-r*2),vec(r,r,r));obj.name=name;obj.visible=name==='giant';obj.radius=r;obj.userData.radius=r;far.add(obj);bodies[name]=obj;
 }
 const ring=new T.Group(),ground=new T.Group();
 for(let i=0;i<38;i++){const p=vec(Math.sin(i*13.7)*60,Math.cos(i*8.92)*37,-i*5);ring.add(mesh(new T.IcosahedronGeometry(1,1),0xbadcef,p,vec(2,4,3)))}
 return {far,bodies,near:{rings:()=>ring,volcanoTerrain:()=>ground},update:noop};
}
export async function createAtmosphere(){return {near:new T.Group(),setState:noop,skyColor:()=>new T.Color(0x608adb)}}
export async function createSky(){
 const far=new T.Group(),p=[];let x=73463;const rand=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<10000;i++)p.push(...vec(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(3e8).toArray());
 const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3));
 far.add(new T.Points(g,new T.PointsMaterial({size:1,sizeAttenuation:false,color:0xe7f6ff})));
 return {far,sunDir:vec(.54,.61,.45).normalize(),sunColor:new T.Color(0xffe3be),setFold:noop};
}
export async function createVFX(){return {near:new T.Group(),update:noop,setEvents:noop}}
export async function renderAudio(cues,{duration,sampleRate}){return {left:new Float32Array(duration*sampleRate),right:new Float32Array(duration*sampleRate)}}