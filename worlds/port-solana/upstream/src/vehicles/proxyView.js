import {Vector3,Quaternion,Matrix4,Box3,Mesh} from 'three';

// Gameplay publishes the small airspace batches separately from the physical
// fleet. Bind only their presentation meshes, never the route or pursuit state.
// Shell and lamp draws use the same mask. The flight material is shared with
// unrelated drones, so each participating draw gets its own prepared copy.
export function proxyView(game){
  const batches=new Map(),special=new Map();
  const matrix=new Matrix4(),scale=new Vector3(),rotation=new Quaternion(),centre=new Vector3();
  // A full-detail batch can spill into a reduced hull even at 1 m when
  // its slots fill. Both detail levels need independent instance masks.
  const shells=new Set(['pod','hauler','interceptor','commuter','cargo','pursuit'].map(k=>'Airspace / '+k));
  const slot=({name})=>shells.has(name);
  const bounds=geometry=>{
    const box=new Box3().setFromBufferAttribute(geometry.attributes.position);
    return {half:box.getSize(new Vector3()).multiplyScalar(.5),offset:box.getCenter(new Vector3())};
  };
  function warmSingle(mesh){
    // The response craft is detached until the first alert. Give the normal
    // boot compiler both non-instanced variants without drawing another ship.
    if(game.state!=='loading'||!game.events?.on)return;
    const single=game.render.prepareMaterial(mesh.material.clone(),{wetness:false,lodFade:true});
    const sample=new Mesh(mesh.geometry,single);
    sample.name='Flight clearance warm-up';sample.visible=false;
    game.scene.add(sample);
    const off=game.events.on('ready',()=>{sample.removeFromParent();off?.()});
  }
  function bind(mesh,mask){
    const material=mesh.material.clone();
    game.render.prepareMaterial(material,{wetness:false,key:'flightProxyCoverage',onBeforeCompile(shader){
      shader.uniforms.vhBlock=mask;
      shader.vertexShader='uniform float vhBlock[64];\nvarying float vhHide;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvhHide=vhBlock[gl_InstanceID];');
      shader.fragmentShader='varying float vhHide;\n'+shader.fragmentShader
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(vhHide>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<vhHide)discard;`);
    }});
    mesh.material=material;
  }
  function added({child}){
    if(child.isInstancedMesh&&slot(child)&&child.instanceMatrix.count<=64){
      let row=batches.get(child.name);
      if(!row){
        row={mesh:child,mask:{value:new Float32Array(64)},...bounds(child.geometry)};
        batches.set(child.name,row);
      }
      if(child.name==='Airspace / pod')warmSingle(child);
      bind(child,row.mask);
    }else if(child.name==='Meridian / arbiter'&&!special.has(child)&&child.children[0]?.isMesh){
      const coverage={value:1};
      special.set(child,{coverage,...bounds(child.children[0].geometry)});
      for(const m of child.children)if(m.isMesh){
        m.material=game.render.prepareMaterial(m.material.clone(),{wetness:false,lodFade:coverage});
      }
    }
  }
  game.scene?.addEventListener?.('childadded',added);
  function reset(){
    for(const {mask} of batches.values())mask.value.fill(0);
    for(const {coverage} of special.values())coverage.value=1;
  }
  function update(test,radius2,stats){
    let pressure=0;
    const camera=game.camera.position;
    for(const {mesh,mask,half,offset} of batches.values()){
      if(!mesh.visible||!mesh.parent)continue;
      const a=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        const j=16*i+12;
        mask.value[i]=0;
        if((a[j]-camera.x)**2+(a[j+1]-camera.y)**2+(a[j+2]-camera.z)**2>radius2)continue;
        mesh.getMatrixAt(i,matrix);
        if(!matrix.elements[15])continue;
        matrix.decompose(centre,rotation,scale);
        centre.copy(offset).applyMatrix4(matrix);
        const f=test(centre,half.x*scale.x,half.y*scale.y,half.z*scale.z,rotation);
        mask.value[i]=f;
        if(f>0){stats.proxies++;pressure=Math.max(pressure,f)}
      }
    }
    for(const [node,{half,offset,coverage}] of special){
      if(!node.parent||!node.visible){coverage.value=1;continue}
      centre.copy(offset).multiply(node.scale).applyQuaternion(node.quaternion).add(node.position);
      const f=test(centre,half.x*node.scale.x,half.y*node.scale.y,half.z*node.scale.z,node.quaternion);
      coverage.value=1-f;
      if(f>0){stats.proxies++;pressure=Math.max(pressure,f)}
    }
    return pressure;
  }
  return {reset,update};
}
