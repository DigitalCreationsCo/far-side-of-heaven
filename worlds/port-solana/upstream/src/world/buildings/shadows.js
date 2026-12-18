import {BufferAttribute} from 'three';

// Address an inscribed, closed prism using only vertices on the original
// rolls. Compact byte indices fit both the beauty and shadow ranges in
// less space than the original 16-bit beauty indices. Compute normals first.
export function shadowPrism(g,n,rings){
  const indices=Array.from(g.index.array),stride=n+1;
  const start=indices.length,m=8;
  const bands=rings===7?[1,3,5]:[1,rings-2];
  for(let j=1;j<bands.length;j++){
    const a=bands[j-1]*stride,b=bands[j]*stride;
    for(let k=0;k<m;k++){
      const i=Math.round(k*n/m),h=Math.round((k+1)*n/m);
      indices.push(a+i,a+h,b+h,a+i,b+h,b+i);
    }
  }
  const top=bands.at(-1)*stride;
  for(let k=1;k<m-1;k++){
    const i=Math.round(k*n/m),h=Math.round((k+1)*n/m);
    indices.push(stride,stride+h,stride+i,top,top+i,top+h);
  }
  g.setIndex(new BufferAttribute(new Uint8Array(indices),1));
  g.setDrawRange(0,start);
}

export function shadowRange(renderer,object,camera,shadowCamera,g){
  const r=g.userData,c=shadowCamera.userData.psCascade??0;
  const count=r.cascades[c]??r.cascades[0];
  if(g.isInstancedBufferGeometry){
    g.instanceCount=count;
    if(r.beauty)g.setDrawRange(r.beauty,g.index.count-r.beauty);
  }else g.drawRange.count=count;
}

export function fullRange(renderer,object,camera,shadowCamera,g){
  const r=g.userData;
  if(g.isInstancedBufferGeometry)g.instanceCount=r.instances??r.cascades[0];
  g.setDrawRange(0,r.beauty??Infinity);
}
