import * as THREE from 'three';

// Two kilometres exceed the extent of the fighter's moving shadow cascade.
// Bake coarse occupancy once in ship space, then sample widening cones along
// the local surface normal. This keeps indirect light out of deep recesses.
export function occupancy(close=false) {
  const [nx,ny,nz,spacing]=close?[128,128,128,.025]:[104,84,496,4.6];
  const origin=close?new THREE.Vector3(103.2,94.6,278.1):new THREE.Vector3();
  const shifted=new THREE.Matrix4();
  const v=new Uint8Array(nx*ny*nz),m=new THREE.Matrix4();
  const X=x=>Math.max(0,Math.min(nx,Math.round(nx*.5+x/spacing)));
  const Y=y=>Math.max(0,Math.min(ny,Math.round(ny*.5+y/spacing)));
  const Z=z=>Math.max(0,Math.min(nz,Math.round(nz*.5+z/spacing)));
  const unit=(x,n)=>(x+.5-n*.5)*spacing;
  function cast(matrix,kind) {
    if(kind==='rod'||kind.startsWith('ring')||kind.startsWith('tube'))return;
    if(close){
      matrix=shifted.copy(matrix);
      matrix.elements[12]-=origin.x;
      matrix.elements[13]-=origin.y;
      matrix.elements[14]-=origin.z;
    }
    const e=matrix.elements;
    if(Math.abs(e[12])>266 || Math.abs(e[13])>207)return;
    const bound=i=>.5*(Math.abs(e[i])+Math.abs(e[i+4])+Math.abs(e[i+8]));
    const w=bound(0),h=bound(1),l=bound(2);
    if(w*h*l<(close?.000005:30))return;
    const a=X(e[12]-w),b=X(e[12]+w),c=Y(e[13]-h),d=Y(e[13]+h);
    const f=Z(e[14]-l),g=Z(e[14]+l);
    const u=m.copy(matrix).invert().elements;
    for(let z=f;z<g;z++)for(let y=c;y<d;y++){
      const pz=unit(z,nz),py=unit(y,ny);
      const cx=py*u[4]+pz*u[8]+u[12],cy=py*u[5]+pz*u[9]+u[13],cz=py*u[6]+pz*u[10]+u[14];
      for(let x=a;x<b;x++){
        const px=unit(x,nx),i=px*u[0]+cx,j=px*u[1]+cy,k=px*u[2]+cz;
        if(kind==='sphere'?i*i+j*j+k*k<.25:Math.max(Math.abs(i),Math.abs(j),Math.abs(k))<.5)
          v[x+nx*(y+ny*z)]=255;
      }
    }
  }
  function loft(sections) {
    for(let j=1;j<sections.length;j++){
      const a=sections[j-1],b=sections[j];
      for(let z=Z(a[0]);z<Z(b[0]);z++){
        const t=(unit(z,nz)-a[0])/(b[0]-a[0]),k=i=>a[i]+(b[i]-a[i])*t;
        const cx=k(1),cy=k(2),w=k(3),h=k(4),bevel=k(5)||.32;
        for(let y=Y(cy-h);y<Y(cy+h);y++){
          const x=w*(1-Math.max(0,Math.abs(unit(y,ny)-cy)/h+bevel-1));
          const q=nx*(y+ny*z);
          v.fill(255,q+X(cx-x),q+X(cx+x));
        }
      }
    }
  }
  const tex=new THREE.Data3DTexture(v,nx,ny,nz);
  tex.format=THREE.RedFormat;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipMapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return {tex,loft,cast,close};
}
