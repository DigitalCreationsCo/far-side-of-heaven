import * as T from 'three';

export const tau = Math.PI * 2, clamp = T.MathUtils.clamp, mix = T.MathUtils.lerp;
export const smooth = (x,a=0,b=1)=>T.MathUtils.smoothstep(x,a,b);
export const delta = (a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export const sides = [-1,1];
export const fingerLengths = [.076,.084,.079,.064];
// Hip to opposite hip in the bone texture. Four leg, four upper limb,
// and fifteen digit bones per side. Used by the garment collision shader.
export const sideBones=8+(fingerLengths.length+1)*3;

export function rig(body) {
  const bones = [], map = {}, bind = {};
  function joint(name,parent,x,y,z=0) {
    const bone = new T.Bone();
    bone.name = name;
    bone.i = bones.length;
    bind[name] = new T.Vector3(x,y,z);
    bone.position.copy(bind[name]);
    if (parent) {
      map[parent].add(bone);
      bone.position.sub(bind[parent]);
    }
    map[name] = bone;
    bones.push(bone);
    return name;
  }
  joint('hips',null,0,.94);
  joint('spine','hips',0,1.09);
  joint('chest','spine',0,1.29);
  joint('neck','chest',0,1.485);
  joint('head','neck',0,1.565,.012);
  joint('lids','head',0,1.6535,.09);
  joint('handset','head',-.092,1.619,.026);
  if(body.shape&&!body.synthetic)joint('mandible','head',0,1.623,.002);
  for (const s of sides) {
    joint('thigh'+s,'hips',body.hip*s,.94);
    joint('calf'+s,'thigh'+s,body.hip*s,.52,.012);
    joint('foot'+s,'calf'+s,body.hip*s,.092);
    joint('toe'+s,'foot'+s,body.hip*s,.039,.122);
    joint('clavicle'+s,'chest',s*.055,1.45);
    const x = body.arm*s;
    joint('arm'+s,'clavicle'+s,x,1.435);
    joint('fore'+s,'arm'+s,x,1.151);
    joint('hand'+s,'fore'+s,x,.889);
    for (let i=0;i<5;i++) {
      const thumb = i===4, y=thumb ? .86:.802, z=thumb ? .033:.03-i*.0195;
      const len=thumb ? .06:fingerLengths[i];
      let prev='hand'+s;
      for (let k=0;k<3;k++) {
        prev=joint('digit'+s+'_'+i+k,prev,x-(thumb?.011*s:0),y-len*k/3,z+(thumb?.014*k:0));
      }
    }
  }
  // The loose panels have their own angular response. Append to keep the
  // leg pairs adjacent for the cloth collision pass on both levels of detail.
  if(!body.heritage&&!body.synthetic&&[1,3,4,5,6,8,11,12,14].includes(body.cut)){
    for(const side of sides)for(const panel of sides){
      const key=joint('hem'+side+'_'+panel,'hips',side*body.hip,.94,panel*.068);
      map[key].userData.speed=0;
    }
  }
  map.hips.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  return {bones,map,bind,skeleton};
}

// Reuse the largest scratch block during the resident load. Each finished
// mesh receives exact-size independent buffers that can move to the GPU or
// a different thread. Keep positions in double precision until casterGrid
// has sampled the bind bounds for its index budget.
let available;
function allocate(capacity,old){
  function channel(Type,count,src){
    const a=new Type(count);
    if(src)a.set(src);
    return a;
  }
  return {
    pos:channel(Float64Array,capacity*3,old?.pos),
    uv:channel(Float32Array,capacity*2,old?.uv),
    color:channel(Float32Array,capacity*3,old?.color),
    surface:channel(Float32Array,capacity,old?.surface),
    joints:channel(Uint16Array,capacity*4,old?.joints),
    weights:channel(Float32Array,capacity*4,old?.weights),
    indices:channel(Uint32Array,capacity*6,old?.indices)
  };
}

// Indexed parametric patches. Store two weights and a surface class per vertex.
// A seam has two UVs but shares its lighting normal with the first column.
export function tailor(skeleton,detail,cast=false) {
  let scratch=available??allocate(detail?65536:8192);
  available=null;
  let {pos,uv,color,surface,indices,weights,joints}=scratch;
  let vertices=0,opaque=0;
  const sheer=[],seams=[];
  function reserve(count,extra){
    if(vertices+count<=surface.length&&opaque+extra<=indices.length)return;
    const capacity=Math.max(surface.length*2,vertices+count,Math.ceil((opaque+extra)/6));
    scratch=allocate(capacity,scratch);
    ({pos,uv,color,surface,indices,weights,joints}=scratch);
  }
  const proxy=cast?[]:null;
  const overrides=[],palette=new Map(), {map}=skeleton;
  function rgb(c) {
    if (c.isColor) return c;
    let v=palette.get(c);
    if (!v) {v=new T.Color(c); palette.set(c,v);}
    return v;
  }
  function vertex([x,y,z,c,a,b=a,w=0,kind=0,shade=1,U=0,V=0,,cloth=0,neighbor=null,share=0],u=U,v=V){
    // Lower cheek, chin and beard follow the jaw. Lip margins use explicit
    // weights to keep the oral opening sealed when the speaker pauses.
    if(a==='head'&&b==='head'&&map.mandible&&kind!==7&&z>.024&&y<1.597){
      b='mandible';w=(1-smooth(y,1.576,1.597))*smooth(z,.024,.067);
    }
    const l=rgb(c);
    const i=vertices++,p=3*i,j=4*i;
    pos[p]=x;pos[p+1]=y;pos[p+2]=z;
    uv[2*i]=u;uv[2*i+1]=v;
    color[p]=l.r*shade;color[p+1]=l.g*shade;color[p+2]=l.b*shade;
    surface[i]=kind+cloth;
    joints[j]=map[a].i;joints[j+1]=map[b].i;
    joints[j+2]=neighbor?map[neighbor].i:cloth?map['thigh-1'].i:0;
    joints[j+3]=cloth?map.thigh1.i:0;
    weights[j]=1-w;weights[j+1]=w*(1-share);weights[j+2]=w*share;weights[j+3]=0;
  }
  function append(points,triangles,describe,flip){
    reserve(points.length,triangles.length);
    const base=vertices;
    for(const p of points)vertex(describe(...p));
    for(let i=0;i<triangles.length;i+=3){
      indices[opaque++]=base+triangles[i];
      indices[opaque++]=base+triangles[i+(flip?2:1)];
      indices[opaque++]=base+triangles[i+(flip?1:2)];
    }
  }
  function patch(n,m,fn,wrap=false,flip=false,cutout=null) {
    reserve((n+1)*(m+1),6*n*m);
    const base=vertices;
    for (let j=0;j<=m;j++) {
      for (let i=0;i<=n;i++) {
        const u=i/n,v=j/m;
        const pnt=fn(u,v,i,j);
        if(pnt[11])overrides.push(vertices,pnt[11]);
        vertex(pnt,pnt[9]??u,pnt[10]??v);
        if (i<n && j<m && !cutout?.(i,j)) {
          const p=base+j*(n+1)+i,q=p+n+1;
          if(pnt[7]===17||pnt[7]===29||pnt[7]===31){
            if(flip)sheer.push(p,q,p+1,q,q+1,p+1);
            else sheer.push(p,p+1,q,q,p+1,q+1);
          }else{
            indices[opaque++]=p;
            indices[opaque++]=flip?q:p+1;
            indices[opaque++]=flip?p+1:q;
            indices[opaque++]=q;
            indices[opaque++]=flip?q+1:p+1;
            indices[opaque++]=flip?p+1:q+1;
          }
        }
      }
      if(wrap) seams.push(base+j*(n+1),base+j*(n+1)+n);
    }
    if(proxy&&n>=4&&m>=2)casterGrid(proxy,pos,base,n,m,wrap,flip,Math.floor(surface[base]));
  }
  function loft(rows,n,c,bone,kind=0,modify,flip=false) {
    patch(n,rows.length-1,(u,v,i,j)=>{
      const [y,rx,rz,x=0,z=0,shade=1]=rows[j], t=(u-.5)*tau;
      const p=[x+rx*Math.sin(t),y,z+rz*Math.cos(t),c,bone,bone,0,kind,shade,u,v];
      if (modify) modify(p,t,j,v);
      return p;
    },true,flip);
  }
  function oval(x,y,z,rx,ry,rz,c,bone,kind=0,n=10,m=6,modify) {
    const rows=[];
    for(let i=0;i<=m;i++) {
      const a=(i/m-.5)*Math.PI,r=Math.cos(a);
      rows.push([y+ry*Math.sin(a),rx*r,rz*r,x,z]);
    }
    loft(rows,n,c,bone,kind,modify);
  }
  function tube(path,r,c,bone,kind=0,n=6,modify) {
    const points=path.map(pt=>new T.Vector3(...pt)), frames=[];
    const dir=new T.Vector3(), ax=new T.Vector3(0,0,1);
    for(let j=0;j<points.length;j++) {
      dir.subVectors(points[Math.min(points.length-1,j+1)],points[Math.max(j-1,0)]).normalize();
      if(Math.abs(ax.dot(dir))>.999) ax.set(1,0,0);
      const right=new T.Vector3().crossVectors(dir,ax).normalize();
      ax.crossVectors(right,dir).normalize();
      frames.push([right,ax.clone()]);
    }
    patch(n,path.length-1,(u,v,i,j)=>{
      const [a,b]=frames[j], pt=points[j], rad=path[j][3]??r;
      const x=rad*Math.sin(u*tau), z=rad*Math.cos(u*tau);
      const p=[pt.x+x*a.x+z*b.x,pt.y+x*a.y+z*b.y,pt.z+x*a.z+z*b.z,c,bone,bone,0,kind,1,u,v];
      if (modify) modify(p,j,v);
      return p;
    },true);
  }
  function finish() {
    const g=new T.BufferGeometry();
    for (const [k,data,size] of [['position',pos,3],['color',color,3],['uv',uv,2],['surface',surface,1],['skinWeight',weights,4]]) {
      g.setAttribute(k,new T.Float32BufferAttribute(data.subarray(0,size*vertices),size));
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints.subarray(0,4*vertices),4));
    if(sheer.length){
      g.addGroup(0,opaque,0);
      g.addGroup(opaque,sheer.length,1);
    }
    const Index=vertices>65535?Uint32Array:Uint16Array;
    const offset=proxy?.length??0;
    const index=new Index(offset+opaque+sheer.length);
    index.set(indices.subarray(0,opaque),offset);
    index.set(sheer,offset+opaque);
    // Compute normals from the visible triangles only.
    g.setIndex(new T.BufferAttribute(index.subarray(offset),1));
    if(!available||surface.length>available.surface.length)available=scratch;
    g.computeVertexNormals();
    const norm=g.attributes.normal, a=new T.Vector3(), b=new T.Vector3();
    for(let j=0;j<seams.length;j+=2) {
      const p=seams[j],q=seams[j+1];
      a.fromBufferAttribute(norm,p).add(b.fromBufferAttribute(norm,q)).normalize();
      norm.setXYZ(p,a.x,a.y,a.z); norm.setXYZ(q,a.x,a.y,a.z);
    }
    // Blend attachment edges into the analytic base surface. The outer
    // normal follows skin even where the patch has a different tessellation.
    for(let j=0;j<overrides.length;j+=2){
      const i=overrides[j],[x,y,z,amount]=overrides[j+1];
      a.fromBufferAttribute(norm,i).lerp(b.set(x,y,z).normalize(),amount).normalize();
      norm.setXYZ(i,a.x,a.y,a.z);
    }
    // Prefix the colour indices only after generating normals. The shadow
    // pass can reuse every vertex attribute, skin weight and GPU binding.
    if(offset){
      index.set(proxy);
      g.setIndex(new T.BufferAttribute(index,1));
      if(g.groups.length){
        g.groups[0].count+=offset;
        g.groups[1].start+=offset;
      }
      g.userData.shadowCount=offset;
      g.setDrawRange(offset,index.length-offset);
    }
    g.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.35);
    return g;
  }
  return {loft,oval,tube,patch,finish,detail,rgb,append};
}

