# World boundaries in `world.js`

Every world must declare its walkable plot in `worlds/<world>/world.js`. This file is the authoritative
specification. `world.json` scale fields still establish units, but portal clipping, edge distances,
movement, fading, preloading, and boundary correctness all use the exported `boundary` object.

The export must be cheap: `world.js` is imported once at startup to read metadata, before any world is
constructed. Do not import the upstream scene at module top level merely to compute constants.

## Minimal example

```js
export const boundary = {
  plot: { center: [0, 0], yaw: 0 },
  shape: { type: 'rect', center: [0, 0], width: 180, depth: 120, rotation: 0 },
};

export const preload = [
  'upstream/assets/city.glb',
  'upstream/assets/albedo.ktx2',
];

export async function create(ctx) {
  // Heavy upstream imports go here, not at module top level.
}
```

All boundary coordinates are in the world's own scene units. Convert metres with `unitsPerMeter`; one
metre is one metre in the shared walk, regardless of how large a scene unit is in a particular world.

## `plot`

`plot` defines the world-centred coordinate frame used by the shared player:

```js
plot: { center: [x, z], yaw }
```

- `center` is the plot centre in scene units.
- `yaw` rotates the plot in radians. Positive yaw rotates local plot-east toward scene `+z`.
- Omit `center` only when it is `[0, 0]`; omit `yaw` only when it is `0`.

The four plot axes are:

| Plot direction | Scene direction for `yaw = 0` |
|---|---|
| east | `+x` |
| west | `-x` |
| south | `+z` |
| north | `-z` |

For yaw `r`, east is approximately `[cos(r), -sin(r)]` and south is `[sin(r), cos(r)]` in scene x/z.
The manifest's legacy `origin`/`yaw` fields are only a fallback; prefer `boundary.plot`.

For camera-driven films, measure the opening camera x/z and use it as the plot centre when it should be
the player's spawn centre. If the opening shot looks along a different axis, encode that in `yaw` rather
than hiding rotation inside scene-space coordinates.

## `shape`

`shape` is the material portal boundary. It describes where this world's material geometry is allowed
to exist for compositing. It is not a gameplay wall and not merely a visual fade curve.

### Rectangle

```js
shape: {
  type: 'rect',
  center: [x, z],       // scene units
  width,                // local x width in scene units
  depth,                // local z depth in scene units
  rotation,             // radians; same sign convention as plot yaw
}
```

The rectangle must be finite and positive in both dimensions. Its centre should usually match the plot
centre. A mismatch is permitted for authored scenes that intentionally extend further on one side, but
it makes movement and edge distances asymmetric.

### Circle

```js
shape: {
  type: 'circle',
  center: [x, z],
  radius,
}
```

Use a circle only for genuinely circular islands or arenas. Rectangles are generally easier to align
with the square atlas cells and produce less empty clipped space at corners.

## Edge distances and fades

Movement distances are measured in metres from the plot centre along the plot axes to the
rectangle/circle edge. They may differ by direction. Discovery is separate from crossing:

```text
range = min(30 m, 0.8 × neighbouring footprint diameter)
weight = smoothstep(0, range, range - distance to neighbouring footprint)
```

Diameter is the circle's full diameter or the rectangle's diagonal, in metres. Approach and
retreat use the same fade; neither the current plot's size nor standing still changes it. For a
diagonal neighbour, distance to the relevant grid corner also bounds the fade so mismatched plots
don't expose remote corners. Once the old layer is out of range, the host releases it unless another
cell still needs the same world instance.

Movement resolves the first seam hit by the step. Open edges connect along their full length:
when a neighbour enters range, its edge is aligned to the player's relative position along the
approach edge. That placement is then fixed while the neighbour can be seen. Camera motion, distance
fades and entry all use the same translation in metres. Crossing does not snap the arrival pose or
move the departing plot, and an immediate reversal uses the same placement. Once the plot leaves
the geometry and sky ranges, a later approach can pick a new placement before reveal. On unequal
edges, a strafe after placement can put the entry beyond the shorter footprint; the atlas still
enters the correct cardinal cell without changing the view. Diagonal plots do not create separate
movement portals.

Vespera uses a rectangular envelope of its irregular shoreline rather than a circle around the
canal. The envelope includes the headlands without padding the north and south ends to match the
city's width. Its plot origin is on the east promenade; the ground bake covers static architecture
and uses the harbor plane as its minimum height. The straight grid seams still do not trace every
curve in the shoreline.

