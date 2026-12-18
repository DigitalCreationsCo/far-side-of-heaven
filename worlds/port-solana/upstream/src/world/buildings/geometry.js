import * as THREE from 'three';
import {Parts} from './prefabs.js';
import {shadowRange,fullRange} from './shadows.js';

// Metres in a local right-handed frame. A face looks along +z. Loop order is
// clockwise as seen from overhead, walking from the left to the right of the facade.
export const WALL=0, METAL=1, PAVING=2, ROOF=3, CLAD=4, TURF=5, NEON=6, BEACON=7,
  SIGN=9, LIT=10, GLASS=11, OFFICE=12, POOL=13, DARK=14, BLOCK=15, BLEED=16, MURAL=17, SOFFIT=18, SCREEN=20, SHUTTER=21, RAIL=22, MEMBRANE=23, GRAVEL=24, CANVAS=25, CROWN=26;
export const COMPUTE=36,CERAMIC=37,SMART=38,STONE=39,ARC=40,STRIP=41,ION=42,FIELD=43,BRONZE=44,HOLO=45,ART_SHELL=63;
export const white=0xeae5da, ink=0x253239, chalk=0xcfc9bb, silver=0x969d99, tar=0x5b5a57;
const palette = new Map();
function colour(c){
  let rgb=palette.get(c);
  if(!rgb){
    const v = new THREE.Color(c);
    rgb = [v.r*255+.5,v.g*255+.5,v.b*255+.5];
    palette.set(c,rgb);
  }
  return rgb;
}
const stride=28;
class Batch {
  constructor(){ this.count=0; this.resize(1024); }
  resize(n){
    const old=this.bytes;
    this.buffer=new ArrayBuffer(n*stride);
    this.floats=new Float32Array(this.buffer);
    this.bytes=new Uint8Array(this.buffer);
    this.signed=new Int8Array(this.buffer);
    if(old)this.bytes.set(old);
    this.capacity=n;
  }
  face(f,a,b,c,d,col,kind,u,v,s,t){
    if(this.count+4>this.capacity)this.resize(this.capacity*2);
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],
          ex=d[0]-a[0],ey=d[1]-a[1],ez=d[2]-a[2];
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
    const area=Math.sqrt(nx*nx+ny*ny+nz*nz);
    const k=127/(area||1);
    // Sort the index buffer by projected importance. Small furnishings stay
    // in the first cascade, large slabs and silhouettes reach the fourth.
    const tier=f.b.casterTier(kind,area,Math.min(dx*dx+dy*dy+dz*dz,ex*ex+ey*ey+ez*ez));
    this.bytes[this.count*stride+23]=tier;
    const X=Math.round(k*(nx*f.c+nz*f.s)),Y=Math.round(k*ny),Z=Math.round(k*(nz*f.c-nx*f.s));
    const rgb=colour(col),floats=this.floats,bytes=this.bytes,norm=this.signed;
    for(let i=0;i<4;i++){
      const p=i===0?a:i===1?b:i===2?c:d;
      const j=this.count++*7,h=j*4;
      floats[j]=f.x+p[0]*f.c+p[2]*f.s;
      floats[j+1]=f.y+p[1];
      floats[j+2]=f.z+p[2]*f.c-p[0]*f.s;
      floats[j+3]=i===1||i===2?s:u;
      floats[j+4]=i>1?t:v;
      norm[h+20]=X; norm[h+21]=Y; norm[h+22]=Z;
      bytes[h+24]=rgb[0]; bytes[h+25]=rgb[1]; bytes[h+26]=rgb[2];bytes[h+27]=kind;
    }
  }
  finish(){
    const n=this.count;
    const g=new THREE.BufferGeometry();
    // Deinterleave packed normal/colour into compact attributes for WebGL.
    const pos=new Float32Array(n*3), uv=new Uint16Array(n*2);
    const normal=new Int8Array(n*3),color=new Uint8Array(n*3),code=new Uint8Array(n);
    const index=n<=65536?new Uint16Array(n*1.5):new Uint32Array(n*1.5);
    const F=this.floats,B=this.bytes,N=this.signed;
    for(let i=0;i<n;i++){
      const j=i*7,h=i*stride,t=i*3;
      pos[t]=F[j];pos[t+1]=F[j+1];pos[t+2]=F[j+2];
      uv[i*2]=THREE.DataUtils.toHalfFloat(F[j+3]);uv[i*2+1]=THREE.DataUtils.toHalfFloat(F[j+4]);
      normal[t]=N[h+20];normal[t+1]=N[h+21];normal[t+2]=N[h+22];
      color[t]=B[h+24];color[t+1]=B[h+25];color[t+2]=B[h+26];code[i]=B[h+27];
    }
    const buckets=[0,0,0,0,0];
    for(let i=0;i<n;i+=4)buckets[B[i*stride+23]]+=6;
    const [large,medium,small,near]=buckets;
    const cursor=[0,large,large+medium,large+medium+small,large+medium+small+near];
    g.userData.cascades=[cursor[4],cursor[3],cursor[2],cursor[1]];
    for(let i=0;i<n;i+=4){
      const tier=B[i*stride+23];let j=cursor[tier];
      index[j++]=i;index[j++]=i+1;index[j++]=i+2;
      index[j++]=i;index[j++]=i+2;index[j++]=i+3;
      cursor[tier]=j;
    }
    g.setIndex(new THREE.BufferAttribute(index,1));
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float16BufferAttribute(uv,2));
    g.setAttribute('normal',new THREE.BufferAttribute(normal,3,true));
    g.setAttribute('color',new THREE.BufferAttribute(color,3,true));
    g.setAttribute('finish',new THREE.BufferAttribute(code,1));
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
}

