# Port Solana — 10 000 CE

An open-world city game that runs in the browser, set in the year 10,000 under the watch of MERIDIAN, an
artificial superintelligence. Everything you see is generated in code at load time: no downloaded models,
textures, or AI-generated assets.

**▶ Play it:** https://rezait00.github.io/port-solana/

**🎬 Videos:** [City Tour (90 s)](https://github.com/RezAIT00/port-solana/releases/download/v1.0/Port-Solana-Tour.mp4) ·
[Trailer (60 s)](https://github.com/RezAIT00/port-solana/releases/download/v1.0/Port-Solana-Trailer.mp4)

Best in desktop Chrome or Edge with a recent dedicated GPU. The first load takes about 25 seconds while the
city is generated and the shaders compile.

## What's in it

- **11 districts.** The 3.2 km Core, the Spires skyscrapers and skybridges, the green Terraces, the old deco
  Heritage Quarter, Lumen Bay marinas, the Maglev Spine, the Groves, the Holo Arts District, the Orbital Port,
  the Wild ruins and the Pelagic Expanse.
- **Traffic and people.** Tiered sky lanes of flying cars, air buses and a maglev. Citizens and androids,
  delivery robots, and a 20,000-drone murmuration.
- **MERIDIAN everywhere.** Compliance levels, a city-wide barrier dome, holographic projections, AR tags and
  a neural link.
- **A full orbital launch.** Ignition, rolling steam, tower clearance and an ascent visible across the bay.
- **Living environment.** Full day/night cycle, rain, storms with lightning and thunder, a bioluminescent
  beach, fountains, an ocean, and the orbital ring in the night sky.

## Controls

| On foot | Flying | General |
|---|---|---|
| WASD move | W / S throttle | Mouse look |
| Shift sprint | A / D bank | C camera distance |
| Space jump / vault | Space / Ctrl climb / descend | U AR tags (hold to scan) |
| F / Enter enter vehicle | H hover hold | M city map |
| Mouse 1 / 2 attack / aim | L lights | I neural link |
| R reload, Q / E, 1–5 equipment | Tab radio | T / Shift+T time ±1 h, Y weather |
| G start job | F / Enter leave vehicle | F2 photo mode, P / Esc pause (lists all controls) |

## Performance

Measured on an RTX 5090 at 1920×1080, High quality, dynamic resolution off:

| Test | Average fps | 1% low |
|---|---:|---:|
| Seabreeze drive (1,374 m at 82 km/h) | 151 | 75 |
| Night rain street | 129 | 73 |
| Downtown aerial | 221 | 99 |

## Run from source

The game is plain ES modules plus a vendored three.js r187, so any static file server works:

```sh
npx serve .          # or: python -m http.server
# open http://localhost:3000/ (or :8000)
```

To build the single-file release (`dist/PortSolana.html`):

```sh
npm install
npm run build
```

Useful URL parameters: `?perf=1` (frame stats), `?quality=ultra|high|medium|low`, `?shot=<name>` (jump to a
bookmarked camera, e.g. `sky_lanes_dusk`, `holo_market_night`, `orbital_port_launch`).

## Layout

| Path | Contents |
|---|---|
| `src/core`, `src/render` | Engine: loop, input, streaming, LOD, HDR post chain, profiler |
| `src/env` | Sky, clouds, weather, day/night, orbital ring |
| `src/materials` | Procedural PBR materials |
| `src/world` | City layout, roads and buildings |
| `src/nature` | Ocean, palms, foliage, fountains, ruins |
| `src/vehicles` | Flying cars, air buses, maglev |
| `src/characters` | Citizens, androids, wardrobe |
| `src/gameplay` | Missions, AI, launch, VFX |
| `src/ui`, `src/audio` | HUD, map, menus, procedural audio and radio |
| `docs/` | Architecture contract, art bible, 10,000 CE direction, area briefs |
| `tools/` | Build, screenshot and benchmark harness (Playwright) |
| `dist/PortSolana.html` | The release build |

## How it was made

Port Solana was built by ten GPT-6.3 Astra coding agents, each owning one area of the game. Claude Opus 5.5
orchestrated them: it wrote the briefs, reviewed every round against screenshots and benchmarks, and sent
work back until it met the photoreal and 60 fps bar. All art, geometry, materials and audio are procedural.

three.js is © its authors and MIT licensed (`vendor/three/LICENSE`). The local r187 patch is documented in
`tools/three-r187.patch`.
