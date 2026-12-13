// Exact point extrema of the current posed meshes. Projective half-spaces
// discard whole blocks only when they provably cannot extend the silhouette.
import * as T from 'three';

const chunkSize=96;
function group(m){
  const g=m.geometry.getAttribute('position'),n=(m.isInstancedMesh?m.count:1);
  const points=new Float64Array(g.count*n*3);
  const p=new T.Vector3(), instance=new T.Matrix4();
  let k=0;
  for(let i=0;i<n;i++){
    if(m.isInstancedMesh)m.getMatrixAt(i,instance);
    for(let j=0;j<g.count;j++){
      p.fromBufferAttribute(g,j).applyMatrix4(instance).toArray(points,k);
      k+=3;
    }
  }
  function tree(first,end){
    const mid=Math.floor((first+end)/6)*3;
    let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity;
    let children;
    if(end-first>chunkSize*3){
      children=[tree(first,mid),tree(mid,end)];
      for(const s of children){
        a=Math.min(a,s.x0);b=Math.min(b,s.y0);c=Math.min(c,s.z0);
        d=Math.max(d,s.x1);e=Math.max(e,s.y1);f=Math.max(f,s.z1);
      }
    }else{
      for(let k=first;k<end;k+=3){
        a=Math.min(a,points[k]);b=Math.min(b,points[k+1]);c=Math.min(c,points[k+2]);
        d=Math.max(d,points[k]);e=Math.max(e,points[k+1]);f=Math.max(f,points[k+2]);
      }
    }
    return {first,end,x0:a,y0:b,z0:c,x1:d,y1:e,z1:f,children};
  }
  return {points,tree:tree(0,k)};
}
function below(box,a,b,c,d){
  return (a>0?box.x1:box.x0)*a+(b>0?box.y1:box.y0)*b+(c>0?box.z1:box.z0)*c+d<=0;
}
function expand(box,points,e,r) {
  const [x,y,,w,a,b,,c,d,f,,g,h,j,,k]=e;
  // Exclude samples fully behind the near plane.
  if (below(box,w,c,g,k-.058))return;
  if(below(box,x-r.right*w,a-r.right*c,d-r.right*g,h-r.right*k)&&
     below(box,r.left*w-x,r.left*c-a,r.left*g-d,r.left*k-h)&&
     below(box,y-r.top*w,b-r.top*c,f-r.top*g,j-r.top*k)&&
     below(box,r.bottom*w-y,r.bottom*c-b,r.bottom*g-f,r.bottom*k-j))return;
  if (box.children){
    expand(box.children[0],points,e,r);expand(box.children[1],points,e,r);
    return;
  }
  for(let i=box.first;i<box.end;i+=3){
    const u=points[i],v=points[i+1],z=points[i+2];
    const depth=w*u+c*v+g*z+k;
    if(depth<=.058)continue;
    const px=(x*u+a*v+d*z+h)/depth,py=(y*u+b*v+f*z+j)/depth;
    r.right=Math.max(r.right,px);r.left=Math.min(r.left,px);
    r.top=Math.max(r.top,py);r.bottom=Math.min(r.bottom,py);
  }
}
export function silhouette(model) {
  const groups=new Map();
  const view=new T.Matrix4(),clip=new T.Matrix4();
  return (actor,camera)=>{
    const r={right:-Infinity,left:Infinity,bottom:Infinity,top:-Infinity};
    model.position.copy(actor.pos);model.quaternion.copy(actor.quat);
    const controls=model.userData.set;
    controls?.wings?.(actor.wings??0);controls?.throttle?.(actor.throttle??0);
    controls?.bayDoors?.(actor.doors??0);controls?.damage?.(actor.damage??0);
    model.updateMatrixWorld(true);
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    model.traverseVisible(m=>{
      if(!m.isMesh)return;
      if(!groups.has(m))groups.set(m,group(m));
      const bounds=groups.get(m);
      clip.multiplyMatrices(view,m.matrixWorld);
      expand(bounds.tree,bounds.points,clip.elements,r);
    });
    return {left:.5*(1+r.left),right:.5*(1+r.right),top:.5*(1-r.top),bottom:.5*(1-r.bottom)};
  };
}
