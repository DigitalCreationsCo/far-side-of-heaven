// The hull material: three scales of plating with bevelled seams, rivets, paint wear, grime streaks,
// window rows, battle scorching and glowing torn edges, all computed per pixel so it holds up close.
import * as THREE from 'three';
import { noise3D } from '../gfx/noise.js';

export const shared = {
  uTau: { value: 0 },                       // battle clock
  uEye: { value: new THREE.Vector3() },     // camera, for shrinking debris that would fill the lens
};
const DAMAGE = 10;

// rigid-body debris: p = p0 + v*age, spinning about its own axis. Used by the colour and shadow passes.
export const BALLISTIC_PARS = /* glsl */ `
  attribute vec3 aP0, aV, aScale; attribute vec4 aSpin; attribute float aBirth;
  uniform float uTau; uniform vec3 uEye;
  varying float vAge;
  mat3 gR; float gAge, gShow; vec3 gC; bool gReady = false;
  void ballistic() {
    if (gReady) return;
    gReady = true;
    float rate = length(aSpin.xyz);
    vec3 a = rate > 1e-5 ? aSpin.xyz / rate : vec3(0.0, 1.0, 0.0);
    float t = aSpin.w + rate * max(uTau - aBirth, 0.0), s = sin(t), c = cos(t), k = 1.0 - c;
    gR = mat3(
      a.x*a.x*k + c,     a.x*a.y*k + a.z*s, a.x*a.z*k - a.y*s,
      a.x*a.y*k - a.z*s, a.y*a.y*k + c,     a.y*a.z*k + a.x*s,
      a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, a.z*a.z*k + c);
    gAge = uTau - aBirth;
    gC = aP0 + aV * max(gAge, 0.0);
    float size = max(aScale.x, max(aScale.y, aScale.z));
    gShow = smoothstep(0.0, 0.06, gAge) * smoothstep(size * 1.2 + 1.0, size * 2.2 + 3.0, distance(gC, uEye));
  }
`;

const FRAG_PARS = /* glsl */ `
  varying vec3 vHP, vHN, vNx, vNy, vNz;
  uniform highp sampler3D uNoise;
  uniform float uTau, uPanel, uWin;
  uniform vec3 uAccent, uWinColor;
  uniform vec4 uDamage[${DAMAGE}]; uniform float uDamageT[${DAMAGE}];
  uniform float uStripe, uRoomOn; uniform vec4 uRoom; uniform sampler2D uRoomMap;
  float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // recursive plating: x = distance to the nearest seam, y = panel id, zw = position inside the panel
  vec4 plating(vec2 p, vec2 size, float seed, out vec2 dir) {
    vec2 g = p / size;
    g.x += hh(vec2(floor(g.y), seed)) * 5.0;
    vec2 cell = floor(g), f = fract(g), lo = vec2(0.0), hi = vec2(1.0);
    float id = hh(cell + seed);
    for (int i = 0; i < 3; i++) {
      if (hh(vec2(id * 91.7, float(i) + seed)) < 0.22) break;
      float s = 0.3 + 0.4 * hh(vec2(id * 37.3, float(i) * 3.1));
      vec2 ext = (hi - lo) * size;
      if (ext.x > ext.y) { float m = mix(lo.x, hi.x, s); if (f.x < m) { hi.x = m; id = fract(id * 7.31 + 0.13); } else { lo.x = m; id = fract(id * 5.17 + 0.57); } }
      else { float m = mix(lo.y, hi.y, s); if (f.y < m) { hi.y = m; id = fract(id * 3.77 + 0.29); } else { lo.y = m; id = fract(id * 9.13 + 0.71); } }
    }
    vec2 d0 = (f - lo) * size, d1 = (hi - f) * size, dm = min(d0, d1);
    float edge;
    if (dm.x < dm.y) { edge = dm.x; dir = vec2(d0.x < d1.x ? -1.0 : 1.0, 0.0); }
    else { edge = dm.y; dir = vec2(0.0, d0.y < d1.y ? -1.0 : 1.0); }
    return vec4(edge, id, d0.x, d0.y);
  }
  float seam(float edge, float w, float px) { return (1.0 - smoothstep(w - px * 0.6, w + px * 0.6, edge)) * clamp(w * 2.2 / px, 0.0, 1.0); }
`;

