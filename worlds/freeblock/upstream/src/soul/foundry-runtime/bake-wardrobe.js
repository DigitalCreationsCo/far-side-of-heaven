import {BufferAttribute,Color,DoubleSide,LinearFilter,Mesh,MeshBasicMaterial,MeshStandardMaterial,
  Matrix4,Sphere,Vector3,NoToneMapping,OrthographicCamera,PlaneGeometry,Scene,SkinnedMesh,Vector2,Vector4,WebGLRenderTarget} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

function atlas(renderer,materials,channel,columns,tile=256){
  const rows=Math.ceil(materials.length/columns);
  const target=new WebGLRenderTarget(columns*tile,rows*tile,{depthBuffer:false,stencilBuffer:false,minFilter:LinearFilter});
  const previous=renderer.getRenderTarget(),tone=renderer.toneMapping,viewport=renderer.getViewport(new Vector4());
  const scissor=renderer.getScissor(new Vector4()),test=renderer.getScissorTest(),auto=renderer.autoClear;
  const scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,0,2),plane=new PlaneGeometry(2,2);
  const blit=new MeshBasicMaterial({toneMapped:false});scene.add(new Mesh(plane,blit));camera.position.z=1;
  try{
    renderer.setRenderTarget(target);renderer.toneMapping=NoToneMapping;renderer.autoClear=false;renderer.setScissorTest(false);renderer.clear();
    for(const [i,mat]of materials.entries()){
      blit.map=channel==='color'?mat.map:channel==='normal'?mat.normalMap:mat.roughnessMap||mat.metalnessMap;
      if(channel==='color')blit.color.copy(mat.color);
      else if(channel==='normal')blit.color.setRGB(blit.map?1:.5,blit.map?1:.5,1);
      else blit.color.setRGB(1,mat.roughness??1,mat.metalness??0);
      blit.needsUpdate=true;
      renderer.setViewport((i%columns)*tile,Math.floor(i/columns)*tile,tile,tile);renderer.render(scene,camera);
    }
  }finally{
    renderer.setRenderTarget(previous);renderer.setViewport(viewport);renderer.setScissor(scissor);
    renderer.setScissorTest(test);renderer.toneMapping=tone;renderer.autoClear=auto;plane.dispose();blit.dispose();
  }
  return target;
}

function atlasGeometry(mesh,i,columns,rows){
  const geo=mesh.geometry.clone(),pos=geo.attributes.position;
  const colors=geo.attributes.color || new BufferAttribute(new Float32Array(pos.count*3).fill(1),3);
  for(let k=0;k<(mesh.morphTargetInfluences||[]).length;k++){
    const weight=mesh.morphTargetInfluences[k],delta=geo.morphAttributes.position?.[k];if(!weight||!delta)continue;
    for(let j=0;j<pos.count;j++)pos.setXYZ(j,pos.getX(j)+weight*delta.getX(j),pos.getY(j)+weight*delta.getY(j),pos.getZ(j)+weight*delta.getZ(j));
  }
  geo.morphAttributes={};geo.morphTargetsRelative=false;geo.applyMatrix4(mesh.bindMatrix);
  for(const name of Object.keys(geo.attributes))if(!['position','normal','skinIndex','skinWeight','uv','color'].includes(name))geo.deleteAttribute(name);
  const rgb=new Float32Array(pos.count*3),uv=new Float32Array(pos.count*2);
  const src=geo.attributes.uv;
  for(let j=0;j<pos.count;j++){
    rgb.set([colors.getX(j),colors.getY(j),colors.getZ(j)],3*j);
    const x=src?.getX(j)??.5,y=src?.getY(j)??.5;
    uv[2*j]=((i%columns)+x)/columns;uv[2*j+1]=(Math.floor(i/columns)+y)/rows;
  }
  geo.setAttribute('color',new BufferAttribute(rgb,3));geo.setAttribute('uv',new BufferAttribute(uv,2));
  return geo;
}

export function bakeWardrobe(renderer,parts){
  const source=[...parts.values()].filter(p=>['top','bottom','shoes'].includes(p.item.slot)).flatMap(p=>p.meshes)
    .filter(m=>m.visible && m.isSkinnedMesh && m.material.isMaterial && !m.material.transparent && !m.material.alphaTest);
  if(source.length<2)return null;
  const first=source[0],meshes=source.filter(m=>m.skeleton===first.skeleton);
  if(meshes.length<2)return null;
  const materials=[...new Set(meshes.map(m=>m.material))],columns=Math.ceil(Math.sqrt(materials.length)),rows=Math.ceil(materials.length/columns);
  const targets=[],copies=[];
  let geometry,material,merged;
  const dispose=()=>{
    for(const m of meshes)m.visible=true;
    merged?.removeFromParent();geometry?.dispose();material?.dispose();for(const t of targets)t.dispose();
  };
  try{
    for(const channel of ['color','normal','orm'])targets.push(atlas(renderer,materials,channel,columns));
    for(const mesh of meshes)copies.push(atlasGeometry(mesh,materials.indexOf(mesh.material),columns,rows));
    geometry=mergeGeometries(copies,false);if(!geometry){dispose();return null;}
    material=new MeshStandardMaterial({color:new Color(1,1,1),map:targets[0].texture,normalMap:targets[1].texture,
      normalScale:new Vector2(.7,.7),roughnessMap:targets[2].texture,metalnessMap:targets[2].texture,roughness:1,metalness:1,side:DoubleSide,vertexColors:true});
    material.name='Wardrobe Atlas';merged=new SkinnedMesh(geometry,material);merged.name='Baked wardrobe';
    merged.matrix.copy(first.matrix);merged.matrix.decompose(merged.position,merged.quaternion,merged.scale);
    first.parent.add(merged);merged.bind(first.skeleton,new Matrix4());merged.bindMode=first.bindMode;merged.updateMatrixWorld=first.updateMatrixWorld;
    geometry.boundingSphere=new Sphere(new Vector3(0,.95,0),1.6);merged.boundingSphere=geometry.boundingSphere.clone();for(const m of meshes)m.visible=false;
    return {dispose,sources:meshes.length,mesh:merged};
  }catch(error){dispose();throw error;}
  finally{for(const geo of copies)geo.dispose();}
}
