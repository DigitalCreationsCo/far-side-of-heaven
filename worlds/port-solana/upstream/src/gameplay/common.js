import * as THREE from 'three';

export const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(n,max));
export const isLaunchPad=p=>p.kind==='port'&&p.radius>=36;
export const sq=(n)=>n*n;
export const d2=(a,b)=>sq(a.x-b.x)+sq(a.z-b.z);
export const angle=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
export const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export const point=p=>p?.isVector3?p.clone():Array.isArray(p)?new THREE.Vector3(...p):new THREE.Vector3(p.x,p.y,p.z);
export const seedOf=rng=>Math.floor(rng()*2147483647);
export function focus(game) {
  if (game.debug?.fixed||game.debug?.freecam||game.state==='title'||!game.player) return game.camera.position;
  return game.player.position;
}
export function land(game,x,z,y=2) {
  return game.physics?.groundAt?.(x,z,y+1.8)?.y ?? game.city?.groundHeight?.(x,z) ?? y;
}
export function adjustMoney(game,amount) {
  const p=game.player;
  if(!p)return;
  const before=p.money||0;
  p.money=Math.max(0,before+amount);
  game.events.emit('money:changed',{money:p.money,amount:p.money-before});
}

// Reuse occupied buckets and the query scratch array. Queries are deliberately non-reentrant.
export class Grid {
  constructor(meters) {
    this.scale=1/meters;
    this.map=new Map();
    this.buckets=[];
    this.out=[];
  }
  clear(){for(const b of this.buckets)b.length=0;this.buckets.length=0}
  add(p,item) {
    const key=Math.floor(p.x*this.scale)*65536+Math.floor(p.z*this.scale);
    let b=this.map.get(key);
    if(!b)this.map.set(key,b=[]);
    if(!b.length)this.buckets.push(b);
    b.push(item);
  }
  near(p,r) {
    const s=this.scale, out=this.out;
    out.length=0;
    for(let x=Math.floor((p.x-r)*s), endX=Math.floor((p.x+r)*s);x<=endX;x++){
      for(let z=Math.floor((p.z-r)*s), endZ=Math.floor((p.z+r)*s);z<=endZ;z++){
        const b=this.map.get(x*65536+z);
        if(b)for(let j=0;j<b.length;j++)out.push(b[j]);
      }
    }
    return out;
  }
}

// Build samples along the original polyline so bridges and ramps retain their elevations.
export function path(points) {
  const verts=[],segments=[];
  let length=0;
  for(const p of points){
    const q=point(p),a=verts.at(-1);
    if(a){
      const len=Math.sqrt(d2(a,q));
      if(len<.02)continue;
      const dx=(q.x-a.x)/len,dz=(q.z-a.z)/len;
      segments.push({a,dx,dz,dy:(q.y-a.y)/len,start:length,len,h:Math.atan2(dx,dz)});
      length+=len;
    }
    verts.push(q);
  }
  return {verts,segments,length,first:verts[0],last:verts.at(-1)};
}
export function sample(line,s,out={}) {
  s=clamp(s,0,line.length);
  const arr=line.segments;
  let i=arr.length-1;
  while(i>0&&arr[i].start>s)i--;
  const seg=arr[i],f=s-seg.start;
  out.x=seg.a.x+seg.dx*f;out.y=seg.a.y+seg.dy*f;out.z=seg.a.z+seg.dz*f;
  out.h=seg.h;
  return out;
}
export function project(line,p,out={}) {
  let best=Infinity;
  for(const seg of line.segments){
    const x=p.x-seg.a.x,z=p.z-seg.a.z,t=clamp(x*seg.dx+z*seg.dz,0,seg.len);
    const dist=sq(x-t*seg.dx)+sq(z-t*seg.dz)+sq((p.y-seg.a.y-t*seg.dy)*.5);
    if(dist<best){best=dist;out.s=t+seg.start;out.error=dist;out.h=seg.h}
  }
  return out;
}
// The engine primes the main scene (including invisible nodes) into HDR.
// Private depth-composite scenes otherwise miss both the program compile
// and texture upload stages. The proxy shares all buffers with the live
// mesh, also covering a renderer restore without another draw call.
export function primeComposite(game,mesh) {
  if(!game.render?.composer?.addPass||game.params?.compile==='0')return;
  const proxy=new THREE.Mesh(mesh.geometry,mesh.material);
  proxy.name='Preload '+(mesh.name||'composite');
  proxy.visible=false;
  proxy.matrixAutoUpdate=false;
  game.scene.add(proxy);
}
export function prepare(game,mat) {
  game.render?.prepareMaterial?.(mat,{wetness:false});
  return mat;
}