// A lower resolution sampling of the same surface for each opaque panel.
// Respect the seam, winding and end rows. Skip filaments, trim and gauze.
function casterGrid(dst,pos,base,n,m,wrap,flip,kind){
  if(kind===17||kind===29||kind===31)return;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let j=0;j<=2;j++)for(let i=0;i<=4;i++){
    const p=3*(base+Math.round(m*j/2)*(n+1)+Math.round(n*i/4));
    const x=pos[p],y=pos[p+1],z=pos[p+2];
    x0=Math.min(x0,x);x1=Math.max(x1,x);
    y0=Math.min(y0,y);y1=Math.max(y1,y);
    z0=Math.min(z0,z);z1=Math.max(z1,z);
  }
  const width=x1-x0+z1-z0,height=y1-y0;
  if(width<.065||Math.max(x1-x0,z1-z0,height)<.059)return;
  const face=kind===0&&n>=40&&m>=25;
  const cols=Math.min(n,face?22:clamp(Math.ceil(width*13),wrap?7:4,14));
  const rows=Math.min(m,face?15:clamp(Math.ceil(height*11),2,9));
  for(let j=0;j<rows;j++){
    const a=base+Math.round(j*m/rows)*(n+1),b=base+Math.round((j+1)*m/rows)*(n+1);
    for(let i=0;i<cols;i++){
      const l=Math.round(i*n/cols),r=Math.round((i+1)*n/cols);
      if(flip)dst.push(a+l,b+l,a+r,b+l,b+r,a+r);
      else dst.push(a+l,a+r,b+l,b+l,a+r,b+r);
    }
  }
}
function shadowRange(renderer,mesh,camera,sun,g){
  g.setDrawRange(0,g.userData.shadowCount);
}
function colourRange(renderer,mesh,camera,sun,g){
  const start=g.userData.shadowCount;
  g.setDrawRange(start,g.index.count-start);
}
export function shadowLOD(mesh){
  mesh.onBeforeShadow=shadowRange;
  mesh.onAfterShadow=colourRange;
}
