import * as THREE from 'three';

export const TAU=Math.PI*2, sectors=30, step=TAU/sectors, sides=[1,-1];
export const at=(a,r,z=0,t=0)=>[r*Math.cos(a)-t*Math.sin(a),r*Math.sin(a)+t*Math.cos(a),z];
export const roll=a=>[0,0,a];

// Sweep a section in radius, axial position and optional angular offset. Both
// edges of each panel follow the ring. Only the sharp steps in the profile
// have split normals, so the ceramic surfaces catch long specular highlights.
export function surfacing(k) {
  const bins=new Map();
  function allocate(mat){
    if(!bins.has(mat))bins.set(mat,{p:[],c:[],indices:[]});
    return bins.get(mat);
  }
  function arc(mat,profile,a=0,b=TAU,n=180,shade=.89+.18*k.rand()){
    const data=allocate(mat),m=profile.length, closed=b-a>=TAU-1e-6;
    const positions=Array.from({length:n+1},(_,i)=>{
      const q=a+(b-a)*i/n;
      return profile.map(([r,z,h=0])=>at(q+h,r,z));
    });
    function point(p,v=shade) {
      const q=data.p.length/3;
      data.p.push(...p);data.c.push(v,v,v);
      return q;
    }
    // Build the sidewalls as individually indexed strips.
    const poly=profile.map(([r,z])=>new THREE.Vector2(r,z));
    const reverse=THREE.ShapeUtils.isClockWise(poly);
    for(let j=0;j<m;j++){
      const next=(j+1)%m, start=data.p.length/3;
      for(let i=0;i<(closed?n:n+1);i++){
        point(positions[i][reverse?next:j]);
        point(positions[i][reverse?j:next]);
        if(i<n){
          const u=start+i*2,v=closed&&i===n-1?start:u+2;
          data.indices.push(u,v,v+1, u,v+1,u+1);
        }
      }
    }
    if(!closed){
      const faces=THREE.ShapeUtils.triangulateShape(poly,[]);
      for(const end of [0,n]){
        const base=data.p.length/3;
        positions[end].forEach(p=>point(p,shade*.8));
        for(const [i,j,l] of faces)data.indices.push(base+i,base+(end?l:j),base+(end?j:l));
      }
    }
  }
  function strut(mat,angle,rows,midZ=0){
    const data=allocate(mat), shade=.94+.1*k.rand();
    function face(...pts) {
      const base=data.p.length/3;
      for(const pt of pts){data.p.push(...pt);data.c.push(shade,shade,shade)}
      for(let i=1;i<pts.length-1;i++)data.indices.push(base,base+i,base+i+1);
    }
    const banks=rows.map(([r,y,u,v])=>[[1,-.66],[1,.66],[.66,1],[-.66,1],[-1,.66],[-1,-.66],[-.66,-1],[.66,-1]]
      .map(([i,j])=>at(angle,r,midZ+j*v,y+i*u)));
    face(...banks[0].slice().reverse());face(...banks.at(-1));
    for(let i=1;i<banks.length;i++)for(let j=0;j<8;j++){
      const a=banks[i-1], b=banks[i], t=(j+1)%8;
      face(a[j],a[t],b[t],b[j]);
    }
  }
  function finish(){
    for(const [mat,{p,c,indices}] of bins){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
      g.setIndex(indices);
      g.computeVertexNormals();
      k.mesh(g,mat);
    }
    bins.clear();
  }
  return {arc,strut,finish};
}