export class Builder{
  constructor(api,lod){
    this.api=api;this.lod=lod;this.batches={};this.parts={};this.compact=api.compact&&lod<2;
    this.phys=lod===2 && !api.sealed;
  }
  // Each tier is a prefix of the previous one. Slot four contains relief,
  // light guides and glazing that never contribute to the caster silhouette.
  casterTier(kind,area,widthSq){
    if(this.shaftTrim || (this.podium && kind>=46 && kind<=61) ||
       kind===NEON || kind===BEACON || kind===SIGN || kind===LIT || kind===CROWN ||
       (kind>=ARC && kind<=FIELD) || kind===62 || kind>=64)return 4;
    // The Core occupies a single tile. Keep its ceramic arches, plinths
    // and primary ribs, leaving out the sheathing and recessed service bays.
    if(this.core && (kind===BRONZE || (area<122 && kind!==STONE)))return 4;
    // A long mullion can have a large area and a subpixel width. Bound
    // the smaller of the two projected dimensions as well. Mid-distance
    // tiles never need fine detail, even when they reach a near receiver.
    if(area<.82 || widthSq<.09)return 4;
    if(this.lod===1 && (area<18 || widthSq<2.89))return 4;
    if(area<5.5 || widthSq<1.04)return 3;
    if(area<18 || widthSq<2.89 || this.action && this.action[0]!==6)return 2;
    return area<60 || widthSq<12.25 ? 1 : 0;
  }
  batch(k){
    const name=(k===FIELD||k===HOLO)?'field':k===POOL?'pool':this.lod===2?'distant':k===GLASS?'rooms':k===OFFICE?'office':k===RAIL?'railing':'fabric';
    return this.batches[name]??=new Batch();
  }
  prefab(name){
    const moving=!!this.action,key=moving?'port_'+name:name;
    return this.parts[key]??=new Parts(name,moving);
  }
  finish(group){
    // World-space batches have identity transforms. A 1 km shaft's sphere
    // can touch every sun tile, even when the whole shaft lies outside it.
    // Keep the standard sphere test for the eye and tighten only the sun.
    const shadow=this.api.game?.render?.sun?.shadow;
    const intersects=this.api.casterTest??=function(frustum){
      return frustum.intersectsObject(this) &&
        (!shadow?.rendering || frustum.intersectsBox(this.geometry.boundingBox));
    };
    const register=(name,mesh)=>{
      mesh.name='Architecture / '+name;mesh.userData.finish=name;
      mesh.matrixAutoUpdate=false;
      mesh.castShadow=this.lod<2 && mesh.geometry.userData.cascades[0]>0 &&
        (name==='fabric'||name==='parts'||name==='motion');
      if(mesh.castShadow){
        mesh.intersectsFrustum=intersects;
        mesh.onBeforeShadow=shadowRange;
        mesh.onAfterShadow=fullRange;
      }
      mesh.receiveShadow=this.lod<2;
      mesh.userData.shadow=mesh.castShadow?'both':mesh.receiveShadow?'receive':'none';
      const g=mesh.geometry;
      const bytes=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index.array.byteLength)+(mesh.instanceMatrix?.array.byteLength??0);
      group.userData.bytes=(group.userData.bytes??0)+bytes;
      group.add(mesh);
      if(!this.api.compact)this.api.stats.bytes+=bytes;
    };
    for(const [name,b] of Object.entries(this.batches))register(name,new THREE.Mesh(b.finish(),this.api.materials[name]));
    for(const parts of Object.values(this.parts)){
      const key=parts.moving?'motion':'parts';
      register(key,parts.finish(this.api.materials[key]));
    }
    this.batches={};
  }
}

