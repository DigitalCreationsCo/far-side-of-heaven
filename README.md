# Colonies

One walkable 3D world stitched from three.js worlds made by different people. Walk in any direction and
the next world loads ahead of you, then blends in across the border. Each world keeps its own code,
lighting and post-processing. Every world's builders are credited on screen while it is visible.

```sh
npm run dev            # python3 static server with caching off, http://127.0.0.1:5173
```

Click to look, WASD to walk, Shift to run, E / Q to rise and sink, C for credits.

URL options: `?start=<world>` begins in that world, `?worlds=a,b` limits the map to those worlds,
`?matching=random` ignores biomes, `?seed=<n>` reshuffles the map, `?scale=0.5` renders at half resolution.

## Worlds

| World | Built by | Source | License |
|---|---|---|---|
| Canopy Passage | [shubhu121](https://github.com/shubhu121) | [canopy-passage](https://github.com/shubhu121/canopy-passage) | MIT |
| Vespera, the Floating City | [Zach Miller (millZach)](https://github.com/millZach) | [agent-demos/vespera-floating-city](https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city) | MIT |
| The Narrows | [ramijayd](https://github.com/ramijayd) | [the-narrows](https://github.com/ramijayd/the-narrows) | none granted, permission pending |
| Lanternfall | [RezAIT00](https://github.com/RezAIT00) | [agent-demos/lanternfall](https://github.com/RezAIT00/agent-demos/tree/main/prompts/lanternfall) | none granted, permission pending |
| Seijaku | [Meng To](https://github.com/MengTo) | [seijaku](https://github.com/MengTo/seijaku) | none granted, permission pending |
| Sublevel Studio | [Meng To](https://github.com/MengTo) | [sublevel-studio](https://github.com/MengTo/sublevel-studio) | none granted, permission pending |

Each world's original code and assets are in `worlds/<world>/upstream/`, pinned to the commit in its
`world.json`. **Four of the six source repositories publish no license.** Get each author's permission
before this repository is made public.

## Add a world

Read [PORTING.md](PORTING.md). A world is a folder plus one line in `worlds/registry.json`, submitted as a
pull request. CI validates the manifest and credits, runs the tests and enforces the size limit.

## How it works

- **One renderer, one loop, one three.js.** The page creates a single `WebGLRenderer`. The import map points
  `three` at `src/three-shared.js`, which re-exports the vendored three.js r187 except `WebGLRenderer`:
  constructing one returns that world's view of the shared renderer (`src/shared-renderer.js`). A view
  redirects "the screen" to the world's offscreen target and keeps tone mapping, shadow settings and
  clear colour per world. Upstream worlds written for r160 to r187 run on r187; one compatibility fix is
  applied by `scripts/vendor-three.mjs`.
- **The map** (`src/atlas.js`) is an infinite grid. Each cell holds one world, chosen from a hash of the cell,
  so every player sees the same map without a server. Cells are coloured like a chessboard: odd cells pick
  a world that differs from all four neighbours, weighted toward shared biome tags. No world borders itself.
- **Scale.** Positions are stored per cell in normalised coordinates and converted to metres, then to each
  world's units with `unitsPerMeter`. Worlds of any size meet edge to edge.
- **Loading** (`src/worlds.js`). The worlds of the cells within 70 m of the player load one at a time,
  appearing out of mist; worlds more than 140 m away are disposed.
- **Transitions** (`src/compositor.js`). Within 24 m of a border both worlds are drawn from the same pose and
  blended per pixel: the next world shows first where you look across the border, with a soft noisy edge.
- **Worlds that drive their own camera** (films, single pages) are steered by the host: their camera is set to
  the player's pose at each top-level render. Single pages run in a hidden same-origin iframe
  (`src/page-world.js`) whose requestAnimationFrame the host drives.

## Development

```sh
npm ci
npm test               # vitest; npm run coverage for the coverage report
npm run check:worlds   # validates worlds/registry.json and every world.json
npm run vendor:three   # re-vendors three.js and the add-ons listed in vendor/three/manifest.json
```

## Known limitations

- Worlds are not lit consistently with each other; the borders blend images, not geometry.
- A world without ground data is walked at its plot's base height unless it provides `groundAt`.
- Lanternfall needed a logarithmic depth buffer, which the shared renderer cannot switch per world, so
  very distant geometry may z-fight. Its battle is held around 29 s of the film.
- Heavy worlds take several seconds to build; they fade in from mist when ready.
