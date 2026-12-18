// Bake families share relief + pigment maps. Tints and finish changes are uniforms.
export const pigments = {
  white:0xeae9e0, cream:0xe9d9b8, salmon:0xde9987, mint:0x9fceb9, aqua:0x82c5c7,
  lemon:0xead693, lavender:0xbdb5d1, peach:0xe8af8f, sky:0x98bed6,
  blue:0x789eb2, green:0x79a598, bronze:0xa5876c, grey:0x899498, gray:0x899498
};

// scale = world metres, r = finish multiplier, m = metalness. Vary uses a second
// decorrelated sample. Preserve bond lines on architectural surfaces with macro only.
const stone = {ground:true,macro:.25,vary:true}, wall = {macro:.18}, terrain = {...stone,macro:.44};
function set(id,scale,style={},color=0xffffff,r=1,m=0) {
  return {id,scale,color,r,m,...style};
}
export const surfaces = {
  asphalt:set(0,4,{...stone,puddles:true}),
  asphalt_old:set(0,4,{...stone,puddles:true,aged:true},0xfffdfa,1.045),
  asphalt_patch:set(32,4,{...stone,puddles:true}),
  road_paint_white:set(30,2,{ground:true,macro:.13},0xebe9da),
  road_paint_yellow:set(30,2,{ground:true,macro:.13},0xf6bd38),
  concrete:set(1,4,stone),
  concrete_sidewalk:set(2,4,{ground:true,puddles:true,macro:.26}),
  pavers:set(3,4,{ground:true,puddles:true,macro:.25}),
  curb:set(1,2,stone,0xe1dfdc),
  terrazzo:set(4,2,stone),
  stucco:set(5,4,{...wall,vary:true},pigments.white),
  stucco_dirty:set(5,4,{...wall,vary:true,aged:true,macro:.4},0xd3c8af),
  brick:set(6,4,wall),
  painted_block:set(7,4,wall,0xd8d3c6),
  plaster_peeling:set(8,4,{...wall,vary:true},0xe2dabf),
  wood_planks:set(9,4,wall),
  boardwalk:set(9,4,{...wall,ground:true,offset:[.391,.652]},0xd2dcd9),
  metal_painted:set(10,2,wall,0xc7c8bf,1,.14),
  metal_brushed:set(11,2,wall,0xbfc1c3,1,.95),
  chrome:set(11,2,{},0xe1e1dc,.31,1),
  steel_rust:set(12,2,{...wall,vary:'vertical'},0xffffff,1,.86),
  corrugated_metal:set(13,4,wall,0xcad2cf,1,.48),
  galvanized:set(14,2,wall,0xb2b3ab,1,.9),
  roof_barrel_tile:set(15,4,{...wall,ground:true}),
  roof_shingle:set(16,4,{...wall,ground:true}),
  roof_membrane:set(36,4,{ground:true,macro:.26}),
  roof_gravel:set(17,4,stone),
  glass_clear:set(18,2,{alpha:.22},0xb9d9df,.76,.27),
  glass_tinted:set(18,2,{alpha:.63},pigments.blue,.98,.46),
  glass_mirror:set(18,2,{},0xa9bcc7,.86,.95),
  glass_block:set(19,2,{},0xeff8f3,1,1),
  sand_dry:set(20,4,terrain),
  sand_wet:set(20,4,terrain,0xbcb3a5,.43),
  grass:set(21,4,terrain),
  dirt:set(22,4,terrain),
  mulch:set(35,4,terrain),
  rock:set(34,4,terrain),
  palm_bark:set(24,2,wall),
  bark:set(23,2,wall),
  leaf:set(25,1,{cutout:.45}),
  foliage:set(37,2,{...wall,vary:true}),
  rubber:set(26,1,{},0x373637),
  tyre:set(33,1,{}),
  plastic:set(10,1,{},0xc9c8bd,1.08),
  fabric:set(27,1,{},0xc5c6c0),
  canvas_awning:set(27,2,{...wall,stripes:true},0xbf5748),
  leather:set(26,1,{},0x633d2b,.69),
  car_paint:set(28,1,{car:true},0x97443d,1,.54),
  carbon:set(29,1,{},0xffffff,1,.42),
  neon:set(18,1,{tube:true},0xfe927a,1.9),
  emissive_screen:set(18,1,{screen:true},0xaccfed,1.4),
  container_steel:set(13,4,{...wall,aged:true},0x99726b,1.13,.28),
  water_pool:set(31,4,{...wall,alpha:.79},0x53c7c7,1,.21),
  window_interior:set(18,1,{room:true},pigments.blue,1.04,.62)
};