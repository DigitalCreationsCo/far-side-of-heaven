import {Frustum,Matrix4,Plane,Sphere,Vector3} from 'three';

// Clip a caster swept along the light ray against all six receiver planes.
// Requiring a shared interval of ray distances is tighter than independently
// growing every plane out to the entire caster reach. This is conservative for
// off-camera casters, including a tower whose shadow crosses a street.
export function receiverTest(camera){
  const view=new Matrix4(),frustum=new Frustum(),sphere=new Sphere();
  const center=new Vector3(),half=new Vector3(),direction=new Vector3();
  const planes=frustum.planes,speeds=new Float64Array(6);
  planes[4]=new Plane();planes[5]=new Plane();
  let epoch=-1;
  return function reaches(o,sun,split,frame){
    if(sun.y<=0)return true;
    if(epoch!==frame){
      epoch=frame;
      view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view);
      const e=camera.matrixWorldInverse.elements;
      direction.set(-e[2],-e[6],-e[10]);
      planes[4].normal.copy(direction);planes[5].normal.copy(direction).negate();
      for(let j=0;j<6;j++)speeds[j]=-planes[j].normal.dot(sun);
    }
    const z=camera.matrixWorldInverse.elements[14];
    planes[4].constant=-z-Math.max(0,split.x);
    planes[5].constant=z+split.y;
    const box=o.isInstancedMesh?o.boundingBox:o.geometry.boundingBox;
    const bounds=o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere;
    const mat=o.matrixWorld,e=mat.elements;
    let hx,hy,hz;
    if(box&&!box.isEmpty()){
      box.getCenter(center).applyMatrix4(mat);
      box.getSize(half).multiplyScalar(.5);
      hx=Math.abs(e[0])*half.x+Math.abs(e[4])*half.y+Math.abs(e[8])*half.z;
      hy=Math.abs(e[1])*half.x+Math.abs(e[5])*half.y+Math.abs(e[9])*half.z;
      hz=Math.abs(e[2])*half.x+Math.abs(e[6])*half.y+Math.abs(e[10])*half.z
    }else if(bounds&&bounds.radius>0){
      sphere.copy(bounds).applyMatrix4(mat);center.copy(sphere.center);hy=sphere.radius
    }else return true;
    // Extend several metres past the lowest receiver, including the sea plane.
    let enter=0,exit=Math.max(0,center.y+hy+6)/sun.y;
    const margin=1.4+split.y*.007;
    for(let i=0;i<6;i++){
      const plane=planes[i],n=plane.normal,speed=speeds[i];
      const extent=hx===undefined?hy:Math.abs(n.x)*hx+Math.abs(n.y)*hy+Math.abs(n.z)*hz;
      const d=plane.distanceToPoint(center)+extent+margin;
      if(speed>0)enter=Math.max(enter,-d/speed);
      else if(speed<0)exit=Math.min(exit,-d/speed);
      else if(d<0)return false;
      if(enter>exit)return false
    }
    return true
  }
}