export class Frame {
  constructor(builder,x,y,z,angle){
    this.b=builder;this.x=x;this.y=y;this.z=z;this.angle=angle;
    this.s=Math.sin(angle);this.c=Math.cos(angle);
    this.near=builder.lod===0;this.mid=builder.lod<2;this.plan=builder.phys;
  }
  at(x,y,z,rot=0){
    return new Frame(this.b,this.x+x*this.c+z*this.s,this.y+y,this.z+z*this.c-x*this.s,this.angle+rot);
  }
  point(x,y,z){return [this.x+x*this.c+z*this.s,this.y+y,this.z+z*this.c-x*this.s];}
  quad(a,b,c,d,col,kind=WALL,w=1,h=1,u=0,v=0){
    let finish=kind;
    if(kind===GLASS||kind===OFFICE){
      const use=kind===GLASS?this.b.roomUse:this.b.officeUse;
      finish=64+32*(use??0)+(this.b.address??0);
      v+=Math.round((this.y+a[1])/(use===2?3.82:3.21));
    }
    this.b.batch(kind).face(this,a,b,c,d,col,finish,u,v,w+u,h+v);
  }
  wall(x,y,z,w,h,col,kind=WALL,u=w,v=h){
    if(this.b.compact&&kind!==FIELD&&kind!==HOLO&&u===w&&v===h&&w>0&&h>0&&(this.near&&(kind===METAL||kind===WALL)||kind===SCREEN||kind>=COMPUTE)){
      this.b.prefab('panel').emit(this,x,y+h*.5,z,w,0,0,0,h,0,0,0,1,w*h,colour(col),kind);
      return;
    }
    const l=x-w/2,r=x+w/2;
    this.quad([l,y,z],[r,y,z],[r,y+h,z],[l,y+h,z],col,kind,u,v);
  }
  deck(x,y,z,w,d,col,kind=PAVING){
    if(this.b.compact&&(kind===ROOF||kind===PAVING||kind===SCREEN||kind>=COMPUTE)){
      this.b.prefab('panel').emit(this,x,y,z,w,0,0,0,0,-d,0,1,0,w*d,colour(col),kind);
      return;
    }
    const l=x-w/2,r=x+w/2,a=z+d/2,b=z-d/2;
    this.quad([l,y,a],[r,y,a],[r,y,b],[l,y,b],col,kind,w,d);
  }
  // Bottom Y, centre XZ. Bit mask: front/right/back/left/top/bottom.
  box(x,y,z,w,h,d,col,k=WALL,faces=63){
    if((this.b.compact||this.b.action)&&w>0&&h>0&&d>0&&k!==GLASS&&k!==OFFICE&&k!==POOL&&
      (faces===63||faces===31||faces===27||faces===59||faces===11||faces===47||faces===15||faces===49)){
      this.b.prefab(faces===15?'sleeve':'box').emit(this,x,y+h*.5,z,w,0,0,0,h,0,0,0,d,Math.max(w*h,d*h,w*d),colour(col),k);
      return;
    }
    const l=x-w/2,r=x+w/2,a=z+d/2,b=z-d/2,t=y+h;
    const A=[l,y,a],B=[r,y,a],C=[r,y,b],D=[l,y,b],E=[l,t,a],F=[r,t,a],G=[r,t,b],H=[l,t,b];
    if(faces&1)this.quad(A,B,F,E,col,k,w,h);
    if(faces&2)this.quad(B,C,G,F,col,k,d,h);
    if(faces&4)this.quad(C,D,H,G,col,k,w,h);
    if(faces&8)this.quad(D,A,E,H,col,k,d,h);
    if(faces&16)this.quad(E,F,G,H,col,k,w,d);
    if(faces&32)this.quad(D,C,B,A,col,k,w,d);
  }
  prism(loop,y,h,col,k=WALL,roof=col,under=false){
    const n=loop.length;
    for(let i=0;i<n;i++){
      const [x,z]=loop[i],[X,Z]=loop[(i+1)%n],w=Math.hypot(X-x,Z-z);
      this.quad([x,y,z],[X,y,Z],[X,y+h,Z],[x,y+h,z],col,k,w,h);
      if(roof!=null)this.quad([x,y+h,z],[X,y+h,Z],[0,y+h,0],[0,y+h,0],roof,k,w,1);
      if(under)this.quad([X,y,Z],[x,y,z],[0,y,0],[0,y,0],col,k,w,1);
    }
  }
  // Closed rectangular tube. X is the transverse direction, Y the span.
  beam(a,b,width,depth,col,kind=METAL){
    const [x,y,z]=a,[X,Y,Z]=b,dx=X-x,dy=Y-y,dz=Z-z;
    const len=Math.hypot(dx,dy,dz),plan=Math.hypot(dx,dz);
    if(len<.001)return;
    const c=plan>1e-6?dz/plan:1,s=plan>1e-6?-dx/plan:0;
    const u=c*width,v=s*width,t=-s*dy/len*depth,h=-plan/len*depth,k=c*dy/len*depth;
    if(this.b.compact){
      this.b.prefab('box').emit(this,(x+X)/2,(y+Y)/2,(z+Z)/2,
        u,0,v,dx,dy,dz,t,h,k,len*Math.max(width,depth),colour(col),kind);
    }else{
      const corners=[[1,1],[1,-1],[-1,-1],[-1,1]];
      const ring=p=>corners.map(([a,b])=>[p[0]+(u*a+t*b)*.5,p[1]+h*b*.5,p[2]+(v*a+k*b)*.5]);
      const A=ring(a),B=ring(b);
      for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(A[i],A[j],B[j],B[i],col,kind,i%2?width:depth,len);}
    }
  }
  mould(name,x,y,z,w,h,d,col,kind=METAL){
    if(name==='dish'||name==='pod'||name==='bud'){
      if(!this.mid&&!this.b.mega)name='plinth';
      else if(!this.near)name+='Mid';
    }
    if(this.b.api.compact)this.b.prefab(name).emit(this,x,y,z,w,0,0,0,h,0,0,0,d,Math.max(w*h,w*d,h*d),colour(col),kind);
  }
  // A rectangular panel spanning the local X axis, with the high edge at -Z.
  pitch(x,y,z,w,run,rise,col,kind=METAL){
    const length=Math.hypot(run,rise);
    if(this.b.compact)this.b.prefab('panel').emit(this,x,y+rise*.5,z-run*.5,
      w,0,0,0,rise,-run,0,run/length,rise/length,w*length,colour(col),kind);
  }
  ring(x,y,z,r,col,kind=METAL){
    if(this.b.compact)this.b.prefab('ring').emit(this,x,y,z,r,0,0,0,r,0,0,0,r,r*r,colour(col),kind);
  }
  // Cylindrical or tapered members between arbitrary endpoints.
  rod(a,b,r,col,k=METAL,sides=6,r2=r){
    const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],len=Math.hypot(ax,ay,az);
    if(len<.0001)return;
    const v=new THREE.Vector3(ax/len,ay/len,az/len);
    const p=new THREE.Vector3(0,1,0);
    if(Math.abs(v.y)>.97)p.set(1,0,0);
    const q=p.clone().cross(v).normalize();p.crossVectors(q,v);
    const profile=sides===10&&r2===r*.91?'fan':
      r!==r2?null:sides===4?'bar':sides===6?'pipe':sides===8||sides===10?'round':null;
    if((this.b.compact||this.b.action)&&profile){
      this.b.prefab(profile).emit(this,a[0]+ax*.5,a[1]+ay*.5,a[2]+az*.5,
        p.x*r,p.y*r,p.z*r,ax,ay,az,-q.x*r,-q.y*r,-q.z*r,len*r,colour(col),k);
      return;
    }
    let A,B;
    for(let i=0;i<=sides;i++){
      const t=i*2*Math.PI/sides,c=Math.cos(t),s=Math.sin(t),
        x=p.x*c+q.x*s,y=p.y*c+q.y*s,z=p.z*c+q.z*s,
        C=[a[0]+r*x,a[1]+r*y,a[2]+r*z],D=[b[0]+r2*x,b[1]+r2*y,b[2]+r2*z];
      if(i){
        this.quad(A,C,D,B,col,k,r,len);
        if(r2>.035)this.quad(B,D,b,b,col,k);
      }
      A=C;B=D;
    }
  }
  sign(id,x,y,z,w,h,col=white,lit=true){
    if(!this.mid)return;
    const [u,v,du,dv]=this.b.api.signs.uv(id);
    this.wallUV(x,y,z,w,h,col,lit?LIT:id.startsWith('mural')?MURAL:SIGN,u,v,du,dv);
  }
  wallUV(x,y,z,w,h,col,k,u,v,du,dv){
    const l=x-w/2,r=x+w/2;
    this.quad([l,y,z],[r,y,z],[r,y+h,z],[l,y+h,z],col,k,du,dv,u,v);
  }
  rect(x,y,z,w,h,d,tag='building'){
    if(!this.plan)return;
    this.b.api.game.physics?.addBox({center:this.point(x,y+h/2,z),half:[w/2,h/2,d/2],rotY:this.angle,tag});
  }
  surface(x,y,z,w,d,tag='roof',rise=0){
    if(!this.plan)return;
    const v=this.b.api.surfaces;
    const a=this.point(x-w/2,y,z+d/2),b=this.point(x+w/2,y,z+d/2),
      c=this.point(x+w/2,y+rise,z-d/2),d0=this.point(x-w/2,y+rise,z-d/2);
    (v[tag]??=[]).push(...a,...b,...c,...a,...c,...d0);
  }
  lamp(x,y,z,color=0xffc892,intensity=16,range=7){
    if(this.plan)this.b.api.game.render.lights?.addStatic({position:this.point(x,y,z),color,intensity,range,nightOnly:true});
  }
  plant(x,y,z,kind='street_palm'){
    if(!this.plan)return;
    const [X,Y,Z]=this.point(x,y,z);
    this.b.api.gardens.push({x:X,y:Y,z:Z,kind});
  }
  park(x,y,z,kind='lot',angle=0){
    if(!this.plan)return;
    const [X,Y,Z]=this.point(x,y,z);
    this.b.api.game.city.parkingSpots?.push({x:X,y:Y,z:Z,heading:this.angle+angle,kind});
  }
}
export function round(w,d,r,steps=4){
  const loop=[];
  for(let i=0;i<4;i++){
    const cx=i===0||i===3?-w/2+r:w/2-r, cz=i<2?d/2-r:-d/2+r;
    for(let j=0;j<=steps;j++){
      const theta=(i-1+j/steps)*Math.PI/2;
      loop.push([cx+r*Math.sin(theta),cz+r*Math.cos(theta)]);
    }
  }
  return loop;
}
export function sides(f,w,d,draw){
  draw(f.at(0,0,d/2),w,0);
  draw(f.at(w/2,0,0,Math.PI/2),d,1);
  draw(f.at(0,0,-d/2,Math.PI),w,2);
  draw(f.at(-w/2,0,0,-Math.PI/2),d,3);
}
