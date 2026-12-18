import * as THREE from 'three';
import {shadowPrism} from './shadows.js';

// A tile uses a single instance stream per primitive. Grouping by caster size
// lets each sun cascade draw a prefix without per-instance tests at runtime.
const unitBox=new THREE.BoxGeometry();
const pipe=new THREE.CylinderGeometry(1,1,1,6);
const bar=new THREE.CylinderGeometry(1,1,1,4);
const sleeve=unitBox.clone();
// Four side faces, no cap where a separate membrane covers the roof.
sleeve.setIndex(Array.from(unitBox.index.array).filter((_,i)=>i<12||i>=24));
// Printed shells share dies. The two extra rings form the rolled ceramic edge.
// Metre UVs run continuously around the curled corners of the mould.
function die(n,power,rings){
  const points=[],uv=[],indices=[];
  const sp=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
  for(let j=0;j<rings.length;j++){
    const [y,r]=rings[j];
    for(let i=0;i<=n;i++){
      const angle=2*Math.PI*(i/n-.125);
      points.push(.5*r*sp(Math.sin(angle)),y,.5*r*sp(Math.cos(angle)));
      uv.push(3.45*i/n,y+.5);
      const k=j*(n+1)+i;
      if(i&&j){
        // Fan caps collapse onto the centre. Submit only the nonzero half
        // of each quad, including for the district-scale horizon proxies.
        if(rings[j-1][1])indices.push(k-n-2,k-n-1,k);
        if(r)indices.push(k-n-2,k,k-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  if(rings.length===6||rings.length===7)shadowPrism(g,n,rings.length);
  return g;
}
const cap=[[-.5,0],[-.5,.998],[-.4997,1],[.4997,1],[.5,.998],[.5,0]];
const rolled=[[-.5,0],[-.5,.88],[-.27,.986],[.18,1],[.44,.96],[.5,.865],[.5,0]];
const canopy=new THREE.IcosahedronGeometry(.519,0);
canopy.setIndex(Array.from({length:canopy.attributes.position.count},(_,i)=>i));
// A section through the floating habitat. Turn of bilge, long waterline,
 // stepped spray rail and rolled sheer edge share one indexed shell.
const keel=die(48,1,[[-.5,0],[-.5,.422],[-.41,.574],[-.296,.637],[-.16,.662],
  [-.104,.69],[.072,.752],[.216,.836],[.354,.913],[.449,.97],[.5,.972],[.5,0]]);
// Normalised launch sections from transom to stem. Hard chines meet a
// flat deck and the sheer rises as the two bow strakes approach the stem.
function launch(){
  const sections=[[-.5,.38,-.41,.237],[-.46,.447,-.467,.244],[-.24,.495,-.5,.249],
    [.121,.5,-.473,.28],[.269,.431,-.415,.327],[.386,.302,-.242,.389],
    [.471,.127,.03,.466],[.5,.022,.251,.5]];
  const v=[],uv=[],index=[];
  const P=[[-1,1],[-.97,.77],[-.84,.44],[-.59,.28],[0,0],[.59,.28],[.84,.44],[.97,.77],[1,1]];
  for(const [j,[z,r,bot,top]] of sections.entries())for(let i=0;i<P.length;i++){
    const [x,k]=P[i],n=P.length,a=j*n+i,b=j*n+(i+1)%n;
    v.push(x*r,bot+(top-bot)*k,z);uv.push(z+.5,k);
    if(j)index.push(a-n,b-n,b,a-n,b,a);
  }
  for(let i=1;i<P.length-1;i++){
    const end=P.length*(sections.length-1);
    index.push(0,i+1,i,end,end+i,end+i+1);
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(index);g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  return g;
}
const templates={launch:launch(),keel,canopy,bud:die(24,.65,rolled),pod:die(20,.46,cap),plinth:die(8,.53,[[-.5,0],[-.5,1],[.5,1],[.5,0]]),
  dish:die(24,1,cap),
  budMid:die(16,.65,rolled),podMid:die(12,.46,cap),dishMid:die(16,1,cap),
  ring:new THREE.TorusGeometry(1,.096,5,14),box:unitBox,pipe,bar,sleeve,panel:new THREE.PlaneGeometry(),
  round:new THREE.CylinderGeometry(1,1,1,10),fan:new THREE.CylinderGeometry(.91,1,1,10)};

// The same instance transform has to be used in the main and depth passes.
// A unit quaternion, three binary16 dimensions and a full precision world
// position take 26 bytes instead of a 64 byte mat4. Coordinates stay exact.
export const portClock={value:0},aperture={value:Math.PI/2};
// The same rigid motion in colour and shadow passes. Only these batches
// have the fourth attribute. Nothing streams over the bus during flight.
const handling=`
  uniform float portClock,archAzimuth;
  attribute vec4 handling;
  void portMotion(inout mat4 m){
    float role=handling.x,t=portClock+handling.w;
    if(role==1.){
      m[3].xz+=handling.yz*sin(t*.24);
      m[3].y+=6.*cos(t*.48);
    }else if(role==2.){
      m[3].y+=.15*sin(t*2.4)+.79*sin(t*.47);
      m[3].xz+=handling.yz*sin(t*.61);
    }else if(role==6.){
      // Hydropneumatic isolation between the heaving keel and level pad.
      m[3].y+=.137*sin(.72*t)+.054*sin(1.24*t+.87);
    }else if(role==4.||role==5.){
      float x=fract(t*.076),u=role==4.?x:1.-x;
      vec2 axis=handling.yz;
      m[3].xz+=axis*(u*64.)+vec2(axis.y,-axis.x)*(u*u*18.+2.*sin(t*2.1));
      m[3].y+=18.*u*u+1.38*sin(t*1.3);
      float fade=smoothstep(0.,.056,x)*(1.-smoothstep(.91,1.,x));
      m[0].xyz*=fade;m[1].xyz*=fade;m[2].xyz*=fade;
    }else{
      float a=-archAzimuth;
      mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
      m[0].xz=spin*m[0].xz;m[1].xz=spin*m[1].xz;m[2].xz=spin*m[2].xz;
      m[3].xz=handling.yz+spin*(m[3].xz-handling.yz);
    }
  }
`;
export function packedShader(shader,moving=false){
  shader.vertexShader=`
    #define USE_INSTANCING
    attribute vec4 partQ;
    attribute vec3 partSize;
    attribute vec3 partOffset;
    mat4 instanceMatrix;
    mat4 unpackPart(){
      vec4 q=normalize(partQ);
      vec3 x=q.x*q.xyz*2.,y=q.y*q.xyz*2.,z=q.z*q.xyz*2.,w=q.w*q.xyz*2.;
      return mat4(
        vec4(vec3(1.-y.y-z.z,x.y+w.z,x.z-w.y)*partSize.x,0.),
        vec4(vec3(x.y-w.z,1.-x.x-z.z,y.z+w.x)*partSize.y,0.),
        vec4(vec3(x.z+w.y,y.z-w.x,1.-x.x-y.y)*partSize.z,0.),
        vec4(partOffset,1.));
    }
  `+shader.vertexShader.replace('void main() {','void main() {\n instanceMatrix=unpackPart();');
  if(moving===true){
    shader.uniforms.portClock=portClock;shader.uniforms.archAzimuth=aperture;
    shader.vertexShader=handling+shader.vertexShader.replace('instanceMatrix=unpackPart();',
      'instanceMatrix=unpackPart(); portMotion(instanceMatrix);');
  }
}
const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
depth.onBeforeCompile=packedShader;
const movingDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
movingDepth.onBeforeCompile=shader=>packedShader(shader,true);
const matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),xyz=new THREE.Vector3(),stretch=new THREE.Vector3();
function packPart(src,at,Q,S,T,i,bounds,r){
  matrix.fromArray(src,at);
  matrix.decompose(xyz,rotation,stretch);
  const j=i*3,k=i*4;
  Q[k]=Math.round(rotation.x*32767);Q[k+1]=Math.round(rotation.y*32767);
  Q[k+2]=Math.round(rotation.z*32767);Q[k+3]=Math.round(rotation.w*32767);
  S[j]=THREE.DataUtils.toHalfFloat(stretch.x);
  S[j+1]=THREE.DataUtils.toHalfFloat(stretch.y);
  S[j+2]=THREE.DataUtils.toHalfFloat(stretch.z);
  const p=matrix.elements;
  T[j]=p[12];T[j+1]=p[13];T[j+2]=p[14];
  const dx=r*(Math.abs(p[0])+Math.abs(p[8]))+.5*Math.abs(p[4])+.14;
  const dy=r*(Math.abs(p[1])+Math.abs(p[9]))+.5*Math.abs(p[5])+.14;
  const dz=r*(Math.abs(p[2])+Math.abs(p[10]))+.5*Math.abs(p[6])+.14;
  bounds.expandByPoint(xyz.set(p[12]+dx,p[13]+dy,p[14]+dz));
  bounds.expandByPoint(xyz.set(p[12]-dx,p[13]-dy,p[14]-dz));
}
export class Parts {
  constructor(form,moving=false){
    this.moving=moving;this.form=form;this.count=0;this.tiers=[0,0,0,0,0];this.resize(128);
  }
  resize(n){
    const matrices=new Float32Array(n*16),info=new Uint8Array(n*5);
    if(this.matrices){matrices.set(this.matrices);info.set(this.info);}
    if(this.moving){
      const motion=new Float32Array(n*4);
      if(this.motion)motion.set(this.motion);
      this.motion=motion;
    }
    this.matrices=matrices;this.info=info;
  }
  emit(f,x,y,z,a,b,c,d,e,g,h,i,j,size,color,k){
    const id=this.count++;
    if(id*16===this.matrices.length)this.resize(id*2);
    if(this.motion){
      this.motion.set(f.b.action,id*4);
      if(f.b.action[0]!==6)this.largeSweep=true;
    }
    const m=this.matrices,l=id*16,s=f.s,t=f.c;
    m[l]=a*t+c*s;m[l+1]=b;m[l+2]=c*t-a*s;
    m[l+4]=d*t+g*s;m[l+5]=e;m[l+6]=g*t-d*s;
    m[l+8]=h*t+j*s;m[l+9]=i;m[l+10]=j*t-h*s;
    m[l+12]=f.x+x*t+z*s;m[l+13]=f.y+y;m[l+14]=f.z+z*t-x*s;m[l+15]=1;
    const X=a*a+b*b+c*c,Y=d*d+e*e+g*g,Z=h*h+i*i+j*j;
    const widthSq=this.form==='panel'?Math.min(X,Y):Math.max(Math.min(X,Y),Math.min(Math.max(X,Y),Z));
    const tier=f.b.casterTier(k,size,widthSq),idx=id*5;
    this.tiers[tier]++;
    const data=this.info;
    data[idx]=tier;data[idx+1]=color[0];data[idx+2]=color[1];data[idx+3]=color[2];data[idx+4]=k;
  }
  finish(material){
    const n=this.count,[large,medium,small,near]=this.tiers;
    const cursor=[0,large,large+medium,large+medium+small,large+medium+small+near];
    const g=new THREE.InstancedBufferGeometry().copy(templates[this.form]);
    g.clearGroups();g.instanceCount=n;
    const mesh=new THREE.Mesh(g,material);
    mesh.customDepthMaterial=this.moving?movingDepth:depth;
    const movement=this.moving?new Float32Array(n*4):null;
    const Q=new Int16Array(4*n),S=new Uint16Array(3*n),T=new Float32Array(3*n);
    const colors=new Uint8Array(n*3),kind=new Uint8Array(n);
    const bounded=/^(?:box|sleeve|panel|plinth|pod|dish|bud|keel|launch)/.test(this.form);
    const bounds=new THREE.Box3(),radius=bounded?.5:1;
    // Three shares userData on a geometry clone. Each tile needs independent limits.
    g.userData={instances:n,cascades:[cursor[4],cursor[3],cursor[2],cursor[1]]};
    if(g.drawRange.count!==Infinity)g.userData.beauty=g.drawRange.count;
    for(let i=0;i<n;i++){
      const source=i*5,idx=cursor[this.info[source]]++;
      if(movement)for(let k=0;k<4;k++)movement[idx*4+k]=this.motion[i*4+k];
      packPart(this.matrices,i*16,Q,S,T,idx,bounds,radius);
      colors[idx*3]=this.info[source+1];colors[idx*3+1]=this.info[source+2];colors[idx*3+2]=this.info[source+3];
      kind[idx]=this.info[source+4];
    }
    g.setAttribute('color',new THREE.InstancedBufferAttribute(colors,3,true));
    g.setAttribute('finish',new THREE.InstancedBufferAttribute(kind,1));
    g.setAttribute('partQ',new THREE.InstancedBufferAttribute(Q,4,true));
    g.setAttribute('partOffset',new THREE.InstancedBufferAttribute(T,3));
    const size=new THREE.InstancedBufferAttribute(S,3);
    size.isFloat16BufferAttribute=true;
    g.setAttribute('partSize',size);
    if(movement){
      g.setAttribute('handling',new THREE.InstancedBufferAttribute(movement,4));
      bounds.expandByScalar(this.largeSweep?166:.22);
    }
    g.boundingBox=bounds;
    g.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    return mesh;
  }
}

// Upload immutable city data once. An empty draw causes Three to initialize
// all attributes and the index, without shading or allocating a full frame.
// Matrix/attribute CPU copies are no longer used after bounds are built.
// In a context restore the seeded parcel recipes recreate the lost buffers.
export function uploader(api){
  const renderer=api.game.renderer,scene=new THREE.Scene(),camera=new THREE.Camera();
  const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const warm=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  const stats=api.stats;
  const uploaded=function(){
    stats.bytes-=this.array.byteLength;
    this.array=null;
  };
  const track=a=>{
    if(!a)return;
    stats.bytes+=a.array.byteLength;
    stats.gpuBytes+=a.array.byteLength;
    a.onUpload(uploaded);
  };
  return {
    add(group){
      for(const mesh of group.children){
        const g=mesh.geometry;
        for(const a of Object.values(g.attributes))track(a);
        track(g.index);track(mesh.instanceMatrix);
        g.setDrawRange(0,0);
        mesh.frustumCulled=false;
        mesh.material=warm;
        if(g.isInstancedBufferGeometry)stats.instances+=g.instanceCount;
      }
      stats.peakBytes=Math.max(stats.peakBytes,stats.bytes);
      group.visible=true;scene.add(group);
    },
    flush(){
      if(!scene.children.length)return;
      const prev=renderer.getRenderTarget();
      try{renderer.setRenderTarget(target);renderer.render(scene,camera);}
      finally{
        renderer.setRenderTarget(prev);
        for(const group of scene.children){
          for(const mesh of group.children){
            mesh.geometry.setDrawRange(0,mesh.geometry.userData.beauty??Infinity);
            mesh.frustumCulled=true;mesh.material=api.materials[mesh.userData.finish];
          }
          group.visible=false;
        }
        scene.clear();
      }
    },
    dispose(){this.flush();target.dispose();warm.dispose();}
  };
}
