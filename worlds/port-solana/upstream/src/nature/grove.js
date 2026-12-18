import * as T from 'three';
import { V } from './mesh.js';

// The renderer drops its range list after uploading each prefix. Keep the
// two descriptors attached to the pool and restore them by reference.
function uploadPrefix(attr,range,count){
  range.count=count*attr.itemSize;
  attr.updateRanges[0]=range;
  attr.updateRanges.length=1;
  attr.needsUpdate=true;
}

// Shadow maps do not resolve individual veins or flower stamens. Pack a
// coarser silhouette into the same static buffer as the colour geometry.
// Switching index ranges avoids new objects, per-cascade matrix uploads,
// and remapping vertex attributes while the renderer is submitting draws.
function casterRange(renderer,object,camera,sun,geometry){
  const start=geometry.userData.colourCount;
  geometry.setDrawRange(start,geometry.index.count-start);
}
function colourRange(renderer,object,camera,sun,geometry){
  geometry.setDrawRange(0,geometry.userData.colourCount);
}
function shadowSilhouette(mesh,silhouette){
  const g=mesh.geometry,n=g.attributes.position.count,m=silhouette.attributes.position.count;
  for(const [name,a] of Object.entries(g.attributes)){
    const src=silhouette.attributes[name],data=new a.array.constructor((n+m)*a.itemSize);
    data.set(a.array);
    if(src)data.set(src.array,a.array.length);
    g.setAttribute(name,new T.BufferAttribute(data,a.itemSize,a.normalized));
  }
  const primary=g.index.array,other=silhouette.index.array;
  const index=n+m>65535?new Uint32Array(primary.length+other.length):new Uint16Array(primary.length+other.length);
  index.set(primary);
  for(let i=0;i<other.length;i++)index[primary.length+i]=n+other[i];
  g.setIndex(new T.BufferAttribute(index,1));
  g.userData.colourCount=primary.length;
  g.setDrawRange(0,primary.length);
  g.computeBoundingSphere();
  mesh.onBeforeShadow=casterRange;
  mesh.onAfterShadow=colourRange;
}

