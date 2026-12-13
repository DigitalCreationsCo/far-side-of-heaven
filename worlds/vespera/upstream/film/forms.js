import * as T from './vendor/three.module.js';

export const TAU = Math.PI * 2;
export const V = (x,y,z) => new T.Vector3(x,y,z);
export const {sin,cos,abs,pow,PI,sqrt,min,max} = Math;
let seed = 908211;
export function random(a=0,b=1){
    seed = (1664525 * seed + 1013904223) >>> 0;
    return a + (b-a) * seed / 4294967296;
}
// Local detail passes keep the seeded city layout independent of their part count.
export function variation(start,build){
    const store=seed;
    seed=start>>>0;
    try{build()}finally{seed=store}
}
export const pick = a => a[Math.floor(random(0,a.length))];
export const Q = (axis,a) => new T.Quaternion().setFromAxisAngle(axis,a);
export const Y = V(0,1,0), Z = V(0,0,1), X = V(1,0,0);
export const rot = a => Q(Y,a);
export const polar = (a,r,h=0) => V(r*sin(a),h,r*cos(a));
export const color = (hex,k=1) => (hex.isColor?hex.clone():new T.Color(hex)).multiplyScalar(k);
export const ice = 0x76faff, gold = 0xffbf66, coral = 0xff6049, ivory = 0xe8edf0,
    steel = 0x536880, night = 0x1c283e, brass = 0xbe8854, glass = 0x2b5771;
const primitives = {
    cube:new T.BoxGeometry(), drum:new T.CylinderGeometry(1,1,1,28),
    pipe:new T.CylinderGeometry(1,1,1,7), ball:new T.SphereGeometry(1,16,10),
    stone:new T.IcosahedronGeometry(1,0), gem:new T.DodecahedronGeometry(1),
    basalt:new T.CylinderGeometry(1,0.82,1,6,1), leaf:new T.IcosahedronGeometry(1,1)
};
const up = new T.Vector3(0,1,0);
const empty = new T.Quaternion();

// Pack repeated parts into per-primitive instance buffers. Unique skins share one indexed mesh.
export class Kit {
    constructor(material){
        this.mat=material;
        this.pieces={};
        this.p=[];this.n=[];this.t=[];this.c=[];this.ix=[];this.m=[];
    }
    add(shape,p,s,col,q=empty,mode=0,k=0,l=0) {
        let list=this.pieces[shape]??={mat:[],rgb:[],info:[]};
        new T.Matrix4().compose(p,typeof q==='number'?rot(q):q,s).toArray(list.mat,list.mat.length);
        color(col).toArray(list.rgb,list.rgb.length);
        list.info.push(shape==='drum'&&mode===1?7:mode,k,l);
    }
    box(p,w,h,d,c,q,mode,k,l){this.add('cube',p,V(w,h,d),c,q,mode,k,l)}
    cyl(p,r,h,c,q,mode,k,l){this.add('drum',p,V(r,h,r),c,q,mode,k,l)}
    ball(p,r,c,mode=0,k=0){this.add('ball',p,V(r,r,r),c,empty,mode,k)}
    beam(a,b,r,col,mode=0,k=0,width=0){
        const d=b.clone().sub(a), len=d.length();
        if(len<1e-5)return;
        const q=new T.Quaternion().setFromUnitVectors(up,d.normalize());
        this.add(width?'cube':'pipe',a.clone().lerp(b,.5),V(width||r,len+r*.13,r),col,q,mode,k);
    }
    rail(points,r,c,mode,k){
        for(let j=1;j<points.length;j++)this.beam(points[j-1],points[j],r,c,mode,k);
    }
    loop(p,r,t,c,mode=0,k=0,q=empty,n=72,rz=r,start=0,end=TAU){
        const line=[];
        for(let j=0;j<=n;j++){
            const a=start+(end-start)*j/n;
            line.push(V(r*sin(a),0,rz*cos(a)).applyQuaternion(q).add(p));
        }
        this.rail(line,t,c,mode,k);
    }
    // A strip has two open edges with the same number of samples.
    strip(lower,upper,col,mode=0,k=0,l=0,uvFn=null,smooth=true){
        let u=0, count=lower.length;
        const C=color(col), slopes=[];
        for(let i=0;i<count-1;i++){
            const v=lower[i+1].clone().sub(lower[i]);
            slopes.push(v.cross(upper[i].clone().sub(lower[i])).normalize());
        }
        const closed=lower[0].distanceTo(lower[count-1])<.001;
        for(let i=0;i<count-1;i++){
            const a=lower[i], b=lower[i+1], c=upper[i+1], d=upper[i], base=this.p.length/3;
            const v=u+a.distanceTo(b);
            for(let j=0;j<4;j++){
                const p=[a,b,c,d][j], right=j===1||j===2, idx=i+(right?1:0);
                const side=i+(right?1:-1);
                const adj=slopes[side]??(closed?slopes[side<0?count-2:0]:slopes[i]);
                const normal=smooth?slopes[i].clone().add(adj).normalize():slopes[i];
                this.p.push(p.x,p.y,p.z);this.n.push(normal.x,normal.y,normal.z);
                this.t.push(...(uvFn?uvFn(idx,j>=2,p):[right?v:u,p.y]));
                this.c.push(C.r,C.g,C.b);this.m.push(mode,k,l);
            }
            this.ix.push(base,base+1,base+2,base,base+2,base+3);
            u=v;
        }
    }
    finish(parent){
        const group=new T.Group();
        for(const [shape,list] of Object.entries(this.pieces)){
            const geometry=primitives[shape].clone();
            geometry.setAttribute('info',new T.InstancedBufferAttribute(new Float32Array(list.info),3));
            const mesh=new T.InstancedMesh(geometry,this.mat,list.mat.length/16);
            mesh.instanceMatrix.array.set(list.mat);
            mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(list.rgb),3);
            mesh.name=shape;
            group.add(mesh);
        }
        if(this.p.length){
            const g=new T.BufferGeometry();
            for(let [name,data,n] of [['position',this.p,3],['normal',this.n,3],['uv',this.t,2],['tint',this.c,3],['info',this.m,3]])
                g.setAttribute(name,new T.Float32BufferAttribute(data,n));
            g.setIndex(this.ix);
            const mesh=new T.Mesh(g,this.mat);
            mesh.name='skins';group.add(mesh);
        }
        if(parent)parent.add(group);
        this.pieces={};this.p=[];this.n=[];this.c=[];this.t=[];this.m=[];this.ix=[];
        return group;
    }
}
