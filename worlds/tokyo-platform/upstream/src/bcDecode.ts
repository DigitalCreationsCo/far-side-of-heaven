// On-GPU WGSL decoders for BC5 (normal), BC6H (unsigned HDR), and BC7 (sRGB color)
// used automatically on mobile WebGPU devices that lack `texture-compression-bc`.

const GPU_BUF = { COPY_DST: 0x0008, UNIFORM: 0x0040, STORAGE: 0x0080 }
const GPU_TEX = { COPY_SRC: 0x01, COPY_DST: 0x02, TEXTURE_BINDING: 0x04, STORAGE_BINDING: 0x08 }

const BC5_WGSL = /* wgsl */ `
struct Params { width: u32, height: u32, blocksX: u32, _pad: u32 };
@group(0) @binding(0) var<storage, read> blocks: array<vec4<u32>>;
@group(0) @binding(1) var outTex: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> p: Params;

fn decodeBC4Channel(w0: u32, w1: u32, idx: u32) -> f32 {
  let e0 = f32(w0 & 0xffu);
  let e1 = f32((w0 >> 8u) & 0xffu);
  let bitPos = 16u + idx * 3u;
  var code: u32;
  if (bitPos + 3u <= 32u) {
    code = (w0 >> bitPos) & 7u;
  } else if (bitPos >= 32u) {
    code = (w1 >> (bitPos - 32u)) & 7u;
  } else {
    let lo = w0 >> bitPos;
    let hi = w1 << (32u - bitPos);
    code = (lo | hi) & 7u;
  }
  var val = 0.0;
  if (code == 0u) {
    val = e0;
  } else if (code == 1u) {
    val = e1;
  } else if (e0 > e1) {
    let k = f32(code - 1u);
    val = ((7.0 - k) * e0 + k * e1) / 7.0;
  } else if (code < 6u) {
    let k = f32(code - 1u);
    val = ((5.0 - k) * e0 + k * e1) / 5.0;
  } else if (code == 6u) {
    val = 0.0;
  } else {
    val = 255.0;
  }
  return val / 255.0;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= p.width || gid.y >= p.height) { return; }
  let bx = gid.x >> 2u;
  let by = gid.y >> 2u;
  let b = blocks[by * p.blocksX + bx];
  let idx = ((gid.y & 3u) << 2u) | (gid.x & 3u);
  let r = decodeBC4Channel(b.x, b.y, idx);
  let g = decodeBC4Channel(b.z, b.w, idx);
  textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(r, g, 0.0, 1.0));
}
`