// One visible instance buffer per species / LOD, shared across the world.
// The spatial index is static. Repack only after leaving a guard band or
// turning far enough to expose new cells. No array churn in the hot loop.
export class Grove {
  constructor(game,root) {
    this.game=game; this.root=root;
    this.cells=new Map();this.blocks=[];this.types=new Map();this.pools=[];
    this.prev=V(Infinity,0,0); this.view=new T.Quaternion();
    this.frustum=new T.Frustum();this.matrix=new T.Matrix4();
    this.crown=new T.Sphere();
    this.stats={instances:0,calls:0,triangles:0};
    this.scale=({low:.58,medium:.8,high:1,ultra:1.25})[game.render.quality]||1;
  }
  species(name,levels) {
    const arboreal=name.startsWith('palm')||name.startsWith('tree');
    const pools=levels.map(([geometry,material,range,shadow,cap],lod)=>{
      if(material.userData.organism&&!geometry.hasAttribute('glands'))
        geometry.setAttribute('glands',new T.BufferAttribute(new Int8Array(geometry.attributes.position.count*2),2));
      const mesh=new T.InstancedMesh(geometry,material,cap);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count=0;mesh.visible=false;mesh.name='Nature '+name+' '+range;
      mesh.castShadow=!!shadow;mesh.receiveShadow=!!shadow||range<250;
      mesh.userData.shadow=shadow?'both':mesh.receiveShadow?'receive':'none';
      mesh.frustumCulled=arboreal&&!!shadow;
      const tri=geometry.index.count/3;
      if(shadow&&tri>400&&levels[lod+1]&&(arboreal||material.userData.organism)){
        const other=levels[lod+1][0];
        if(other.index.count<geometry.index.count*.57)shadowSilhouette(mesh,other);
      }
      const fade=new T.InstancedBufferAttribute(new Float32Array(cap),1).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('fade',fade);
      this.root.add(mesh);
      const d=range*this.scale, start=d*.89;
      const pool={mesh,fade,cap,matrixRange:{start:0,count:0},fadeRange:{start:0,count:0},tri,d2:d*d,low2:start*start,inv:1/(d*d-start*start)};
      this.pools.push(pool);return pool;
    });
    if(arboreal){
      const geometry=levels[0][0];
      if(!geometry.boundingSphere)geometry.computeBoundingSphere();
      const {center,radius}=geometry.boundingSphere;
      pools.centerY=center.y;
      pools.radius=radius+Math.hypot(center.x,center.z)+1.4;
    }
    pools.max2=pools[pools.length-1].d2;
    this.types.set(name,pools);
  }
  add(name,x,y,z,rot=0,s=1,h=s,width=s,terrain=null) {
    const pools=this.types.get(name);
    if(!pools)return;
    this.stats.instances++;
    const ix=Math.floor(x/48),iz=Math.floor(z/48),iy=Math.floor((y+14)/48);
    const key=ix+iz*512+iy*262144;
    let cell=this.cells.get(key);
    if(!cell) {
      const center=V(ix*48+24,iy*48+10,iz*48+24);
      cell={c:center,sphere:new T.Sphere(center,55),layers:[],limit:0};
      this.cells.set(key,cell);this.blocks.push(cell);
    }
    // Keep nearby transforms contiguous. Each plant has a vertical axis,
    // so only ten coefficients vary. The last pair holds its crown bounds.
    // No per-plant Quaternion, Matrix4, Vector3 or typed-array view survives.
    const max2=pools.max2;
    const band=max2<60*60?0:max2<260*260?1:2;
    const layer=cell.layers[band]??={limit:0,types:[],data:new Float32Array(12*4)};
    const slot=layer.types.length*12;
    if(slot===layer.data.length){
      const next=new Float32Array(slot*2);
      next.set(layer.data);layer.data=next;
    }
    layer.types.push(pools);
    const m=layer.data,c=Math.cos(rot),sn=Math.sin(rot);
    m[slot]=x;m[slot+1]=y;m[slot+2]=z;
    m[slot+3]=s*c;m[slot+4]=-s*sn;m[slot+5]=h;
    m[slot+6]=width*sn;m[slot+7]=width*c;
    if(terrain){
      const sx=terrain(x+.5,z)-terrain(x-.5,z),sz=terrain(x,z+.5)-terrain(x,z-.5);
      m[slot+8]=s*(sx*c-sz*sn);m[slot+9]=width*(sx*sn+sz*c);
    }
    if(pools.radius) {
      m[slot+10]=y+h*pools.centerY;
      m[slot+11]=pools.radius*Math.max(h,Math.abs(s));
    }
    layer.limit=Math.max(layer.limit,(Math.sqrt(max2)+55)**2);
    cell.limit=Math.max(cell.limit,layer.limit);
  }
  update(force=false) {
    const cam=this.game.camera, p=cam.position;
    // Above the rooftops there are no close crowns. Bound the repack
    // interval to a small fraction of the fade band at that distance.
    const movement=p.y>72?Math.min(4,.035*p.y):1;
    if(!force&&p.distanceToSquared(this.prev)<movement*movement&&Math.abs(this.view.dot(cam.quaternion))>.99996 && cam.fov===this.fov&&cam.aspect===this.aspect)return;
    this.prev.copy(p);this.view.copy(cam.quaternion);this.fov=cam.fov;this.aspect=cam.aspect;
    cam.updateMatrixWorld();
    const fr=this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    for(let k=0;k<4;k++)fr.planes[k].constant+=14;
    for(let i=0;i<this.pools.length;i++)this.pools[i].mesh.count=0;
    for(let b=0;b<this.blocks.length;b++) {
      const cell=this.blocks[b];
      const distance=p.distanceToSquared(cell.c);
      if(distance>cell.limit || !fr.intersectsSphere(cell.sphere))continue;
      for(let i=0;i<cell.layers.length;i++){
        const layer=cell.layers[i];
        if(!layer||distance>layer.limit)continue;
        const list=layer.types,m=layer.data;
        for(let j=0,o=0;j<list.length;j++,o+=12){
          const pools=list[j],x=m[o],y=m[o+1],z=m[o+2];
          const d2=(x-p.x)**2+(y-p.y)**2+(z-p.z)**2;
          if(d2>=pools.max2)continue;
          // The cell may only graze the frustum. Cull individual distant
          // crowns too, retaining the near shadow casters and turn margin.
          if(d2>42*42&&m[o+11]){
            this.crown.center.set(x,m[o+10],z);
            this.crown.radius=m[o+11]+(d2>398000?Math.max(0,.019*Math.sqrt(d2)-12):0);
            if(!fr.intersectsSphere(this.crown))continue;
          }
          let fade=1;
          const last=pools.length-1;
          const start=last>0&&d2>=pools[last-1].d2?last:0;
          for(let k=start;k<=last;k++){
            const pool=pools[k];
            if(d2>=pool.d2||pool.mesh.count>=pool.cap)continue;
            const n=pool.mesh.count++,a=pool.mesh.instanceMatrix.array,h=n*16;
            a[h]=m[o+3];a[h+1]=m[o+8];a[h+2]=m[o+4];a[h+3]=0;
            a[h+4]=0;a[h+5]=m[o+5];a[h+6]=0;a[h+7]=0;
            a[h+8]=m[o+6];a[h+9]=m[o+9];a[h+10]=m[o+7];a[h+11]=0;
            a[h+12]=x;a[h+13]=y;a[h+14]=z;a[h+15]=1;
            if(d2<pool.low2) {
              pool.fade.array[n]=fade;
              break;
            }
            const w=(pool.d2-d2)*pool.inv;
            pool.fade.array[n]=w;
            fade=-w;
          }
        }
      }
    }
    const stats=this.stats;
    stats.calls=stats.triangles=0;
    for(let i=0;i<this.pools.length;i++) {
      const {mesh,fade,tri,matrixRange,fadeRange}=this.pools[i];
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      // Shadow maps use different frusta from the camera. Bound only the
      // compact caster batches and pad them for wind at maximum strength.
      if(mesh.frustumCulled){
        mesh.computeBoundingSphere();
        mesh.boundingSphere.radius+=2;
      }
      stats.calls++;stats.triangles+=tri*mesh.count;
      uploadPrefix(mesh.instanceMatrix,matrixRange,mesh.count);
      uploadPrefix(fade,fadeRange,mesh.count);
    }
  }
}

