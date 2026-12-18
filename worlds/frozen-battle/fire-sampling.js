import * as THREE from 'three';

// The film samples just the green noise channel for every density octave,
// including all three self-shadow probes. Keep the exact bytes and trilinear
// interpolation in a smaller, base-level-only 3D texture for those lookups.
export function specializeFire(booms) {
  const materials = booms.filter(b => b.mesh.visible).map(b => b.mesh.material);
  if (!materials.length) return;
  const source = materials[0].uniforms.uNoise.value;
  const { data, width, height, depth } = source.image;
  const green = new Uint8Array(width * height * depth);
  for (let i = 0; i < green.length; i++) green[i] = data[4 * i + 1];
  const density = new THREE.Data3DTexture(green, width, height, depth);
  density.format = THREE.RedFormat;
  density.minFilter = density.magFilter = THREE.LinearFilter;
  density.wrapS = source.wrapS;
  density.wrapT = source.wrapT;
  density.wrapR = source.wrapR;
  density.needsUpdate = true;

  for (const material of materials) {
    material.uniforms.uBillow = { value: density };
    material.fragmentShader = 'uniform highp sampler3D uBillow;\n' + material.fragmentShader
      .replace('textureLod(uNoise, p, 0.0).g', 'textureLod(uBillow, p, 0.0).r')
      // The lighting probes consume only density. Skip the temperature and
      // fine-grain lookups when their weights are exactly zero.
      .replace('float small = fine ?', 'float small = fine && uDetail.x > 0.0 ?')
      .replace('float tiny = fine ?', 'float tiny = fine && uDetail.y > 0.0 ?')
      .replace('float fold =', 'if (!fine || dens <= 0.004) return vec2(dens, 0.0);\n    float fold =')
      // Within two metres the extinction multiplier is zero. The potentially
      // visible hot core has already been accumulated before this branch.
      .replace('if (f.x > 0.004)', 'if (f.x > 0.004 && t * uR > 2.0)');
    material.needsUpdate = true;
  }
  return density;
}
