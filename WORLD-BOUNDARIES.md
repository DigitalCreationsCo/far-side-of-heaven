# World boundaries in `world.js`

Every world must declare its walkable plot in `worlds/<world>/world.js`. This file is the authoritative
specification. `world.json` scale fields still establish units, but portal clipping, edge distances,
movement, fading, preloading, and boundary correctness all use the exported `boundary` object.

The export must be cheap: `world.js` is imported once at startup to read metadata, before any world is
constructed. Do not import the upstream scene at module top level merely to compute constants.

## Minimal example

```js
export const boundary = {
  floor: 0,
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

All boundary coordinates are in the world's own scene units, except the shared `floor` level. Convert metres with `unitsPerMeter`; one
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

`shape` is the traversal portal envelope, and the default material coverage envelope. It determines
where a cell ends and a crossing occurs; it is not necessarily the full extent of its visible geometry.

Optional `materialShape` uses the same rectangle/circle schema to describe a different finite visual
envelope. For a world with genuinely unbounded **solid** authored scenery (e.g. orbital fleets and
celestial bodies), set `materialShape: 'unbounded'`. That removes artificial material classification
planes, not the traversal edge. Only actual covered pixels contribute material depth. A sky shell
never becomes an occluder. `hardClip` always uses the traversal shape and cannot be combined with
a separate material envelope.

Set `impostorClip: true` when a world needs an extended live material envelope but should show
only its traversal footprint from neighbouring cells. The compositor classifies exterior surfaces
from the actual sampled depth for that neighbour. It retains the full occupied material envelope,
including its original colour raster. This option also suppresses neighbouring exterior fallback.
It defaults to false and leaves every other closure rule in place. Strada uses it for its surrounding
valley and distant mountains. For a space world, the foreground can retain its full hull silhouettes
while the celestial backdrops supply their own exterior class.

Optional `edgeFadeFraction` overrides the global impostor trigger distance (default 0.2, meaning 20%
of the plot edge distance from the center). Set to a smaller value (e.g. 0.1) to trigger impostors
closer to the edge, or a larger value (e.g. 0.4) to trigger them further away. The actual trigger distance
is `max(30m, edgeFadeFraction × edgeDistance)`.

### Portal overrides

Optional `portal` object in the boundary allows per-world overrides of global portal transition values:

```js
portal: {
  impostorFadeSeconds: 0.25,      // geometry/impostor fade duration (default 0.25)
  skyShiftSeconds: 1.9,           // sky ownership transition duration (default 1.9)
  minNeighborRangeMeters: 30,     // minimum distance to trigger neighbour discovery (default 30)
  edgeFadeFraction: 0.2,          // fraction of edge distance for impostor trigger (default 0.2)
  revealSeconds: 0.18,            // mist fade-in duration for newly loaded worlds (default 0.18)
}
```

These override the corresponding values in `CONFIG.portal` and `src/tuning.js` for this specific world only. All fields are optional; omitted fields fall back to the global config.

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
range = max(30 m, 0.2 × occupied plot centre-to-edge distance)
inside = distance to the relevant traversal seam <= range
weight = smoothstep(0, 250 ms, elapsed since entering range)
```

At 80% progress from the occupied plot's centre to an edge, or within 30 metres of it (whichever
is reached first), the neighbour begins its time-based reveal. The first presentable raster
gates the reveal when construction is not finished. Retreating beyond the same threshold starts
a 250 ms fade-out; stopping does not interrupt either fade, and changing direction reverses it
from its current opacity. After crossing, the same rule applies using the entered plot's edges.
Diagonal discovery measures distance to the connecting corner against the smaller adjacent band.
Rounded or unequal footprints may leave gaps in the grid seam; coverage, not the discovery gate,
determines which geometry is visible there. The host releases an old layer only after its geometry
fade and any active sky transition finish, unless another cell still needs the instance.

Movement resolves the first seam hit by the step. Open edges connect along their full length:
when a neighbour enters range, its edge is aligned to the player's relative position along the
approach edge. That placement is then fixed while the neighbour can be seen. Camera motion, edge-triggered
fades and entry all use the same translation in metres. Crossing does not snap the arrival pose or
move the departing plot, and an immediate reversal uses the same placement. Once the plot leaves
the geometry and sky ranges, a later approach can pick a new placement before reveal. On unequal
edges, a strafe after placement can put the entry beyond the shorter footprint; the atlas still
enters the correct cardinal cell without changing the view. Diagonal plots do not create separate
movement portals.