// Complete Khronos Data Format Specification BC7 (modes 0..7) decoder in WGSL.
const BC7_WGSL = /* wgsl */ `
struct Params { width: u32, height: u32, blocksX: u32, _pad: u32 };
@group(0) @binding(0) var<storage, read> blocks: array<vec4<u32>>;
@group(0) @binding(1) var outTex: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> p: Params;

// 2-subset partition table (64 entries, 16 bits each: 1 bit per texel)
const PART2 = array<u32, 64>(
  0xccccu, 0x8888u, 0xeeeeu, 0xecc8u, 0xc880u, 0xfeecu, 0xfec8u, 0xec80u,
  0xc800u, 0xffecu, 0xfe80u, 0xe800u, 0xffe8u, 0xff00u, 0xfff0u, 0xf000u,
  0xf710u, 0x008eu, 0x7100u, 0x08ceu, 0x008cu, 0x7310u, 0x3100u, 0x8cceu,
  0x088cu, 0x3110u, 0x6666u, 0x366cu, 0x17e8u, 0x0ff0u, 0x718eu, 0x399cu,
  0xaaaau, 0xf0f0u, 0x5a5au, 0x33ccu, 0x3c3cu, 0x55aau, 0x9696u, 0xa55au,
  0x73ceu, 0x13c8u, 0x324cu, 0x3bdcu, 0x6996u, 0xc33cu, 0x9966u, 0x0660u,
  0x0272u, 0x04e4u, 0x4e40u, 0x2720u, 0xc936u, 0x936cu, 0x39c6u, 0x639cu,
  0x9336u, 0x9cc6u, 0x817eu, 0xe718u, 0xccf0u, 0x0fccu, 0x7744u, 0xee22u
);

// 3-subset partition table (64 entries, 32 bits each: 2 bits per texel)
const PART3 = array<u32, 64>(
  0xaa685050u, 0x6a5a5040u, 0x5a5a4200u, 0x5450a0a8u, 0xa5a50000u, 0xa0a05050u, 0x5555a0a0u, 0x5a5a5050u,
  0xaa550000u, 0xaa555500u, 0xaaaa5500u, 0x90909090u, 0x94949494u, 0xa4a4a4a4u, 0xa9a59450u, 0x2a0a4250u,
  0xa5945040u, 0x0a425054u, 0xa5a5a500u, 0x55a0a0a0u, 0xa8a85454u, 0x6a6a4040u, 0xa4a45000u, 0x1a1a0500u,
  0x0050a4a4u, 0xaaa59090u, 0x14696914u, 0x69691400u, 0xa08585a0u, 0xaa821414u, 0x50a4a450u, 0x6a5a0200u,
  0xa9a58000u, 0x5090a0a8u, 0xa8a09050u, 0x24242424u, 0x00aa5500u, 0x24924924u, 0x24499224u, 0x50a50a50u,
  0x500aa550u, 0xaaaa4444u, 0x66660000u, 0xa5a0a5a0u, 0x50a050a0u, 0x69286928u, 0x44aaaa44u, 0x66666600u,
  0xaa444444u, 0x54a854a8u, 0x95809580u, 0x96969600u, 0xa85454a8u, 0x80959580u, 0xaa141414u, 0x96960000u,
  0xaaaa1414u, 0xa05050a0u, 0xa0a5a5a0u, 0x96000000u, 0x40804080u, 0xa9a8a9a8u, 0xaaaaaa44u, 0x2a4a5254u
);

const ANCHOR2 = array<u32, 64>(
  15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,
  15u, 2u, 8u, 2u, 2u, 8u, 8u,15u, 2u, 8u, 2u, 2u, 8u, 8u, 2u, 2u,
  15u,15u, 6u, 8u, 2u, 8u,15u,15u, 2u, 8u, 2u, 2u, 2u,15u,15u, 6u,
   6u, 2u, 6u, 8u,15u,15u, 2u, 2u,15u,15u,15u,15u,15u, 2u, 2u,15u
);

const ANCHOR3A = array<u32, 64>(
   3u, 3u,15u,15u, 8u, 3u,15u,15u, 8u, 8u, 6u, 6u, 6u, 5u, 3u, 3u,
   3u, 3u, 8u,15u, 3u, 3u, 6u,10u, 5u, 8u, 8u, 6u, 8u, 5u,15u,15u,
   8u,15u, 3u, 5u, 6u,10u, 8u,15u,15u, 3u,15u, 5u,15u,15u,15u,15u,
   3u,15u, 5u, 5u, 5u, 8u, 5u,10u, 5u,10u, 8u,13u,15u,12u, 3u, 3u
);

const ANCHOR3B = array<u32, 64>(
  15u, 8u, 8u, 3u,15u,15u, 3u, 8u,15u,15u,15u,15u,15u,15u,15u, 8u,
  15u, 8u,15u, 3u,15u, 8u,15u, 8u, 3u,15u, 6u,10u,15u,15u,10u, 8u,
  15u, 3u,15u,10u,10u, 8u, 9u,10u, 6u,15u, 8u,15u, 3u, 6u, 6u, 8u,
  15u, 3u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u, 3u,15u,15u, 8u
);

const W2 = array<u32, 4>(0u, 21u, 43u, 64u);
const W3 = array<u32, 8>(0u, 9u, 18u, 27u, 37u, 46u, 55u, 64u);
const W4 = array<u32, 16>(0u, 4u, 9u, 13u, 17u, 21u, 26u, 30u, 34u, 38u, 43u, 47u, 51u, 55u, 60u, 64u);

fn readBits(b: vec4<u32>, pos: u32, count: u32) -> u32 {
  if (count == 0u) { return 0u; }
  let wIdx = pos >> 5u;
  let bit = pos & 31u;
  let mask = (1u << count) - 1u;
  let lo = select(select(b.x, b.y, wIdx == 1u), select(b.z, b.w, wIdx == 3u), wIdx >= 2u);
  if (bit + count <= 32u) {
    return (lo >> bit) & mask;
  }
  let hiIdx = wIdx + 1u;
  let hi = select(select(b.x, b.y, hiIdx == 1u), select(b.z, b.w, hiIdx == 3u), hiIdx >= 2u);
  return ((lo >> bit) | (hi << (32u - bit))) & mask;
}

fn unquant(v: u32, bits: u32) -> u32 {
  let s = v << (8u - bits);
  return s | (s >> bits);
}

fn interp(e0: u32, e1: u32, w: u32) -> u32 {
  return ((64u - w) * e0 + w * e1 + 32u) >> 6u;
}

fn weightFor(idx: u32, bits: u32) -> u32 {
  if (bits == 2u) { return W2[idx]; }
  if (bits == 3u) { return W3[idx]; }
  return W4[idx];
}

fn indexBitOffset(texel: u32, bits: u32, a1: u32, a2: u32) -> u32 {
  var o = texel * bits;
  if (texel > 0u) { o -= 1u; }
  if (a1 < 16u && texel > a1) { o -= 1u; }
  if (a2 < 16u && texel > a2) { o -= 1u; }
  return o;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= p.width || gid.y >= p.height) { return; }
  let bx = gid.x >> 2u;
  let by = gid.y >> 2u;
  let b = blocks[by * p.blocksX + bx];
  let texel = ((gid.y & 3u) << 2u) | (gid.x & 3u);

  let modeByte = b.x & 0xffu;
  if (modeByte == 0u) {
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(0.0));
    return;
  }
  let mode = countTrailingZeros(modeByte);
  var pos = mode + 1u;

  var ns = 1u; var pb = 0u; var rb = 0u; var isb = 0u;
  var cb = 0u; var ab = 0u; var epb = 0u; var spb = 0u;
  var ib = 0u; var ib2 = 0u;
  if (mode == 0u) { ns = 3u; pb = 4u; cb = 4u; epb = 1u; ib = 3u; }
  else if (mode == 1u) { ns = 2u; pb = 6u; cb = 6u; spb = 1u; ib = 3u; }
  else if (mode == 2u) { ns = 3u; pb = 6u; cb = 5u; ib = 2u; }
  else if (mode == 3u) { ns = 2u; pb = 6u; cb = 7u; epb = 1u; ib = 2u; }
  else if (mode == 4u) { ns = 1u; rb = 2u; isb = 1u; cb = 5u; ab = 6u; ib = 2u; ib2 = 3u; }
  else if (mode == 5u) { ns = 1u; rb = 2u; cb = 7u; ab = 8u; ib = 2u; ib2 = 2u; }
  else if (mode == 6u) { ns = 1u; cb = 7u; ab = 7u; epb = 1u; ib = 4u; }
  else { ns = 2u; pb = 6u; cb = 5u; ab = 5u; epb = 1u; ib = 2u; }

  let part = readBits(b, pos, pb); pos += pb;
  let rot = readBits(b, pos, rb); pos += rb;
  let idxSel = readBits(b, pos, isb); pos += isb;

  var subset = 0u;
  var a1 = 16u;
  var a2 = 16u;
  if (ns == 2u) {
    subset = (PART2[part] >> texel) & 1u;
    a1 = ANCHOR2[part];
  } else if (ns == 3u) {
    subset = (PART3[part] >> (texel * 2u)) & 3u;
    a1 = ANCHOR3A[part];
    a2 = ANCHOR3B[part];
  }

  let nEp = ns * 2u;
  let rBase = pos;
  let gBase = rBase + nEp * cb;
  let bBase = gBase + nEp * cb;
  let aBase = bBase + nEp * cb;
  let pBase = aBase + nEp * ab;
  let pCount = epb * nEp + spb * ns;
  let idxBase = pBase + pCount;

  let e0i = subset * 2u;
  let e1i = e0i + 1u;

  var r0 = readBits(b, rBase + e0i * cb, cb);
  var r1 = readBits(b, rBase + e1i * cb, cb);
  var g0 = readBits(b, gBase + e0i * cb, cb);
  var g1 = readBits(b, gBase + e1i * cb, cb);
  var b0 = readBits(b, bBase + e0i * cb, cb);
  var b1 = readBits(b, bBase + e1i * cb, cb);
  var a0 = 255u;
  var a1v = 255u;
  if (ab > 0u) {
    a0 = readBits(b, aBase + e0i * ab, ab);
    a1v = readBits(b, aBase + e1i * ab, ab);
  }

  let cbEff = cb + epb + spb;
  let abEff = ab + epb;
  if (epb == 1u) {
    let p0 = readBits(b, pBase + e0i, 1u);
    let p1 = readBits(b, pBase + e1i, 1u);
    r0 = (r0 << 1u) | p0; r1 = (r1 << 1u) | p1;
    g0 = (g0 << 1u) | p0; g1 = (g1 << 1u) | p1;
    b0 = (b0 << 1u) | p0; b1 = (b1 << 1u) | p1;
    if (ab > 0u) { a0 = (a0 << 1u) | p0; a1v = (a1v << 1u) | p1; }
  } else if (spb == 1u) {
    let ps = readBits(b, pBase + subset, 1u);
    r0 = (r0 << 1u) | ps; r1 = (r1 << 1u) | ps;
    g0 = (g0 << 1u) | ps; g1 = (g1 << 1u) | ps;
    b0 = (b0 << 1u) | ps; b1 = (b1 << 1u) | ps;
  }

  r0 = unquant(r0, cbEff); r1 = unquant(r1, cbEff);
  g0 = unquant(g0, cbEff); g1 = unquant(g1, cbEff);
  b0 = unquant(b0, cbEff); b1 = unquant(b1, cbEff);
  if (ab > 0u) {
    a0 = unquant(a0, abEff); a1v = unquant(a1v, abEff);
  }

  let isAnchor = (texel == 0u) || (texel == a1) || (texel == a2);
  let i1Bits = select(ib, ib - 1u, isAnchor);
  let i1Pos = idxBase + indexBitOffset(texel, ib, a1, a2);
  let idx1 = readBits(b, i1Pos, i1Bits);
  let w1 = weightFor(idx1, ib);

  var wC = w1;
  var wA = w1;
  if (ib2 > 0u) {
    let idx2Base = idxBase + 16u * ib - 1u;
    let i2Bits = select(ib2, ib2 - 1u, texel == 0u);
    let i2Pos = idx2Base + select(texel * ib2 - 1u, 0u, texel == 0u);
    let idx2 = readBits(b, i2Pos, i2Bits);
    let w2 = weightFor(idx2, ib2);
    if (idxSel == 1u) {
      wC = w2;
      wA = w1;
    } else {
      wC = w1;
      wA = w2;
    }
  }

  var R = interp(r0, r1, wC);
  var G = interp(g0, g1, wC);
  var B = interp(b0, b1, wC);
  var A = select(255u, interp(a0, a1v, wA), ab > 0u);

  if (rot == 1u) { let tmp = A; A = R; R = tmp; }
  else if (rot == 2u) { let tmp = A; A = G; G = tmp; }
  else if (rot == 3u) { let tmp = A; A = B; B = tmp; }

  textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(f32(R), f32(G), f32(B), f32(A)) / 255.0);
}
`

