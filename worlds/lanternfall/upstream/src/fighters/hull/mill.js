import * as T from 'three';
import {noiseMap} from './finish.js';
import {v} from '../shape.js';
const M=T.Matrix4;
export const silver=0xb5bab7,brass=0xc28b4f,copper=0x9f5836,ti=0x637080,oxide=0x374452,carbon=0x19222c,well=0x090e15;
export const yAxis=v(0,1,0),zAxis=v(0,0,1),xAxis=v(1,0,0);
export const pose=(pos,normal=yAxis,front=zAxis)=>{
 const y=normal.clone().normalize();
 const x=y.clone().cross(front).normalize();
 if(x.lengthSq()<.01)x.crossVectors(y,yAxis).normalize();
 return new M().makeBasis(x,y,x.clone().cross(y)).setPosition(pos);
};
export function colours(){
 const map=noiseMap();
 const mat=(m,r)=>{
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:r,metalness:m});
  metal.onBeforeCompile=s=>{
    s.uniforms.washMap={value:map};
    s.vertexShader='varying vec3 partPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npartPos=position;');
    s.fragmentShader='varying vec3 partPos;uniform sampler2D washMap;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 uWash=vec2(partPos.x-.84*partPos.y,partPos.z+.33*partPos.y);
      vec4 mottle=texture2D(washMap,uWash*vec2(.077,.031));
      vec4 scratch=texture2D(washMap,uWash*.54);
      vec4 glint=texture2D(washMap,uWash*1.94);
      float pits=smoothstep(.739,.81,.28*mottle.r+.23*glint.g+.49*scratch.b);
      diffuseColor.rgb*=.51+.36*mottle.g+.23*scratch.r+.255*glint.r;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.187,.16,.123)+.126*glint.b,pits*.84+scratch.a*.61);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.16*(scratch.r-.5)+.11*(mottle.g-.5)-.24*pits,.16,.89);`);
  };
  return metal;
 };
 return {
   alloy:mat(.48,.414), enamel:mat(.22,.437), glass:mat(.34,.125),
   heat:new T.MeshStandardMaterial({color:0x632510,metalness:.26,roughness:.47,emissive:0xff4c0b}),
   glow:new T.MeshBasicMaterial({vertexColors:true,color:new T.Color().setScalar(3.14)})
 };
}
// Assemble the static machining into one indexed mesh per surface finish.
export class Mill{
 constructor(mats){
   this.mats=mats;this.surfaces=new Map();this.frame=new M();this.count=0;
 }
 at(pos,up,front){this.frame=pose(pos,up,front);return this;}
 model(geometry,c,m='alloy',transform=new M()){
   const g=geometry.applyMatrix4(new M().multiplyMatrices(this.frame,transform));
   const dst=this.surfaces.get(m)??{p:[],n:[],c:[],f:[]};
   this.surfaces.set(m,dst);
   const p=g.attributes.position,n=g.attributes.normal,ofs=dst.p.length/3,col=new T.Color(c);
   for(let j=0;j<p.count;j++){
     dst.p.push(p.getX(j),p.getY(j),p.getZ(j));dst.n.push(n.getX(j),n.getY(j),n.getZ(j));
     dst.c.push(col.r,col.g,col.b);
   }
   for(let j=0;j<(g.index?.count??p.count);j++)dst.f.push(ofs+(g.index?g.index.getX(j):j));
   ++this.count;return this;
 }
 turned(pos,rz,c,n=24,m='alloy',axis=yAxis){
   const g=new T.LatheGeometry(rz.map(([r,h])=>new T.Vector2(r,h)),n);
   return this.model(g,c,m,pose(pos,axis));
 }
 disk(pos,r,h,c,n=24,m='alloy',axis=yAxis){
   const b=Math.min(h*.24,r*.13,.012);
   return this.turned(pos,[[0,-h/2],[r-b,-h/2],[r,-h/2+b],[r,h/2-b],[r-b,h/2],[0,h/2]],c,n,m,axis);
 }
 ring(pos,r,b,c,m='alloy',axis=yAxis,n=28){
   return this.model(new T.TorusGeometry(r,b,6,n).rotateX(Math.PI*.5),c,m,pose(pos,axis));
 }
 bubble(pos,radii,c,m='alloy',n=24){
   return this.model(new T.SphereGeometry(1,n,n/2).scale(...radii).translate(...pos.toArray()),c,m);
 }
 plate(pos,w,h,d,b,c,m='alloy',cut=.14,rot=0){
   const x=w*.5-b,z=d*.5-b,r=Math.min(x,z)*cut*2;
   const path=new T.Shape([[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]].map(p=>new T.Vector2(...p)));
   const g=new T.ExtrudeGeometry(path,{depth:h-2*b,steps:1,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:1});
   g.translate(0,0,b-h*.5).rotateX(-Math.PI/2+rot).translate(...pos.toArray());
   return this.model(g,c,m);
 }
 line(a,b,r,c,m='alloy',n=8){
   const axis=b.clone().sub(a);
   return this.model(new T.CylinderGeometry(r,r,axis.length(),n),c,m,pose(a.clone().lerp(b,.5),axis));
 }
 hose(points,r,c,m='alloy',n=7){
   return this.model(new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*3,r,n,false),c,m);
 }
 compile(name){
   const group=new T.Group();group.name=name;group.userData.parts=this.count;
   for(const [k,o] of this.surfaces){
     const g=new T.BufferGeometry();
     for(const [key,data] of [['position',o.p],['normal',o.n],['color',o.c]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
     g.setIndex(o.f);
     this.mats[k].name=k;
     const m=new T.Mesh(g,this.mats[k]);
     m.name=name+' / '+k;m.castShadow=m.receiveShadow=k!=='glow';group.add(m);
   }
   return group;
 }
}