Vespera's normal traversal rectangle covers the shoreline and headlands. Its `entryShapes`
declare an inner rectangle for specific neighbours: `both` makes that neighbour's seam
reversible, while `in` places arrivals at the inner seam and leaves the return seam at the
outer boundary. The neighbouring view uses the same placement as the crossing. FreeBlock uses
the reversible inner seam; Canopy Passage uses the one-way inner seam. Unlisted neighbours,
including The Narrows, use the normal outer boundary. The promenade datum and per-neighbour
edge heights align the inner bank or outer harbor as appropriate.

## Hard walls and gates

Set `hardClip: true` on `boundary` to clip the colour image and coverage to `shape`, even when the
world is the only visible layer. The adapter must make custom material shaders honor renderer
clipping planes; the sky is still backdrop, not material geometry. To seal movement edges separately,
set `openings` to a list of `{ side, span: [min, max] }` entries. Measure the span in metres from the
plot origin along the edge (x for north/south, z for east/west). Omit `openings` for free edges;
omit `span` from an individual opening, for example `{ side: 'west' }`, to open that entire edge.
use `[]` to seal all edges. If either plot declares openings, crossings preserve transverse metres
and must be within both plots' edge spans and satisfy any authored openings on both sides. This
does not add wall or prop collision inside a plot.

Seijaku's 29.4 m by 58.4 m footprint ends at the inner wall face (collision boundary). Only the south front gate
admits crossings. The decorative lawn and the part of the gate eave beyond the wall do not draw.

If the atlas has worlds without `openings`, it reserves odd rows and columns for those worlds.
This keeps a connected network of open seams and places an open world beside each gated plot.
A filter containing only walled worlds has no guaranteed route; visual clipping alone does not
make a world walled.

The host may fetch or construct a neighbouring world before the fade starts. The neighbour is an
impostor until occupied, and starts a 250 ms reveal from its first presentable raster. Crossing
promotes the new world to live without restarting its reveal and demotes the old one to an impostor.
Where several neighbours are in range, the raster budget favours the sky-transition partner
during the timed sky shift and a neighbour in the player's viewing direction elsewhere.

## Compositing semantics

Material geometry is portal-accurate by default:

1. Overlapping valid material is ordered by distance along the view in metres, regardless of which
   world the player occupies. Nearer geometry can cover more distant ships in the occupied world.
2. Finite material envelopes classify fragments as inside or exterior. The traversal envelope
   is independent. Unbounded material envelopes encode actual solid surfaces without an artificial
   cylinder or rectangle. Ray-traced celestial surfaces use their real distance in the occupied world.
   A backdrop with the shared celestial coverage class is exterior when the cell is a neighbour.
   It contributes only if that world's adapter explicitly enables neighbouring exterior fallback.
3. The occupied cell wins equal-depth ties immediately after crossing. A material's
   opacity still follows the cell's fade, so a partially faded wall only partially occludes.
4. Sky, scene backgrounds, particles, fog volumes, and other non-material atmosphere should be excluded
   from material coverage. The 1.9-second eased sky transition starts at a traversed seam, not before,
   and completes independently of movement. Reversing the seam preserves the current sky mixture.
5. Outside-only material is an exterior fallback, not sky. The occupied world's exterior fills gaps
   behind valid portal geometry. Opted-in neighbouring exterior scenery can replace that fallback on
   any covered ray, ordered by real depth amongst exterior fallback surfaces, but it cannot obscure
   material within the visual envelope. There is no view-direction clipping plane.

If the traversal edge is correct but the material envelope is too small, expand `materialShape`
without changing the traversal edge. Use `'unbounded'` when the authored solids must participate
in true depth ordering at all distances. Keep `coverageClip: false` for exterior scenery that
should remain a fallback rather than compete with core geometry. With `impostorClip: true`,
the neighbouring cell exports only material inside its traversal shape.

## Floor alignment

For different entry elevations, specify `edgeHeights` on the boundary. Values are metres above
the world's default datum, not absolute scene coordinates. A side can also select a value by the
neighbor's world ID:

```js
edgeHeights: {
  west: { default: 0, neighbors: { 'the-narrows': 0 } },
  south: 59,
},
```

For example, with Strada's datum at lake level, this aligns its west lake edge at the neighbor's
reference height and its south road edge 59 m above the datum. The placement is pinned when a
neighbor appears and retained across a crossing and reversal. If neither side specifies an edge
height, existing floor alignment remains unchanged. An omitted height on one side defaults to its
datum. This translates the whole world vertically; it does not reshape terrain or guarantee that
sloping ground matches along the full edge. Different paths around a loop can imply different
placements, so a cell's pinned placement takes precedence while it remains visible.

The host uses one camera elevation in metres for all visible cells. Each adapter declares
`boundary.floor`, a shared altitude level. Level 0 is the common ground reference. Level 1 is
64 m higher (`FLOOR_HEIGHT_METERS` in `src/transitions.js`). Omitted floors default to 0.

