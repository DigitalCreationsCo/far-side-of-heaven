import { wgsl, wgslFn } from 'three/tsl'

const gap=wgsl(`
fn stationGap(depth: texture_2d<f32>, uv: vec2f, z: f32) -> f32 {
  let size = vec2f(textureDimensions(depth));
  let pixel = clamp(floor(vec2f(uv.x, 1.0 - uv.y) * size), vec2f(0.0), size - 1.0);
  return -textureLoad(depth, vec2i(pixel), 0).r - z;
}`)

// Keep the same 40 ray positions. Issue pairs of independent depth loads
// before testing intersections. Two adjacent steps cannot both cross from
// in front to behind, so at most one needs the five bisection steps.
export const traceWater=wgslFn(`
fn traceWater(depth: texture_2d<f32>, origin: vec3f, dir: vec3f, scale: vec2f) -> vec3f {
  var last = 0.0;
  var inFront = true;
  for (var i = 0; i < 40; i += 2) {
    let j = vec2f(f32(i)) + vec2f(1.0, 2.0);
    let t = 0.018 + j * (0.042 + j * (0.011 + j * 0.00062));
    let a = origin + dir * t.x;
    let b = origin + dir * t.y;
    let ua = a.xy * scale / max(-a.z, 0.05) + 0.5;
    let ub = b.xy * scale / max(-b.z, 0.05) + 0.5;
    let da = stationGap(depth, ua, a.z);
    let db = stationGap(depth, ub, b.z);
    if (a.z >= -0.05 || any(ua < vec2f(0)) || any(ua > vec2f(1))) { break; }
    let validB = b.z < -0.05 && all(ub >= vec2f(0)) && all(ub <= vec2f(1));
    let first = inFront && da >= 0.0;
    if (first || (da < 0.0 && validB && db >= 0.0)) {
      var lo = select(t.x, last, first);
      var hi = select(t.y, t.x, first);
      var uv = select(ub, ua, first);
      var delta = select(db, da, first);
      for (var k = 0; k < 5; k++) {
        let mid = (lo + hi) * 0.5;
        let p = origin + dir * mid;
        let q = p.xy * scale / -p.z + 0.5;
        let d = stationGap(depth, q, p.z);
        if (d >= 0.0) {
          hi = mid;
          uv = q;
          delta = d;
        } else {
          lo = mid;
        }
      }
      let thickness = 0.04 - (origin.z + dir.z * hi) * 0.012;
      if (delta < thickness) {
        let edge = min(uv, 1.0 - uv);
        let fade = smoothstep(0.003, 0.054, min(edge.x, edge.y));
        return vec3f(uv, fade * (1.0 - smoothstep(thickness * 0.24, thickness, delta)));
      }
    }
    if (!validB) { break; }
    inFront = db < 0.0;
    last = t.y;
  }
  return vec3f(0);
}`,[gap])