const SURFACE = /* glsl */ `
  vec3 an = abs(vHN);
  vec2 uvp; vec3 axU, axV;
  if (an.y >= an.x && an.y >= an.z) { uvp = vHP.xz; axU = vec3(1.0, 0.0, 0.0); axV = vec3(0.0, 0.0, 1.0); }
  else if (an.z >= an.x) { uvp = vHP.xy; axU = vec3(1.0, 0.0, 0.0); axV = vec3(0.0, 1.0, 0.0); }
  else { uvp = vHP.zy; axU = vec3(0.0, 0.0, 1.0); axV = vec3(0.0, 1.0, 0.0); }
  float px = max(length(fwidth(vHP)) * 0.7, 1e-4);
  float P = uPanel;
  vec2 d1, d2, d3;
  vec4 L1 = plating(uvp, vec2(4.4, 2.5) * P, 1.7, d1);
  vec4 L2 = plating(uvp, vec2(1.25, 0.8) * P, 8.3, d2);
  vec4 L3 = plating(uvp, vec2(0.38, 0.27) * P, 3.1, d3);
  float line1 = seam(L1.x, 0.034 * P, px), line2 = seam(L2.x, 0.012 * P, px), line3 = seam(L3.x, 0.0045 * P, px);
  float grimeA = texture(uNoise, vHP * vec3(0.011, 0.085, 0.085)).r;
  float grimeB = texture(uNoise, vHP * 0.037 + 0.31).b;
  float grain = texture(uNoise, vHP * 0.9).a;
  float tone = 0.93 + 0.13 * L1.y;       // a model-maker's paint: one grey, panels only just apart
  tone *= 0.97 + 0.06 * L2.y;
  if (L2.y > 0.965) tone *= 0.62;
  if (L1.y < 0.012) diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, 0.7);
  diffuseColor.rgb *= tone;
  float grime = smoothstep(0.5, 0.82, grimeA) * 0.65 + smoothstep(0.58, 0.86, grimeB) * 0.55;
  diffuseColor.rgb *= 1.0 - 0.45 * clamp(grime, 0.0, 1.0);
  diffuseColor.rgb *= 0.9 + 0.2 * grain;
  diffuseColor.rgb *= (1.0 - 0.7 * line1) * (1.0 - 0.34 * line2) * (1.0 - 0.13 * line3);
  float wear = smoothstep(0.09, 0.02, L1.x) * (1.0 - line1) * smoothstep(0.52, 0.8, texture(uNoise, vHP * 0.31).r);
  diffuseColor.rgb += wear * 0.14;
  // rivets along the big seams
  float along = abs(d1.x) > 0.5 ? L1.w : L1.z;
  float rivet = (1.0 - smoothstep(0.018, 0.018 + px, length(vec2(L1.x - 0.1 * P, (fract(along / 0.2) - 0.5) * 0.2)))) * clamp(0.03 / px, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 + rivet * 0.45;
  float rough = clamp(0.46 + (L2.y - 0.5) * 0.36 + grime * 0.3 - wear * 0.2, 0.2, 0.95);
  float metal = L2.y < 0.05 ? 0.9 : 0.5;
  vec3 tilt = (axU * d1.x + axV * d1.y) * smoothstep(0.11 * P, 0.0, L1.x) * 0.7 * clamp(0.1 * P / px, 0.0, 1.0)
            + (axU * d2.x + axV * d2.y) * smoothstep(0.04 * P, 0.0, L2.x) * 0.5 * clamp(0.04 * P / px, 0.0, 1.0)
            + (axU * d3.x + axV * d3.y) * smoothstep(0.016 * P, 0.0, L3.x) * 0.3 * clamp(0.016 * P / px, 0.0, 1.0)
            + (axU * (L1.y - 0.5) + axV * (L2.y - 0.5)) * 0.05;
  vec3 glowAdd = vec3(0.0);

  // window rows on the sides
  if (uWin > 0.0 && gl_FrontFacing && (an.z > 0.62 || an.x > 0.85)) {
    float rowH = 0.46;
    float ry = floor(vHP.y / rowH);
    float u = an.z > 0.62 ? vHP.x : vHP.z;
    float rowOn = step(1.0 - 0.17 * uWin, hh(vec2(ry, 3.0 + floor(u / 11.0))));
    float block = step(0.55, hh(vec2(floor(u / 2.9), ry)));
    float cx = floor(u / 0.24);
    float lit = rowOn * block * step(0.32, hh(vec2(cx, ry)));
    vec2 l = vec2((fract(u / 0.24) - 0.5) * 0.24, (fract(vHP.y / rowH) - 0.5) * rowH);
    float rect = (1.0 - smoothstep(0.062 - px * 0.5, 0.062 + px * 0.5, abs(l.x))) * (1.0 - smoothstep(0.045 - px * 0.5, 0.045 + px * 0.5, abs(l.y)));
    float frame = (1.0 - step(0.095, abs(l.x))) * (1.0 - step(0.085, abs(l.y)));
    diffuseColor.rgb *= 1.0 - 0.7 * frame * rowOn * block * clamp(0.08 / px, 0.0, 1.0);
    float cover = mix(rect, 0.1, clamp(px / 0.16 - 0.6, 0.0, 1.0));
    float warm = hh(vec2(cx * 0.13, ry));
    glowAdd += mix(uWinColor, vec3(0.65, 0.8, 1.0), step(0.86, warm)) * cover * lit * (1.1 + 2.6 * hh(vec2(cx, ry + 9.0)));
  }

  // scorching and molten cracks around hits, once the battle clock passes them
  for (int i = 0; i < ${DAMAGE}; i++) {
    float R = uDamage[i].w, age = uTau - uDamageT[i];
    if (R <= 0.0 || age <= 0.0) continue;
    float dist = distance(vHP, uDamage[i].xyz);
    if (dist > R * 2.0) continue;
    float dd = dist / R + (texture(uNoise, vHP * 0.13).r - 0.5) * 1.5 + (texture(uNoise, vHP * 0.5).b - 0.5) * 0.5;
    float scorch = smoothstep(1.3, 0.55, dd) * min(age * 5.0, 1.0);
    diffuseColor.rgb *= 1.0 - 0.82 * scorch;
    rough = mix(rough, 0.9, scorch);
    float vein = abs(texture(uNoise, vHP * 0.21).r - 0.5) + abs(texture(uNoise, vHP * 0.83).b - 0.5) * 0.35;
    float crack = smoothstep(0.035, 0.004, vein) * smoothstep(0.55, 0.78, texture(uNoise, vHP * 0.11 + 0.4).b);
    float rim = smoothstep(0.1, 0.0, abs(dd - 0.8)) * smoothstep(0.5, 0.75, texture(uNoise, vHP * 0.9).r);
    glowAdd += vec3(5.0, 1.25, 0.16) * (scorch * crack * smoothstep(1.2, 0.3, dd) + rim * 0.35) * exp(-age * 0.13);
  }

  // painted livery: long accent stripes and darker armour belts give the plating a design to follow
  if (uStripe > 0.0) {
    float s1 = (1.0 - smoothstep(0.55, 0.6, abs(vHP.y - 2.9))) * step(an.y, 0.8);
    float s2 = (1.0 - smoothstep(0.14, 0.17, abs(vHP.y - 1.85))) * step(an.y, 0.8);
    float paintMask = max(s1, s2) * step(-76.0, vHP.x) * step(vHP.x, 74.0) * step(0.1, L2.y);
    paintMask *= 1.0 - 0.6 * smoothstep(0.62, 0.8, texture(uNoise, vHP * 0.23 + 0.6).b);
    diffuseColor.rgb = mix(diffuseColor.rgb, uAccent * (0.8 + 0.3 * L2.y), paintMask * 0.9);
    float belt = 1.0 - smoothstep(1.5, 1.56, abs(vHP.y + 1.6));
    diffuseColor.rgb *= 1.0 - 0.35 * belt * step(an.y, 0.8);
  }

  // lamplight inside the opened decks
  if (uRoomOn > 0.0) {
    float deck = (vHP.y - uRoom.x) / uRoom.y;
    vec2 ruv = vec2((vHP.z + 24.0) / 48.0, (floor(deck) + 0.5) / 16.0);
    vec3 lamp = texture(uRoomMap, ruv).rgb;
    float h = fract(deck);
    float depthIn = (uRoom.z - vHP.x) * uRoom.w;
    float inside = smoothstep(-2.5, 0.0, depthIn) * (1.0 - smoothstep(8.0, 11.0, depthIn));
    float pool = 0.12 + 1.7 * smoothstep(0.5, 0.78, texture(uNoise, vHP * 0.23).g);   // pools, not painted rooms
    glowAdd += diffuseColor.rgb * lamp * (0.18 + 1.5 * h * h * h) * inside * pool * 2.5;
  }
  if (!gl_FrontFacing) { diffuseColor.rgb *= 0.22; rough = 0.9; }
`;

