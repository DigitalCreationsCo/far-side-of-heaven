# Adding a world to Colonies

Point your coding agent at this file and your three.js project. One world is one folder and one pull request.

## 1. Make the folder

```
worlds/<your-world>/        lower-case letters, digits and dashes
  world.json                who made it and how it fits the map
  world.js                  export async function create(ctx)
  upstream/                 your original code and assets, as unmodified as possible
```

Add `"<your-world>"` to `worlds/registry.json`.

## 2. world.json

```json
{
  "name": "Coral Atoll",
  "authors": [{ "name": "Your Name", "url": "https://github.com/you" }],
  "source": { "repo": "https://github.com/you/atoll", "commit": "<sha>", "license": "MIT" },
  "biome": ["island", "water"],
  "unitsPerMeter": 1,
  "halfSize": 60
}
```

- `authors` is shown on screen whenever your world is visible and in the Credits panel. It is required.
- `biome` tags decide your neighbours: worlds that share tags are placed next to each other more often. Reuse
  tags already in other worlds (`forest`, `water`, `city`, `island`, `space`, `house`, `interior`, `storm`, ...).
- **Scale is normalised.** Everyone walks at 3 m/s with eyes 1.7 m above the ground. Set `unitsPerMeter` to
  how many of your scene units make one metre (a 1.8 m person who is 0.42 units tall: `0.24`).
- `halfSize` is the distance in metres from your plot's centre to its edge. Your neighbours start there.
- Optional: `origin: [x, z]` (plot centre in your units) and `yaw` (radians) if your scene is not centred.

## 3. world.js: pick the adapter that fits

Your code keeps `import * as THREE from 'three'` (the host serves three.js r187 to everyone) and keeps
calling `new THREE.WebGLRenderer()`: it receives a view of the single shared renderer. Drawing to "the
screen" draws into your world's own image, and renderer settings you change (tone mapping, shadows,
clear colour) only apply to your world. `setSize`, `setPixelRatio` and the animation loop belong to the host.

**A scene you assemble yourself** (best result). Build it in `create`, return `frame`:

```js
import * as THREE from 'three';
export async function create({ renderer, camera, breathe, disposeScene }) {
  const scene = new THREE.Scene();
  // ... build, and `await breathe()` between big batches so other worlds keep animating
  return {
    groundAt: (x, z) => 0,                     // optional: height to stand on, in your units
    frame: ({ time, dt }) => renderer.render(scene, camera),
    resize: (width, height) => {},             // optional: resize your own render targets
    dispose: () => disposeScene(scene),
  };
}
```

`camera` is posed by the host every frame. Post-processing is fine: render to your targets, then to `null`.
No walkable-ground data? `ctx.bakeGround(object, { bounds, top, bottom })` returns a `groundAt` that stands
on the topmost surface (see `worlds/vespera`).

**A film or a scene that moves its own camera** (see `worlds/the-narrows`, `worlds/lanternfall`). Call
`ctx.followCameras()` before your first render. The host then puts every camera you render with at the
player's pose, and centres your plot on wherever your camera was before the world became ready.

**A single-file page** (see `worlds/seijaku`): `export const create = ({ loadPage }) => loadPage('upstream/index.html')`.
The page runs unmodified in a hidden frame with its three.js imports pointed at the host's copy.

## 4. Check it

```sh
npm ci && npm run check:worlds && npm test
npm run dev        # http://127.0.0.1:5173/?worlds=<your-world>  (only your world)
                   # http://127.0.0.1:5173/?start=<your-world>   (your world in the full map)
```

Walk to an edge and check the transition into the neighbour. Keep the folder under 30 MB.

## Rules

- Only add worlds you have the right to share, and keep the original license and credits in `upstream/`.
- A world pull request touches only `worlds/<your-world>/` and `worlds/registry.json`.
- Worlds run in the same page as everyone else's: no network calls beyond loading your own assets, no
  storage, cookies or tracking.