## Hard walls and gates

Set `hardClip: true` on `boundary` to clip the colour image and coverage to `shape`, even when the
world is the only visible layer. The adapter must make custom material shaders honor renderer
clipping planes; the sky is still backdrop, not material geometry. To seal movement edges separately,
set `openings` to a list of `{ side, span: [min, max] }` entries. Measure the span in metres from the
plot origin along the edge (x for north/south, z for east/west). Omit `openings` for free edges;
use `[]` to seal all edges. If either plot declares openings, crossings preserve transverse metres
and must be within both plots' edge spans and satisfy any authored openings on both sides. This
does not add wall or prop collision inside a plot.

Seijaku's 29.68 m by 58.68 m footprint ends at the outer wall trim. Only the south front gate
admits crossings. The decorative lawn and the part of the gate eave beyond the wall do not draw.

If the atlas has worlds without `openings`, it reserves odd rows and columns for those worlds.
This keeps a connected network of open seams and places an open world beside each gated plot.
A filter containing only walled worlds has no guaranteed route; visual clipping alone does not
make a world walled.

The host may fetch or construct a neighbouring world before the fade starts. The neighbour is an
impostor until occupied, and starts a 250 ms reveal from its first presentable raster. Crossing
promotes the new world to live without restarting its reveal and demotes the old one to an impostor.
Where several neighbours are in range, the raster budget favours the sky-transition partner
inside the band and a neighbour in the player's viewing direction elsewhere.

## Compositing semantics

Material geometry is portal-accurate by default:

1. Overlapping valid material is ordered by distance along the view in metres, regardless of which
   world the player occupies. Nearer geometry can cover more distant ships in the occupied world.
2. Neighbour geometry is clipped by that neighbour's own boundary shape unless the adapter explicitly
   declares unclipped exterior material with `coverageClip: false`.
3. The occupied cell wins equal-depth ties immediately after crossing. A material's
   opacity still follows the cell's fade, so a partially faded wall only partially occludes.
4. Sky, scene backgrounds, particles, fog volumes, and other non-material atmosphere should be excluded
   from material coverage. The sky blend spans 10 m on each side of a traversable seam, with equal
   sky weights at the crossing. It uses distance to the full open edge or the authored opening,
   not the geometry discovery fade. At corners the most recently crossed seam stays paired until
   you leave its band.
5. Outside-only material is an exterior fallback, not sky. Only the occupied cell can fill gaps
   behind valid portal geometry with that material. At the crossing, the old exterior ground
   disappears even if the old in-bound geometry and sky are still fading.

This means a boundary must not include fake geometry inside its declared shape. If a city or forest
visibly extends beyond its plot edge only because the boundary was measured incorrectly, fix the
boundary. If large opaque scenery intentionally continues beyond the walkable plot — open ocean,
storm water, canyon walls, or an orbital fleet — use `coverageClip: false` so it remains visible and
continues to occlude skies instead of becoming a clipped silhouette.

## Floor alignment

The host uses one camera elevation in metres for all visible cells. An adapter may return a finite
`groundDatum` in local scene units to define which authored floor aligns with atlas elevation zero.
The default is scene `y = 0` for ordinary adapters and the adopted opening eye height minus 1.7 m
for camera-driven worlds. Choose a fixed datum at the intended seam, not the spawn camera or a moving
player sample. `groundAt(x, z)` sets walking elevation only in the occupied cell; flying or walking
uphill moves the shared eye, not the neighbouring world. Non-flat edges still need compatible
authored floor profiles or ramps. A datum does not flatten geometry or add wall/prop collision.

Strada uses its south entrance walking surface as the datum, not its lake plane roughly 59 m
below. This aligns that entrance without moving its road, lake, or other edges during traversal.
Canopy Passage's north/south trail is near scene zero; the east/west forest banks sit several
metres higher at the edge centres and would need authored connectors for step-free side crossings.

## Coverage annotations

Worlds may return these optional adapter fields:

```js
return {
  frame,
  coverageExclude: [skyMesh, horizonCards],
  coverageScene: simplifiedOccluderScene,
  coverageProxies: [waterProxyScene],
  coverageClip: true,
  dispose,
};
```

### `coverageExclude`

