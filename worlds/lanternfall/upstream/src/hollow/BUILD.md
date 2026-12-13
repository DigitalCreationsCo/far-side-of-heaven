Internal design guide. Use export function build(b) { ... } in your assigned subfolder/index.js. b is my renderer, instances and materials are handled centrally. Pure JS ES modules, no files outside of your folder. Three import optional. No need to render separately, I'll render and give feedback. No further delegation.
All params in metres, ship local coords, -Z facing, +Y up, X across. b provides these functions:
b.block(mat, [x,y,z], [width,height,length], rot, tint)  // chamfered corners all axes, nonuniform scale
b.box(mat, xyz, size, rot, tint) // cheapest for small trim
b.sphere(mat, xyz, size, rot, tint) // size = DIAMETERS
b.rod(mat, [x1,y1,z1], [x2,y2,z2], radius, tint) // capped cylinder
b.beam(mat, start, end, width, height, tint) // oriented rectangular strut
b.ring(mat, xyz, radius, tubeRadius, rot, tint) // torus normal +Z
b.tube(mat, xyz, radiusAtMinusZ, radiusAtPlusZ, length, rot, tint) // open cone, both sides; axis Z
b.loft(mat, [[z, centerX, centerY, halfWidth, halfHeight, bevelFraction=0.32], ...], tint) // solid custom hull through ordered octagonal sections, negative Z to positive Z. bevelFraction of respective side half widths.
b.rand() // [0..1) seeded reproducible
b.sister // boolean
b.level = 0 // default all views. Set 1 for details <4m only visible up to ~5km, 2 below ~0.75m up to ~800m. Reset 0 at end. 
rot and tint optional. rot = [rx,ry,rz] radians Euler XYZ OR THREE.Quaternion. tint = scalar (0.1 - 2) applied to linear brightness or a hex number THREE color multiplying the base. mat a STRING from: 
'iron' medium-dark warm gunmetal, 'slate' dark cool hull / soot, 'armor' lighter desaturated steely grey, 'steel' bright machined metal, 'black' recesses, 'copper' rich reddish burnished copper, 'bronze' dusk copper, 'oxide' muted green patina, 'foil' gold foil, 'bone' ivory painted markings, 'red' deep red paint, 'glass' dark glazing, 'amber' / 'crimson' / 'lamp' static lights, 'heat' radiator emission controlled by radiatorHeat(p), 'drive' drive emission, 'hot' rupture controlled by damage/breakup. All hull materials will have procedural panel details. Use frequent plate shade variation, asymmetry and deliberately clustered layers of functional detail. Use short chamfered profiles, hardly any slab boxes in silhouette. Primary identifying features are arc cut corners, diagonal ribs and a warm battered ochre copper spine stripe broken into segments. 
Three ship segments: bow [-1100,-330], core [-330,380], aft [380,1100]. EACH must meet shared cut profile at z=-330 and 380: loft cross-section x=0 y=0 hw=114 hh=86 bevel=.34. End here precisely. I'll add adjacent rupture debris. Max ±180 x, ±145 y (except described extremities). Under-keel fictional rail split prongs runs bow and core y=-125, x ±21, each chamfered 26x32 in cross-section at join, tapers into belly at +340 Z. No other objects below y=-152. No detached end loose threads. 
Performance: aim <10k instances per segment (3k level 0 max), concentrate on large forms and 5-50 m detail, separate crew will add close detail. Each sphere ~280 tris, tube 48, ring ~384, rod 28, block 44, box and beam 12. Prefer rods/bands to tiny rings. No direct rendering tools. Test with node --check then return. 
