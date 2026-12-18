# Kōenji Station in Far Side Of Heaven

Source revision: norio/tokyo-platform@66be30773d9e396975f0b93f82faf935b3d9e141 (MIT).
Original TypeScript sources, README, license, asset credits and poster images are in
`upstream/`. The walking build uses the authored station, its surrounding city,
platform fittings, passing train and ruined station geometry.

The adapter selects the 2026 station by default and the 2126 station with
`?worlds=tokyo-platform&year=2126`. It uses the shared WebGL renderer, perspective
camera, movement and collision. The original WebGPU rendering, VRM avatar,
webcam and standalone time-travel presentation belong to the source demo.
The future era uses the source's pond margins and track level for its WebGL
water surfaces, along with the original shoals, vegetation and drifting leaves.

The source walker clamps the main platform to x ±3.433 and z ±53.34 metres.
The plot origin uses the original x/z spawn (2.36, 10.26). An opening in each
end fence allows the atlas crossing; the west and east platforms and tracks
remain visible exterior scenery. The source obstacle rectangles keep the
walking camera outside the station furniture.

## Rebuilding

From the Far Side of Heaven repository root:

```sh
node worlds/tokyo-platform/build-scene.mjs
```

The generated factory keeps its scene-building caches local to a single
residency. It uses native Three.js standard materials with shader adaptations
for the source's packed BRDF and emissive attributes.

The original native-BC textures and HDR sources are WebGPU-oriented and/or
large. The adapter's `assets/` directory contains JPEG derivatives from the
source's texture-source files at the pinned commit. They are decoded through
the shared asset loader. Albedo and normal map names are:

| Adapter name | Source |
| --- | --- |
| asphalt_02 | surfaces/asphalt_02_diff_1k.jpg |
| asphalt_02-normal | surfaces/asphalt_02_nor_gl_1k.jpg |
| concrete_floor | surfaces/concrete_floor_diff_2k.jpg |
| concrete_floor-normal | surfaces/concrete_floor_nor_gl_2k.jpg |
| concrete_floor_worn_001 | surfaces/concrete_floor_worn_001_diff_2k.jpg |
| concrete_floor_worn_001-normal | surfaces/concrete_floor_worn_001_nor_gl_2k.jpg |
| corrugated_iron | surfaces/corrugated_iron_diff_1k.jpg |
| corrugated_iron-normal | surfaces/corrugated_iron_nor_gl_1k.jpg |
| concrete_moss | surfaces/concrete_moss_diff_2k.jpg |
| forest_floor | surfaces/forest_floor_diff_2k.jpg |
| rusty_metal_04 | surfaces/rusty_metal_04_diff_2k.jpg |
| ballast | rails/Diffuse.jpg |
| ballast-normal | rails/nor_gl.jpg |
| sunrise | qwantani_sunrise_puresky.hdr |
| summer | kloofendal_48d_partly_cloudy_puresky_4k.hdr |

Paths are relative to the source repository's `texture-sources/`. Surface maps
are resized to 1024×1024 using FFmpeg
`-vf scale=1024:1024:flags=lanczos -frames:v 1 -q:v 3`.
The skies are resized to 2048×1024 with
`-vf scale=2048:1024:flags=lanczos,format=gbrpf32le,tonemap=tonemap=reinhard:desat=0:peak=8,format=rgb24 -frames:v 1 -q:v 3`.
The original artist credits are retained in `upstream/CREDITS.md`.