export function surface(game,map,kind,alpha=.33) {
  const palm=kind==='palm',plant=palm||kind==='plant'||kind==='crown'||kind==='branch';
  const mat=new T.MeshStandardMaterial({map,alphaTest:alpha,side:T.DoubleSide,vertexColors:true,
    roughness:plant?.86:.77,metalness:0});
  // On multisampled targets use hardware coverage for cutout edges. On the
  // single-sample HDR path the engine phases our complementary LOD masks.
  mat.alphaToCoverage=plant&&alpha>0;
  mat.userData.organism=plant;
  mat.name='Nature '+kind;
  game.render.prepareMaterial(mat,{key:'nature-'+kind,wetness:!plant||palm,onBeforeCompile(shader) {
    const u=game.uniforms;
    shader.uniforms.leafTime=u.uTime;
    shader.uniforms.leafWind=u.uWind;
    shader.uniforms.leafSun=u.uSunDir;
    shader.uniforms.leafLight=u.uSunColor;
    shader.uniforms.leafNight=u.uNight;
    shader.vertexShader=`
      attribute float flex,fade;
      ${palm?'attribute vec2 hinge;':''}
      ${plant?'attribute vec2 glands; varying vec4 fGlow;':''}
      varying float fTint;
      varying float fFade, fFlex;
      uniform float leafTime;
      uniform vec2 leafWind;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      fFade=fade;fFlex=flex;
      vec3 anchor=instanceMatrix[3].xyz;
      float seed=dot(anchor.xz,vec2(.113,.127));
      fTint=fract(sin(seed)*156.713);
      ${plant?`
        fGlow=vec4(glands,position.y*1.39+.013*sin(7.*position.x+5.*position.z),
                   fract(uv.x*4.)-.5);
        vec2 gust=leafWind*(.72+.28*sin(seed+leafTime*1.64));
        float sway=sin(seed+leafTime*1.18+position.y*.08);
        float bend=.00016*position.y*position.y*(.56+.44*sway);
        float flutter=sin(seed+leafTime*3.24+position.z*1.42+position.x*.71);
        vec3 offset=vec3(gust.x,0.,gust.y)*(bend+flex*.032);
        offset.y=flex*(.026+.018*length(leafWind))*(flutter+.72*sway);
        transformed+=offset*mat3(instanceMatrix);
        ${palm?`
          // A component of the gust folds each pinna relative to its rachis.
          float phase=hinge.x*2.71+seed;
          float torque=sin(1.83*leafTime+phase+flex*1.62)+.43*sin(3.17*leafTime+phase*.63);
          float load=min(length(leafWind),13.);
          vec2 radial=vec2(cos(hinge.x),sin(hinge.x));
          transformed.y+=load*(.027*flex*flex*torque+.029*hinge.y*torque);
          transformed.xz+=load*(.016*flex*flex*torque*radial+.008*hinge.y*torque*vec2(-radial.y,radial.x));
        `:''}
      `:kind==='cleaner'?`
        if(flex>.5){
          vec2 c=sign(position.xz)*vec2(.41,.235);
          float a=leafTime*62.*sign(c.x*c.y);
          transformed.xz=c+mat2(cos(a),-sin(a),sin(a),cos(a))*(transformed.xz-c);
        }
      `:kind==='bird'?`
        float a=leafTime*.29+anchor.y*.15;
        float flap=sin(leafTime*9.6+seed)*(.45+.40*cos(leafTime*1.35+seed));
        transformed.y+=flex*(flap*.54-.046);
        mat2 turn=mat2(cos(a),-sin(a),sin(a),cos(a));
        transformed.xz=turn*transformed.xz;
        transformed.xz+=vec2(-cos(a),sin(a))*24.;
        transformed.y+=.87*sin(a*2.+seed*.13);
      `:kind==='boat'?`
        transformed.y+=.042*sin(leafTime*1.36+seed)+.011*position.x*sin(seed+leafTime)+.008*position.z*cos(seed+leafTime);
      `:kind==='beach'?`
        transformed.z+=max(flex,0.)*.12*sin(leafTime*5.6+seed+position.x*6.);
      `:''}
    `);
    shader.fragmentShader=`
      ${plant?'varying vec4 fGlow;':''}
      varying float fFade,fFlex,fTint;
      uniform vec3 leafSun, leafLight;
      uniform float leafNight;
    `+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      if(fFade<.999){
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(fFade>=0.?noise>fFade:noise< -fFade)discard;
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.15*(diffuseColor.g-.24)-.12*max(fFlex,0.),.36,.99);
    `);
    if(!plant)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*max(0.,-fFlex)*leafNight;
      #include <opaque_fragment>
    `);
    if(kind==='boat')shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.32,.52,diffuseColor.g);
    `);
    if(plant)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      ${kind==='crown'?'diffuseColor.rgb/=max(.47,diffuseColor.a);':''}
      diffuseColor.rgb*=mix(vec3(.79,.86,.84),vec3(1.26,1.14,1.06),fTint);
    `).replace('#include <opaque_fragment>',`
      vec3 leafKey=mat3(viewMatrix)*leafSun;
      float scattering=clamp(dot(normalize(vViewPosition),-leafKey),0.,1.);
      float thin=clamp(fFlex*5.,0.,1.);
      float back=.27+.73*max(0.,-dot(normal,leafKey));
      float forward=.025+.11*scattering*scattering+.68*pow(scattering,13.);
      float green=smoothstep(.62,1.13,diffuseColor.g/(diffuseColor.r+.002));
      vec3 transmission=mix(vec3(.22,.18,.14),vec3(.78,1.28,.41),green);
      outgoingLight+=leafLight*diffuseColor.rgb*transmission*(thin*back*forward);
      // Basal rings are narrow and area filtered at a distance. The
      // luminance comes from specific living tissue, never the whole leaf.
      if(leafNight>.015) {
        float amount=max(0.,fGlow.x);
        if(fGlow.x < -1.5) {
          float w=max(.003,fwidth(fGlow.w));
          amount=.285*(1.-smoothstep(.006,.02+w,abs(fGlow.w)))*.02/(.02+w);
        } else if(fGlow.x < -.5) {
          float w=max(.002,fwidth(fGlow.z));
          float band=abs(fract(fGlow.z+.014*sin(9.*fGlow.w+fGlow.z))-.5);
          amount=.36*(1.-smoothstep(.004,.024+w,band))*.026/(.026+w);
        }
        ${kind==='branch'?`
          if(fGlow.y>.97)amount*=.25+.85*diffuseColor.g;
        `:''}
        vec3 tissue=mix(vec3(.055,1.,.69),vec3(.17,.54,1.),min(1.,fGlow.y*2.));
        tissue=mix(tissue,vec3(1.,.52,.126),max(0.,2.*fGlow.y-1.));
        outgoingLight+=tissue*amount*(.82+.18*fTint)*smoothstep(.08,.79,leafNight);
      }
      #include <opaque_fragment>
    `);
  }});
  return mat;
}
