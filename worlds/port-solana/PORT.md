# Port Solana in Far Side Of Heaven

Source revision: RezAIT00/port-solana@ad00d51984f33fd63c129d9db6e4d72138b5e38e.
The project provides no overall license. The original README and three.js MIT
license are preserved in `upstream/`; author permission for distribution is
pending as recorded in `world.json`.

The shared walking camera visits the authored city districts, streets, coast,
architecture, vegetation, water, sky, weather, maglev, road traffic, citizens,
robots and air lanes. The original game's input, combat, mission, vehicle
controls and camera system remain in the source; the atlas owns movement,
collision, residency and compositing.

The source survey bounds are ±1600 m. The atlas's tuned walking rectangle,
portal settings and neighbor-specific floor offsets are declared in
`world.js`. The plot origin is (1089.5, 0), with the 1.95 m sidewalk datum.
Some tuned approach points are offshore, so water level provides a walking floor. Kōenji Station's neighbor-specific offset aligns its platform with sea level at the city seam for reversible walking.
The source physics registers terrain, roads, elevated decks, buildings and
street props. The adapter samples that physics for the walking floor and body
collision; it clamps the lowest walking floor to sea level.

## Rendering and construction

The adapter uses the host's renderer, world camera and animation tick. The
source modules generate all geometry, textures, sky and materials procedurally.
The direct color pass supplies the actual device-depth attachment for the
compositor. Architectural detail is generated progressively near the camera
and its distant detail is released as the player leaves a district. Reduced
quality uses smaller material and atmospheric textures, instanced pedestrian
animation and bounded traffic density. The original higher-detail architecture
and characters are available as quality permits.

The source's visual time and weather can be selected at load:
`?worlds=port-solana&portTime=22.1&portWeather=rain`.

From the Far Side of Heaven repository root:

```sh
node worlds/port-solana/build-scene.mjs
```

This produces the adapter-owned scene factory from the original modules.
The factory is instantiated for each residency, so upstream module caches do
not persist between world instances.