// Complete Khronos Data Format Specification BC6H (unsigned UF16, all 14 modes) decoder
// outputting directly at half resolution (2x2 box average) into rgba16float to save 75% mobile VRAM.
const BC6H_HALF_WGSL = /* wgsl */ `
struct Params { outWidth: u32, outHeight: u32, blocksX: u32, _pad: u32 };
@group(0) @binding(0) var<storage, read> blocks: array<vec4<u32>>;
@group(0) @binding(1) var outTex: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> p: Params;

const PART2 = array<u32, 32>(
  0xccccu, 0x8888u, 0xeeeeu, 0xecc8u, 0xc880u, 0xfeecu, 0xfec8u, 0xec80u,
  0xc800u, 0xffecu, 0xfe80u, 0xe800u, 0xffe8u, 0xff00u, 0xfff0u, 0xf000u,
  0xf710u, 0x008eu, 0x7100u, 0x08ceu, 0x008cu, 0x7310u, 0x3100u, 0x8cceu,
  0x088cu, 0x3110u, 0x6666u, 0x366cu, 0x17e8u, 0x0ff0u, 0x718eu, 0x399cu
);

const ANCHOR2 = array<u32, 32>(
  15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,15u,
  15u, 2u, 8u, 2u, 2u, 8u, 8u,15u, 2u, 8u, 2u, 2u, 8u, 8u, 2u, 2u
);

const W3 = array<u32, 8>(0u, 9u, 18u, 27u, 37u, 46u, 55u, 64u);
const W4 = array<u32, 16>(0u, 4u, 9u, 13u, 17u, 21u, 26u, 30u, 34u, 38u, 43u, 47u, 51u, 55u, 60u, 64u);

fn rb(b: vec4<u32>, pos: u32, count: u32) -> u32 {
  if (count == 0u) { return 0u; }
  let wIdx = pos >> 5u;
  let bit = pos & 31u;
  let mask = (1u << count) - 1u;
  let lo = select(select(b.x, b.y, wIdx == 1u), select(b.z, b.w, wIdx == 3u), wIdx >= 2u);
  if (bit + count <= 32u) { return (lo >> bit) & mask; }
  let hiIdx = wIdx + 1u;
  let hi = select(select(b.x, b.y, hiIdx == 1u), select(b.z, b.w, hiIdx == 3u), hiIdx >= 2u);
  return ((lo >> bit) | (hi << (32u - bit))) & mask;
}

fn rbit(b: vec4<u32>, pos: u32) -> u32 { return rb(b, pos, 1u); }

fn revBits(v: u32, n: u32) -> u32 {
  var r = 0u;
  for (var i = 0u; i < n; i++) {
    r = (r << 1u) | ((v >> i) & 1u);
  }
  return r;
}

fn signExt(v: u32, bits: u32) -> i32 {
  let sh = 32u - bits;
  return bitcast<i32>(v << sh) >> sh;
}

fn unquantU(v: u32, prec: u32) -> u32 {
  if (prec >= 15u) { return v; }
  if (v == 0u) { return 0u; }
  if (v == ((1u << prec) - 1u)) { return 0xffffu; }
  return ((v << 16u) + 0x8000u) >> prec;
}

fn f16ToF32(h: u32) -> f32 {
  let v = unpack2x16float(h & 0xffffu);
  return v.x;
}

fn finishU(v: u32) -> f32 {
  let h = (v * 31u) >> 6u;
  return f16ToF32(min(h, 0x7bffu));
}

fn decodeBC6H(b: vec4<u32>, texels: vec4<u32>) -> vec3<f32> {
  let m2 = b.x & 3u;
  let m5 = b.x & 31u;
  var twoSub = true;
  var prec = 10u;
  var dBits = vec3<u32>(5u);
  var transformed = true;
  var rw = array<u32, 4>(0u, 0u, 0u, 0u);
  var gw = array<u32, 4>(0u, 0u, 0u, 0u);
  var bw = array<u32, 4>(0u, 0u, 0u, 0u);
  var part = 0u;

  if (m2 == 0u) {
    // Mode 1: 10.5.5.5
    prec = 10u; dBits = vec3<u32>(5u, 5u, 5u);
    rw[0] = rb(b, 5u, 10u);
    gw[0] = rb(b, 15u, 10u);
    bw[0] = rb(b, 25u, 10u);
    rw[1] = rb(b, 35u, 5u);
    gw[1] = rb(b, 45u, 5u);
    bw[1] = rb(b, 55u, 5u);
    rw[2] = rb(b, 65u, 5u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 2u) << 4u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 3u) << 4u);
    rw[3] = rb(b, 71u, 5u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 40u) << 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 60u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u) | (rbit(b, 4u) << 4u);
    part = rb(b, 77u, 5u);
  } else if (m2 == 1u) {
    // Mode 2: 7.6.6.6
    prec = 7u; dBits = vec3<u32>(6u, 6u, 6u);
    rw[0] = rb(b, 5u, 7u);
    gw[0] = rb(b, 15u, 7u);
    bw[0] = rb(b, 25u, 7u);
    rw[1] = rb(b, 35u, 6u);
    gw[1] = rb(b, 45u, 6u);
    bw[1] = rb(b, 55u, 6u);
    rw[2] = rb(b, 65u, 6u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u) | (rbit(b, 2u) << 5u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u) | (rbit(b, 22u) << 5u);
    rw[3] = rb(b, 71u, 6u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 3u) << 4u) | (rbit(b, 4u) << 5u);
    bw[3] = rbit(b, 12u) | (rbit(b, 13u) << 1u) | (rbit(b, 23u) << 2u) | (rbit(b, 32u) << 3u) | (rbit(b, 34u) << 4u) | (rbit(b, 33u) << 5u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 2u) {
    // Mode 3: 11.5.4.4
    prec = 11u; dBits = vec3<u32>(5u, 4u, 4u);
    rw[0] = rb(b, 5u, 10u) | (rbit(b, 40u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (rbit(b, 49u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (rbit(b, 59u) << 10u);
    rw[1] = rb(b, 35u, 5u);
    gw[1] = rb(b, 45u, 4u);
    bw[1] = rb(b, 55u, 4u);
    rw[2] = rb(b, 65u, 5u);
    gw[2] = rb(b, 41u, 4u);
    bw[2] = rb(b, 61u, 4u);
    rw[3] = rb(b, 71u, 5u);
    gw[3] = rb(b, 51u, 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 60u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 6u) {
    // Mode 4: 11.4.5.4
    prec = 11u; dBits = vec3<u32>(4u, 5u, 4u);
    rw[0] = rb(b, 5u, 10u) | (rbit(b, 39u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (rbit(b, 50u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (rbit(b, 59u) << 10u);
    rw[1] = rb(b, 35u, 4u);
    gw[1] = rb(b, 45u, 5u);
    bw[1] = rb(b, 55u, 4u);
    rw[2] = rb(b, 65u, 4u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 75u) << 4u);
    bw[2] = rb(b, 61u, 4u);
    rw[3] = rb(b, 71u, 4u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 40u) << 4u);
    bw[3] = rbit(b, 69u) | (rbit(b, 60u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 10u) {
    // Mode 5: 11.4.4.5
    prec = 11u; dBits = vec3<u32>(4u, 4u, 5u);
    rw[0] = rb(b, 5u, 10u) | (rbit(b, 39u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (rbit(b, 49u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (rbit(b, 60u) << 10u);
    rw[1] = rb(b, 35u, 4u);
    gw[1] = rb(b, 45u, 4u);
    bw[1] = rb(b, 55u, 5u);
    rw[2] = rb(b, 65u, 4u);
    gw[2] = rb(b, 41u, 4u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 40u) << 4u);
    rw[3] = rb(b, 71u, 4u);
    gw[3] = rb(b, 51u, 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 69u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u) | (rbit(b, 75u) << 4u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 14u) {
    // Mode 6: 9.5.5.5
    prec = 9u; dBits = vec3<u32>(5u, 5u, 5u);
    rw[0] = rb(b, 5u, 9u);
    gw[0] = rb(b, 15u, 9u);
    bw[0] = rb(b, 25u, 9u);
    rw[1] = rb(b, 35u, 5u);
    gw[1] = rb(b, 45u, 5u);
    bw[1] = rb(b, 55u, 5u);
    rw[2] = rb(b, 65u, 5u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u);
    rw[3] = rb(b, 71u, 5u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 40u) << 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 60u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u) | (rbit(b, 34u) << 4u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 18u) {
    // Mode 7: 8.6.5.5
    prec = 8u; dBits = vec3<u32>(6u, 5u, 5u);
    rw[0] = rb(b, 5u, 8u);
    gw[0] = rb(b, 15u, 8u);
    bw[0] = rb(b, 25u, 8u);
    rw[1] = rb(b, 35u, 6u);
    gw[1] = rb(b, 45u, 5u);
    bw[1] = rb(b, 55u, 5u);
    rw[2] = rb(b, 65u, 6u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u);
    rw[3] = rb(b, 71u, 6u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 13u) << 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 60u) << 1u) | (rbit(b, 23u) << 2u) | (rbit(b, 33u) << 3u) | (rbit(b, 34u) << 4u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 22u) {
    // Mode 8: 8.5.6.5
    prec = 8u; dBits = vec3<u32>(5u, 6u, 5u);
    rw[0] = rb(b, 5u, 8u);
    gw[0] = rb(b, 15u, 8u);
    bw[0] = rb(b, 25u, 8u);
    rw[1] = rb(b, 35u, 5u);
    gw[1] = rb(b, 45u, 6u);
    bw[1] = rb(b, 55u, 5u);
    rw[2] = rb(b, 65u, 5u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u) | (rbit(b, 23u) << 5u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u);
    rw[3] = rb(b, 71u, 5u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 40u) << 4u) | (rbit(b, 33u) << 5u);
    bw[3] = rbit(b, 13u) | (rbit(b, 60u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u) | (rbit(b, 34u) << 4u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 26u) {
    // Mode 9: 8.5.5.6
    prec = 8u; dBits = vec3<u32>(5u, 5u, 6u);
    rw[0] = rb(b, 5u, 8u);
    gw[0] = rb(b, 15u, 8u);
    bw[0] = rb(b, 25u, 8u);
    rw[1] = rb(b, 35u, 5u);
    gw[1] = rb(b, 45u, 5u);
    bw[1] = rb(b, 55u, 6u);
    rw[2] = rb(b, 65u, 5u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u) | (rbit(b, 23u) << 5u);
    rw[3] = rb(b, 71u, 5u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 40u) << 4u);
    bw[3] = rbit(b, 50u) | (rbit(b, 13u) << 1u) | (rbit(b, 70u) << 2u) | (rbit(b, 76u) << 3u) | (rbit(b, 34u) << 4u) | (rbit(b, 33u) << 5u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 30u) {
    // Mode 10: 6.6.6.6 (untransformed!)
    prec = 6u; transformed = false;
    rw[0] = rb(b, 5u, 6u);
    gw[0] = rb(b, 15u, 6u);
    bw[0] = rb(b, 25u, 6u);
    rw[1] = rb(b, 35u, 6u);
    gw[1] = rb(b, 45u, 6u);
    bw[1] = rb(b, 55u, 6u);
    rw[2] = rb(b, 65u, 6u);
    gw[2] = rb(b, 41u, 4u) | (rbit(b, 24u) << 4u) | (rbit(b, 21u) << 5u);
    bw[2] = rb(b, 61u, 4u) | (rbit(b, 14u) << 4u) | (rbit(b, 22u) << 5u);
    rw[3] = rb(b, 71u, 6u);
    gw[3] = rb(b, 51u, 4u) | (rbit(b, 11u) << 4u) | (rbit(b, 31u) << 5u);
    bw[3] = rbit(b, 12u) | (rbit(b, 13u) << 1u) | (rbit(b, 23u) << 2u) | (rbit(b, 32u) << 3u) | (rbit(b, 34u) << 4u) | (rbit(b, 33u) << 5u);
    part = rb(b, 77u, 5u);
  } else if (m5 == 3u) {
    // Mode 11: 10.10 (1 subset, untransformed)
    twoSub = false; transformed = false; prec = 10u;
    rw[0] = rb(b, 5u, 10u);
    gw[0] = rb(b, 15u, 10u);
    bw[0] = rb(b, 25u, 10u);
    rw[1] = rb(b, 35u, 10u);
    gw[1] = rb(b, 45u, 10u);
    bw[1] = rb(b, 55u, 10u);
  } else if (m5 == 7u) {
    // Mode 12: 11.9 (1 subset)
    twoSub = false; prec = 11u; dBits = vec3<u32>(9u, 9u, 9u);
    rw[0] = rb(b, 5u, 10u) | (rbit(b, 44u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (rbit(b, 54u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (rbit(b, 64u) << 10u);
    rw[1] = rb(b, 35u, 9u);
    gw[1] = rb(b, 45u, 9u);
    bw[1] = rb(b, 55u, 9u);
  } else if (m5 == 11u) {
    // Mode 13: 12.8 (1 subset)
    twoSub = false; prec = 12u; dBits = vec3<u32>(8u, 8u, 8u);
    rw[0] = rb(b, 5u, 10u) | (revBits(rb(b, 43u, 2u), 2u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (revBits(rb(b, 53u, 2u), 2u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (revBits(rb(b, 63u, 2u), 2u) << 10u);
    rw[1] = rb(b, 35u, 8u);
    gw[1] = rb(b, 45u, 8u);
    bw[1] = rb(b, 55u, 8u);
  } else if (m5 == 15u) {
    // Mode 14: 16.4 (1 subset)
    twoSub = false; prec = 16u; dBits = vec3<u32>(4u, 4u, 4u);
    rw[0] = rb(b, 5u, 10u) | (revBits(rb(b, 39u, 6u), 6u) << 10u);
    gw[0] = rb(b, 15u, 10u) | (revBits(rb(b, 49u, 6u), 6u) << 10u);
    bw[0] = rb(b, 25u, 10u) | (revBits(rb(b, 59u, 6u), 6u) << 10u);
    rw[1] = rb(b, 35u, 4u);
    gw[1] = rb(b, 45u, 4u);
    bw[1] = rb(b, 55u, 4u);
  } else {
    return vec3<f32>(0.0);
  }

  let pMask = (1u << prec) - 1u;
  if (transformed) {
    let nEp = select(2u, 4u, twoSub);
    for (var i = 1u; i < nEp; i++) {
      rw[i] = u32(i32(rw[0]) + signExt(rw[i], dBits.x)) & pMask;
      gw[i] = u32(i32(gw[0]) + signExt(gw[i], dBits.y)) & pMask;
      bw[i] = u32(i32(bw[0]) + signExt(bw[i], dBits.z)) & pMask;
    }
  }
  let nEp = select(2u, 4u, twoSub);
  for (var i = 0u; i < nEp; i++) {
    rw[i] = unquantU(rw[i], prec);
    gw[i] = unquantU(gw[i], prec);
    bw[i] = unquantU(bw[i], prec);
  }

  let anchor = select(16u, ANCHOR2[part], twoSub);
  let idxBase = select(65u, 82u, twoSub);
  let idxBits = select(4u, 3u, twoSub);
  var sum = vec3<f32>(0.0);
  for (var k = 0u; k < 4u; k++) {
    let t = texels[k];
    let sub = select(0u, (PART2[part] >> t) & 1u, twoSub);
    let isAnc = (t == 0u) || (t == anchor);
    var off = t * idxBits;
    if (t > 0u) { off -= 1u; }
    if (twoSub && t > anchor) { off -= 1u; }
    let idx = rb(b, idxBase + off, select(idxBits, idxBits - 1u, isAnc));
    let w = select(W4[idx], W3[idx], twoSub);
    let e0 = sub * 2u;
    let e1 = e0 + 1u;
    let r = ((64u - w) * rw[e0] + w * rw[e1] + 32u) >> 6u;
    let g = ((64u - w) * gw[e0] + w * gw[e1] + 32u) >> 6u;
    let bl = ((64u - w) * bw[e0] + w * bw[e1] + 32u) >> 6u;
    sum += vec3<f32>(finishU(r), finishU(g), finishU(bl));
  }
  return sum * 0.25;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= p.outWidth || gid.y >= p.outHeight) { return; }
  // Each output pixel averages a 2x2 quad inside a single 4x4 BC6H block!
  let bx = gid.x >> 1u;
  let by = gid.y >> 1u;
  let b = blocks[by * p.blocksX + bx];
  let qx = (gid.x & 1u) << 1u;
  let qy = (gid.y & 1u) << 1u;
  let t0 = (qy << 2u) | qx;
  let texels = vec4<u32>(t0, t0 + 1u, t0 + 4u, t0 + 5u);
  let rgb = decodeBC6H(b, texels);
  textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(rgb, 1.0));
}
`

