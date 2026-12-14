// The preview and world use the same age offsets and neutral morph values.
import { Color } from 'three';
import { controls } from './foundry-runtime/modular-assembler.js';

const neutral = Object.fromEntries(Object.keys(controls).map(key => [key, 0]));
const ageOffset = { young: -.85, adult: .12, mature: 1 };

export function foundryValues(appearance, height) {
  const { morphs = {}, ageGroup, skinTone = 0 } = appearance;
  const ageDetail = Math.max(-1, Math.min(1, (ageOffset[ageGroup] ?? 0) + (morphs.ageDetail ?? 0)));
  return { ...neutral, ...morphs, height, skinTone, ageDetail };
}

const skinAges = new WeakMap();
const dyes = new WeakMap();
const maturity = { young: 0, adult: .47, mature: 1 };

// The two Mercer base meshes share facial landmarks measured from the crown.
// Bind-space creases stay attached to the face during animation and height edits.
function prepareSkinAge(material, baseHeight) {
  const strength = { value: 0 };
  const eyeLine = { value: baseHeight - .12 };
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.skinMaturity = strength;
    shader.uniforms.skinEyeLine = eyeLine;
    shader.vertexShader = 'varying vec3 ageBindPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nageBindPosition = position;');
    shader.fragmentShader = `varying vec3 ageBindPosition;
      uniform float skinMaturity;
      uniform float skinEyeLine;
      float ageFold(float distanceToFold, float width) {
        return 1.0 - smoothstep(0.0, width + fwidth(distanceToFold), abs(distanceToFold));
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float x = abs(ageBindPosition.x);
      float y = ageBindPosition.y - skinEyeLine;
      float face = smoothstep(.075, .115, ageBindPosition.z);
      float brow = 1.0 - smoothstep(.027, .061, x);
      float arch = .008 * pow(x / .05, 2.0);
      float forehead = brow * (ageFold(y - .037 + arch, .0015) + .72 * ageFold(y - .050 + arch, .0013));
      float eyeX = (x - .032) / .024;
      float underEye = (1.0 - smoothstep(.50, 1.0, abs(eyeX))) * ageFold(y + .014 - .007 * eyeX * eyeX, .004);
      float smile = smoothstep(-.085, -.066, y) * (1.0 - smoothstep(-.041, -.026, y))
                  * ageFold(x - (.021 - .32 * (y + .035)), .0045);
      float crease = face * clamp(.28 * forehead + .32 * underEye + .32 * smile, 0.0, .48);
      diffuseColor.rgb *= 1.0 - skinMaturity * crease;
    `);
  };
  material.customProgramCacheKey = () => key + '-mercer-age';
  material.needsUpdate = true;
  skinAges.set(material, strength);
  return strength;
}

function prepareDye(material) {
  const tint = { color: { value: new Color() }, active: { value: 0 }, silver: { value: 0 } };
  dyes.set(material, tint);
  const originalCompile = material.onBeforeCompile.bind(material);
  const originalKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    originalCompile(shader, renderer);
    shader.uniforms.foundryTint = tint.color;
    shader.uniforms.foundryTintActive = tint.active;
    shader.uniforms.foundrySilver = tint.silver;
    // Keep the fiber texture and opacity while allowing light dyes on dark fabrics.
    shader.fragmentShader = `uniform vec3 foundryTint;
uniform float foundryTintActive;
uniform float foundrySilver;
` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float fiberLuminance = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float fiberShade = 0.22 + 0.78 * sqrt(clamp(fiberLuminance, 0.0, 1.0));
      vec3 silverHair = vec3(.72, .75, .77) * (.065 + .935 * pow(max(fiberLuminance, 0.0), .40));
      diffuseColor.rgb = mix(diffuseColor.rgb, silverHair, foundrySilver);
      diffuseColor.rgb = mix(diffuseColor.rgb, foundryTint * fiberShade, foundryTintActive);`);
  };
  material.customProgramCacheKey = () => originalKey + '-foundry-dye';
  material.needsUpdate = true;
  return tint;
}

export function applyFoundrySurface(assembler, appearance, baseHeight) {
  const age = maturity[appearance.ageGroup] ?? maturity.adult;
  const detail = Math.min(1, Math.max(0, age + (appearance.morphs?.ageDetail ?? 0) * .35));
  for (const mesh of assembler.body) {
    for (const material of [].concat(mesh.material)) {
      if (material.name !== 'Skin') continue;
      const strength = skinAges.get(material) || prepareSkinAge(material, baseHeight);
      strength.value = detail;
      material.normalScale.setScalar(.25 + detail * .85);
    }
  }
  for (const [slot, part] of assembler.parts) {
    const hex = appearance.dyes?.[slot];
    const silver = slot === 'hair' && !hex ? age * age * .94 : 0;
    for (const mesh of part.meshes) {
      for (const material of [].concat(mesh.material)) {
        const tint = dyes.get(material) || ((hex || silver) && prepareDye(material));
        if (!tint) continue;
        tint.silver.value = silver;
        tint.active.value = hex ? 1 : 0;
        if (hex) tint.color.value.set(hex);
      }
    }
  }
}

const waistFits = new WeakMap();
const hemmed = new WeakSet();

// The modular source cuts these hems on triangle boundaries. Level just the
// protruding end vertices in bind space, keeping the original cloth and rig.
function finishHem(mesh, depth) {
  const positions = mesh.geometry.attributes.position;
  if (hemmed.has(positions)) return;
  let lowest = Infinity;
  for (let i = 0; i < positions.count; i++) lowest = Math.min(lowest, positions.getY(i));
  const hem = lowest + depth;
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < hem) positions.setY(i, hem);
  }
  positions.needsUpdate = true;
  hemmed.add(positions);
}

// The jacket's fitted lower panels overlap the raised belt on the cropped trousers.
// Taper only the covered waistband, and restore its authored shape when the jacket comes off.
export function fitFoundryLayers(assembler) {
  const top = assembler.parts.get('top');
  if (top?.item.id === 'shop-apron') {
    for (const mesh of top.meshes) if (mesh.userData.assetSource === 'male_worksuit01') finishHem(mesh, .045);
  }
  const bottom = assembler.parts.get('bottom');
  if (bottom?.item.id !== 'cropped-trousers') return;
  const tucked = assembler.parts.get('top')?.item.id === 'leather-jacket';
  for (const mesh of bottom.meshes) {
    finishHem(mesh, .016);
    const attribute = mesh.geometry.attributes.position;
    let fit = waistFits.get(attribute);
    if (!fit && !tucked) continue;
    if (!fit) {
      const positions = new Float32Array(attribute.count * 3);
      let belt = -Infinity;
      for (let i = 0; i < attribute.count; i++) {
        positions.set([attribute.getX(i), attribute.getY(i), attribute.getZ(i)], i * 3);
        belt = Math.max(belt, positions[i * 3 + 1]);
      }
      fit = { positions, belt, tucked:false };
      waistFits.set(attribute, fit);
    }
    if (fit.tucked === tucked) continue;
    for (let i = 0; i < attribute.count; i++) {
      const x = fit.positions[i*3], y = fit.positions[i*3+1], z = fit.positions[i*3+2];
      const t = tucked ? Math.max(0, Math.min(1, (y / fit.belt - .835) / .12)) : 0;
      const taper = t * t * (3 - 2*t);
      attribute.setXYZ(i, x * (1 - .15*taper), y, z * (1 - .38*taper));
    }
    attribute.needsUpdate = true;
    fit.tucked = tucked;
  }
}