Objects listed here are hidden only during the coverage-mask passes. Use it for skies, background
cards, clouds, water mirrors that do not meaningfully occlude portals, particles, and decorative
transparency. Do not use it to hide real terrain or buildings just because they are expensive; use a
simplified occluder proxy instead.

The host already omits BackSide sky shells, scene backgrounds, points/lines/sprites, ordinary
transparent decorative materials, and alpha-tested cutout cards. Alpha-tested foliage is omitted because
a plain depth override would treat each transparent leaf card as a solid triangle and erase large parts
of neighbouring worlds. If a dense canopy is a major occluder, represent it with a coarse proxy rather
than relying on individual leaf cards.

### `coverageClip`

`coverageClip` defaults to `true`, meaning material coverage outside the declared shape is outside-only
and is not composited as valid portal geometry. Set `coverageClip: false` when substantial opaque visual
material intentionally continues beyond the walkable plot and must still occlude sky, moons, and lower
worlds. Typical examples are an ocean surrounding a floating island, a storm lake extending beyond a
canoe plot, or spacecraft kilometres outside an empty space plot.

This setting does not change depth ordering. It only controls whether the boundary clips coverage,
and `hardClip` takes precedence. Do not use
it to paper over an incorrectly measured boundary, and do not use it merely as a performance switch,
even though the unclipped path needs one depth pass instead of two.

### `coverageProxies`

`coverageProxies` is an optional scene or array of scenes rendered **in addition to** the recorded
colour scenes. Use it when important geometry is produced by a custom vertex shader that a plain depth
override cannot reproduce — for example a small input plane procedurally expanded into a lake or ocean.
A flat or low-poly proxy at the mean surface is usually sufficient for portal compositing.

Unlike `coverageScene`, these proxies do not replace ordinary scene coverage. Keep them cheap and few.

### `coverageScene`

An optional scene in the same coordinate system as the colour scene, containing simplified occluders.
It replaces the full scene in coverage passes. Include only large, meaningful occluders: terrain,
major tree trunks/canopies, buildings, walls, ships, large rocks. Proxy meshes can be low-poly boxes,
convex hulls, merged silhouettes, or simplified versions of existing meshes.

Do not include skies/backdrops in `coverageScene`. The host treats its scene background as absence of
material coverage.

## Validation rules

`npm run check:worlds` validates that:

- `boundary` exists in each registered `world.js`;
- the shape is a finite rect or circle;
- rect width/depth and circle radius are positive;
- the plot centre lies inside the shape;
- the computed positive edge distances are finite and positive;
- `preload` entries are non-empty relative paths that stay inside the world folder and exist on disk.

The validator intentionally cannot judge artistic correctness. Authors must still walk all four edges in
the browser and verify the portal is where the world visually ends.

## Common mistakes

1. **Using normalized atlas coordinates in `shape`.** Shape coordinates are scene units, not `u/v`.
2. **Confusing plot yaw and shape rotation.** Both use radians and the same sign convention, but they
   are independent. Rotating only one of them produces diagonal or inverted boundary distances.
3. **Leaving heavy imports at module top level.** Boundary metadata must be cheap; heavy imports belong
   inside `create()`.
4. **Copying another world's dimensions.** Measure with a temporary `AxesHelper`, console raycast, or a
   debug box. Do not guess from scene scale.
5. **Declaring only the central architecture.** Boundary shape must encompass the material geometry
   that should remain visible up to the edge.
6. **Treating sky as material coverage.** Exclude sky/backdrop objects or transitions will look like
   solid walls rather than atmospheric crossfades.
7. **Assuming streaming equals rasterization.** A preloaded world can be resident without being drawn;
   visibility, representation, and residency are separate scheduler states.

## Authoring workflow

1. Export a provisional rect/circle and validate with `npm run check:worlds`.
2. Start the world alone: `npm run dev`, then open `/?worlds=<id>&debug=1`.
3. Place a temporary wireframe box/cylinder in the adapter while measuring, or raycast known corners.
4. Walk/teleport near each edge with `u`/`v` URL overrides and compare clipping to the visible end of
   the world.
5. Test rotations, not just positions: portal correctness must hold while looking sideways and backward.
6. Test a corner with two different neighbouring worlds. Only the current and strongest contributor are
   rasterized; correctness should not depend on all four cells being live.
7. Remove measurement helpers before submitting.