type Pipelines = {
  bc5?: Promise<any>
  bc7?: Promise<any>
  bc6h?: Promise<any>
}
const cache = new WeakMap<object, Pipelines>()

function getPipeline(device: any, kind: 'bc5' | 'bc7' | 'bc6h'): Promise<any> {
  let entry = cache.get(device)
  if (!entry) {
    entry = {}
    cache.set(device, entry)
  }
  if (!entry[kind]) {
    const code = kind === 'bc5' ? BC5_WGSL : kind === 'bc7' ? BC7_WGSL : BC6H_HALF_WGSL
    const module = device.createShaderModule({ label: `bc-decode-${kind}`, code })
    entry[kind] = device.createComputePipelineAsync({
      label: `bc-decode-${kind}-pipe`,
      layout: 'auto',
      compute: { module, entryPoint: 'main' }
    })
  }
  return entry[kind]!
}

export async function decodeBCToGpuTexture(
  device: any,
  kind: 'bc5' | 'bc7' | 'bc6h',
  levels: { data: Uint8Array, width: number, height: number }[],
  skipMip0: boolean
): Promise<{ gpuTexture: any, width: number, height: number, format: string, mipLevelCount: number }> {
  const pipe = await getPipeline(device, kind)
  const layout = pipe.getBindGroupLayout(0)

  if (kind === 'bc6h') {
    const src = levels[0]
    const outW = Math.max(1, src.width >> 1)
    const outH = Math.max(1, src.height >> 1)
    const blocksX = Math.ceil(src.width / 4)
    const outTex = device.createTexture({
      label: `bc6h-decoded-${outW}x${outH}`,
      size: [outW, outH, 1],
      mipLevelCount: 1,
      format: 'rgba16float',
      usage: GPU_TEX.TEXTURE_BINDING | GPU_TEX.STORAGE_BINDING
    })
    const blockBuf = device.createBuffer({
      size: src.data.byteLength,
      usage: GPU_BUF.STORAGE | GPU_BUF.COPY_DST
    })
    device.queue.writeBuffer(blockBuf, 0, src.data)
    const params = device.createBuffer({ size: 16, usage: GPU_BUF.UNIFORM | GPU_BUF.COPY_DST })
    device.queue.writeBuffer(params, 0, new Uint32Array([outW, outH, blocksX, 0]))
    const bg = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: blockBuf } },
        { binding: 1, resource: outTex.createView() },
        { binding: 2, resource: { buffer: params } }
      ]
    })
    const enc = device.createCommandEncoder({ label: 'bc6h-decode' })
    const pass = enc.beginComputePass()
    pass.setPipeline(pipe)
    pass.setBindGroup(0, bg)
    pass.dispatchWorkgroups(Math.ceil(outW / 8), Math.ceil(outH / 8), 1)
    pass.end()
    device.queue.submit([enc.finish()])
    blockBuf.destroy()
    params.destroy()
    return { gpuTexture: outTex, width: outW, height: outH, format: 'rgba16float', mipLevelCount: 1 }
  }

  const start = skipMip0 && levels.length > 1 ? 1 : 0
  const used = levels.slice(start)
  const width = used[0].width
  const height = used[0].height
  // Use rgba8unorm storage format; for BC7 sRGB, request viewFormats ['rgba8unorm-srgb']
  // or return rgba8unorm for ASTC re-encoding / sRGB sampling.
  const srgb = kind === 'bc7'
  const decodedTex = device.createTexture({
    label: `${kind}-decoded-${width}x${height}`,
    size: [width, height, 1],
    mipLevelCount: used.length,
    format: 'rgba8unorm',
    usage: GPU_TEX.TEXTURE_BINDING | GPU_TEX.STORAGE_BINDING | (srgb ? GPU_TEX.COPY_SRC : 0)
  })

  const tempBufs: any[] = []
  const enc = device.createCommandEncoder({ label: `${kind}-decode-chain` })
  const pass = enc.beginComputePass()
  pass.setPipeline(pipe)
  for (let i = 0; i < used.length; i++) {
    const lv = used[i]
    const blocksX = Math.ceil(lv.width / 4)
    const blockBuf = device.createBuffer({
      size: lv.data.byteLength,
      usage: GPU_BUF.STORAGE | GPU_BUF.COPY_DST
    })
    device.queue.writeBuffer(blockBuf, 0, lv.data)
    const params = device.createBuffer({ size: 16, usage: GPU_BUF.UNIFORM | GPU_BUF.COPY_DST })
    device.queue.writeBuffer(params, 0, new Uint32Array([lv.width, lv.height, blocksX, 0]))
    tempBufs.push(blockBuf, params)
    const bg = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: blockBuf } },
        { binding: 1, resource: decodedTex.createView({ baseMipLevel: i, mipLevelCount: 1 }) },
        { binding: 2, resource: { buffer: params } }
      ]
    })
    pass.setBindGroup(0, bg)
    pass.dispatchWorkgroups(Math.ceil(lv.width / 8), Math.ceil(lv.height / 8), 1)
  }
  pass.end()

  let finalTex = decodedTex
  let finalFormat = 'rgba8unorm'
  if (srgb) {
    // Copy decoded sRGB bytes into a native rgba8unorm-srgb texture so hardware
    // sRGB-to-linear decode runs automatically when sampled by Three.js.
    const srgbTex = device.createTexture({
      label: `bc7-srgb-${width}x${height}`,
      size: [width, height, 1],
      mipLevelCount: used.length,
      format: 'rgba8unorm-srgb',
      usage: GPU_TEX.TEXTURE_BINDING | GPU_TEX.COPY_DST
    })
    for (let i = 0; i < used.length; i++) {
      const lv = used[i]
      enc.copyTextureToTexture(
        { texture: decodedTex, mipLevel: i },
        { texture: srgbTex, mipLevel: i },
        [lv.width, lv.height, 1]
      )
    }
    finalTex = srgbTex
    finalFormat = 'rgba8unorm-srgb'
  }

  device.queue.submit([enc.finish()])
  if (finalTex !== decodedTex) decodedTex.destroy()
  for (const buf of tempBufs) buf.destroy()
  return { gpuTexture: finalTex, width, height, format: finalFormat, mipLevelCount: used.length }
}
