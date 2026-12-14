import {Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk} from 'three';

function physical(original) {
  const mat=new MeshPhysicalMaterial();
  MeshStandardMaterial.prototype.copy.call(mat,original);
  mat.transmission=0;
  return mat;
}

function setSkinLighting(mat) {
  mat.sheen=.25;
  mat.sheenColor=new Color(.72,.42,.36);
  mat.sheenRoughness=.82;
  mat.normalScale.setScalar(.25);
  mat.aoMapIntensity=0;
  mat.onBeforeCompile = shader => {
    const physicalChunk=ShaderChunk.lights_physical_pars_fragment;
    const original='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
    if (!physicalChunk.includes(original)) throw Error('Unsupported Three.js lighting shader');
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
      'float foundryThickness;\n'+physicalChunk.replace(original,`
        float rawN = dot(geometryNormal, directLight.direction);
        float wrapN = clamp((rawN + 0.30) / 1.30, 0.0, 1.0);
        vec3 terminator = vec3(1.0, 0.34, 0.23) * (wrapN - dotNL) * foundryThickness;
        reflectedLight.directDiffuse += (irradiance + directLight.color * terminator) * BRDF_Lambert(material.diffuseColor);
      `)).replace('#include <lights_fragment_begin>',`
        foundryThickness = 0.55;
        #ifdef USE_AOMAP
          foundryThickness = texture2D(aoMap, vAoMapUv).r;
        #endif
        #include <lights_fragment_begin>
      `);
  };
  mat.customProgramCacheKey=()=>'foundry-wrap-0.30';
}

export function applyCharacterMaterials(scene,{msaa=false}={}) {
  const materials = new Map();
  function prepare(original) {
    if (materials.has(original)) return materials.get(original);
    const name=original.name.toLowerCase();
    const mat=physical(original);
    if (/cornea/.test(name)) Object.assign(mat,{roughness:.02,transparent:true,opacity:.22,depthWrite:false,envMapIntensity:1.8});
    else if (/iris|eye|sclera/.test(name)) mat.roughness=.75;
    else if (/hair|fringe|scalp|lash|brow/.test(name)) {
      const fringe=/fringe|flyaway/.test(name), cap=/cap|scalp/.test(name);
      const cutoff=cap || fringe ? 0 : .5;
      Object.assign(mat,{transparent:false,depthWrite:true,alphaTest:cutoff,
        alphaHash:fringe && !msaa,alphaToCoverage:msaa && fringe,side:DoubleSide,anisotropy:fringe ? .6 : 0,roughness:mat.roughnessMap?1:.74,specularIntensity:.25,envMapIntensity:.25});
    } else if (mat.userData.ciwFaceDetailCards || /^facedetails/.test(name)) {
      Object.assign(mat,{transparent:false,depthWrite:true,alphaTest:0,alphaToCoverage:msaa,alphaHash:!msaa,
        roughness:.82,specularIntensity:.30,envMapIntensity:.25});
    } else if (/skin|body|face/.test(name)) setSkinLighting(mat);
    // Keep graded fiber opacity for MSAA instead of thresholding the entire strand to opaque.
    if (mat.alphaToCoverage && mat.alphaTest === 0) {
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>','if (diffuseColor.a < 0.035) discard;');
      };
      mat.customProgramCacheKey=()=>'foundry-graded-coverage';
    }
    materials.set(original,mat);
    return mat;
  }
  scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(prepare):prepare(mesh.material);
  });
  for (const old of materials.keys()) old.dispose();
}