| Floor | Worlds |
| --- | --- |
| 0 | Canopy Passage, FreeBlock, Seijaku, Strada, Sublevel Studio, The Narrows, Vespera |
| 1 | Frozen Battle, Lanternfall |

An adapter may return a finite `groundDatum` in local scene units to select the authored surface
that maps to its declared level. The default is scene `y = 0` for ordinary adapters and the adopted
opening eye height minus the host eye height for camera-driven worlds. Choose a fixed datum at the
intended seam. `groundAt(x, z)` supplies a local floor collision surface only in the occupied cell.
Floorless space omits this sampler. Its reference altitude sets the initial view without creating a
collision surface. A new spawn or restored local lift is based on the declared level. Crossing a
seam preserves the player's absolute altitude in atlas metres, subject to existing floor collisions.
`shadowGroundAt(x,z)` may override the shadow receiver height or return null where there is no
solid floor (for example water); `shadowGroundAt: false` disables the contact shadow entirely. Non-flat edges still need compatible
authored floor profiles or ramps. A datum does not flatten geometry or add wall/prop collision.

Strada uses its south entrance walking surface as the datum, not its lake plane roughly 59 m
below. This aligns that entrance without moving its road, lake, or other edges during traversal.
The Narrows uses its lake surface at scene zero. Seijaku and Sublevel Studio use their authored
ground-level surfaces. Both orbital battles retain their authored opening camera views when starting
on floor 1.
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
  coverageBackdrops: [{ scene: celestialCoverageScene, camera: farCamera, coverageClass, sync }],
  coverageClip: true,
  coverageFromDepth: true,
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
than relying on individual leaf cards. Non-depth-writing overlays and custom attribute-driven
GPU instances without standard instance matrices are also excluded from the generic depth override;
use coverage proxies for any large occluders among them.

### `coverageClip`

`coverageClip` defaults to `true`: the occupied plot may use exterior scenery as a fallback,
but neighbouring plots contribute only their in-bound material. Set `coverageClip: false` for
surrounding scenery that should stay behind all core material, such as distant landscape. This
enables depth-ordered exterior fallback, without directional cuts. For real solids beyond the
traversal edge, use the independent `materialShape` instead.
`hardClip` still takes precedence and physically clips colour and coverage to the plot.

### `coverageFromDepth`

Opt-in for an adapter with an unbounded material envelope whose final color raster is drawn
by the host perspective camera directly into the output, with ordinary device depth and a
depthless sky. Instead of approximating material with a second mesh override, the host samples
the actual color depth attachment and encodes its eye-space depth into the portal mask.
Consequently shader-displaced hills, instanced trees, alpha-tested foliage, and their actual holes
are represented at the same pixel resolution as the color image. Strada uses this path: its
90 m walking corridor does not define the material extent of its surrounding terrain.

Do not opt in when the color output is a post-process pass, uses multiple camera-depth ranges,
or contains depth-writing decorative sky geometry. Those adapters should use the standard
coverage annotations instead. Finite material envelopes retain their normal classification pass.

### `coverageProxies`

`coverageProxies` is an optional scene or array of scenes rendered **in addition to** the recorded
colour scenes. Use it when important geometry is produced by a custom vertex shader that a plain depth
override cannot reproduce — for example a small input plane procedurally expanded into a lake or ocean.
A flat or low-poly proxy at the mean surface is usually sufficient for portal compositing.

Unlike `coverageScene`, these proxies do not replace ordinary scene coverage. Keep them cheap and few.

### `coverageBackdrops`

An array of custom coverage scenes rendered before ordinary foreground coverage. Each layer can
supply its own camera and a `sync()` callback to match the just-drawn color raster. These layers
are for depth-bearing celestial or other shader-generated distant material, not decorative sky.
Use the shared celestial coverage helpers for analytic spheres, rings and shader-displaced bodies.
Pass the helper's `coverageClass` uniform on the backdrop layer and share it with its displaced
satellite proxies. The host sets the class to solid while occupied and exterior while neighbouring.
Leave exterior fallback disabled for worlds whose planetary scenery should stay local. The exterior
class prevents those pixels from appearing through either the neighbour material mask or its sky mask.
The coverage shader writes logarithmically packed eye-space depth. The host clears the device
depth before ordinary foreground capture to reproduce authored layered cameras. For camera-relative
far scenes, call `followCameras({ relativeCameras: [farCamera] })` and position the objects relative to
the host eye; the host adopts orientation and FOV without applying the eye translation twice.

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
- optional `floor` is finite and optional `impostorClip` is boolean;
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
