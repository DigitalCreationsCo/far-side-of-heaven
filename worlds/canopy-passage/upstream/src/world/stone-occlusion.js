import * as THREE from 'three';

// Bake the fraction of the local hemisphere blocked by neighbouring stones.
// This anchors damp jambs and fallen lintels even when the sun is behind the gate.
export function shadeMasonry(scene,material) {
  const objects=[],bounds=new THREE.Box3();
  scene.traverse(o=>{
    if(!o.isMesh||o.material!==material)return;
    objects.push(o);o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox);
  });
  if(!objects.length)return;
  bounds.expandByScalar(.7);
  const cell=.29,sz=bounds.getSize(new THREE.Vector3()),nx=Math.ceil(sz.x/cell),ny=Math.ceil(sz.y/cell),nz=Math.ceil(sz.z/cell);
  const grid=new Uint8Array(nx*ny*nz),origin=bounds.min;
  function index(x,y,z){
    const i=Math.floor((x-origin.x)/cell),j=Math.floor((y-origin.y)/cell),k=Math.floor((z-origin.z)/cell);
    return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:i+nx*(j+k*ny);
  }
  for(const o of objects){
    if(!o.userData.ruinMasonry)continue;
    const g=o.geometry,p=g.attributes.position.array,idx=g.index?.array,n=idx?.length??p.length/3;
    for(let t=0;t<n;t+=3){
      const a=(idx?idx[t]:t)*3,b=(idx?idx[t+1]:t+1)*3,c=(idx?idx[t+2]:t+2)*3;
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
      const divisions=Math.min(31,Math.max(1,Math.ceil(Math.max(Math.hypot(ux,uy,uz),Math.hypot(vx,vy,vz),Math.hypot(vx-ux,vy-uy,vz-uz))/.20)));
      for(let j=0;j<=divisions;j++)for(let i=0;i<=divisions-j;i++){
        const h=index(p[a]+(i*ux+j*vx)/divisions,p[a+1]+(i*uy+j*vy)/divisions,p[a+2]+(i*uz+j*vz)/divisions);
        if(h>=0)grid[h]=1;
      }
    }
  }
  const angles=Array.from({length:7},(_,i)=>[Math.cos(i*2.39996),Math.sin(i*2.39996),.31+.56*((i*.618)%1)]);
  const steps=[.25,.50,.89,1.40,2.14,3.29,4.66],weights=[1,.94,.83,.72,.61,.47,.36];
  for(const o of objects){
    const g=o.geometry,p=g.attributes.position.array,n=g.attributes.normal.array,ao=new Float32Array(p.length/3);
    for(let i=0;i<ao.length;i++){
      const k=i*3,x=n[k],y=n[k+1],z=n[k+2],l=Math.hypot(x,z);
      const sx=l>.02?z/l:1,sz1=l>.02?-x/l:0;
      const ax=y*sz1,ay=z*sx-x*sz1,az=-y*sx;
      let blocked=0;
      for(const [u,v,h] of angles){
        const span=Math.sqrt(1-h*h);
        const dx=x*h+(u*sx+v*ax)*span,dy=y*h+v*ay*span,dz=z*h+(u*sz1+v*az)*span;
        for(let s=0;s<steps.length;s++){
          const a=index(p[k]+x*.24+dx*steps[s],p[k+1]+y*.24+dy*steps[s],p[k+2]+z*.24+dz*steps[s]);
          if(a>=0&&grid[a]){blocked+=weights[s];break;}
        }
      }
      ao[i]=1-.69*blocked/angles.length;
    }
    g.setAttribute('masonrySky',new THREE.BufferAttribute(ao,1));
  }
  const compile=material.onBeforeCompile,priorKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>priorKey+'-stone-contact';
  material.defaultAttributeValues.masonrySky=[1];
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.vertexShader='attribute float masonrySky; varying float vStoneSky;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStoneSky=masonrySky;');
    shader.fragmentShader='varying float vStoneSky;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=vStoneSky;reflectedLight.indirectSpecular*=mix(.6,1.,vStoneSky);');
  };
}