let blankTex;
function blank() {
  if (!blankTex) { blankTex = new THREE.DataTexture(new Uint8Array(4), 1, 1); blankTex.needsUpdate = true; }
  return blankTex;
}

export function hullMaterial({
  windows = 0, accent = new THREE.Color(0.55, 0.16, 0.035), winColor = new THREE.Color(1.0, 0.72, 0.42),
  side = THREE.FrontSide, damage = [], hot = false, ballistic = false, panel = 1, color = 0xffffff,
  stripe = 0, rooms = null,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5, metalness: 0.55, side });
  const uni = {
    uNoise: { value: noise3D() },
    uPanel: { value: panel }, uWin: { value: windows }, uAccent: { value: accent }, uWinColor: { value: winColor },
    uDamage: { value: Array.from({ length: DAMAGE }, (_, i) => (damage[i] ? new THREE.Vector4(...damage[i].c, damage[i].r) : new THREE.Vector4())) },
    uDamageT: { value: Array.from({ length: DAMAGE }, (_, i) => damage[i]?.t ?? 0) },
    uTau: shared.uTau, uEye: shared.uEye,
    uStripe: { value: stripe }, uRoomOn: { value: rooms ? 1 : 0 },
    uRoom: { value: rooms ? new THREE.Vector4(rooms.y0, rooms.pitch, rooms.x, rooms.dir) : new THREE.Vector4(0, 1, 0, 1) },
    uRoomMap: { value: rooms ? rooms.map : blank() },
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    let vs = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vHP, vHN, vNx, vNy, vNz;
      ${hot ? 'attribute float aHot; varying float vHot;' : ''}
      ${ballistic ? BALLISTIC_PARS : ''}`);
    if (ballistic) {
      vs = vs
        .replace('#include <beginnormal_vertex>', 'ballistic();\n vec3 objectNormal = gR * normalize(normal / max(aScale, vec3(1e-4)));')
        .replace('#include <begin_vertex>', 'ballistic();\n vec3 transformed = gR * (position * aScale * gShow) + gC;\n vAge = gAge;');
    }
    vs = vs.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      ${ballistic ? `
        vHP = position * aScale + aP0 * 0.37;
        vHN = normalize(normal / max(aScale, vec3(1e-4)));
        mat3 nm = normalMatrix * gR;` : `
        vec3 hp = transformed, hn = objectNormal;
        #ifdef USE_INSTANCING
          hp = (instanceMatrix * vec4(hp, 1.0)).xyz;
          hn = mat3(instanceMatrix) * (hn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        #endif
        vHP = hp; vHN = normalize(hn);
        mat3 nm = normalMatrix;`}
      vNx = nm[0]; vNy = nm[1]; vNz = nm[2];
      ${hot ? 'vHot = aHot;' : ''}`);
    s.vertexShader = vs;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${hot ? 'varying float vHot;' : ''}\n${ballistic ? 'varying float vAge;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${SURFACE}\n${hot ? `
        {
          float since = ${ballistic ? 'vAge' : '1.4'};
          float flick = texture(uNoise, vHP * 1.7).r;
          glowAdd += vec3(6.0, 1.4, 0.16) * vHot * smoothstep(0.56, 0.84, flick) * exp(-max(since, 0.0) * 0.4);
        }` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + mat3(vNx, vNy, vNz) * tilt * (gl_FrontFacing ? 1.0 : -1.0));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += glowAdd;');
  };
  mat.customProgramCacheKey = () => `hull|${hot}|${ballistic}|${side}`;
  return mat;
}

// shadow pass for ballistic debris
export function ballisticDepthMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTau = shared.uTau;
    s.uniforms.uEye = shared.uEye;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BALLISTIC_PARS}`)
      .replace('#include <begin_vertex>', 'ballistic();\n vec3 transformed = gR * (position * aScale * gShow) + gC;');
  };
  mat.customProgramCacheKey = () => 'ballistic-depth';
  return mat;
}

export const glowMat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), vertexColors: true });
