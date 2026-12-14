# STRADA · Passo Sera

**[Play Strada in your browser](https://strada-passo-sera.lexn8.chatgpt.site/)** · [Quick start](#development) · [Film notes](FILMS.md) · [MIT license](LICENSE)

[![Verona Corsa 6S driving through the forest in Strada](media/Strada.png)](https://strada-passo-sera.lexn8.chatgpt.site/)

One continuous mountain road, 24 km (14.9 mi) from Lago di Sera to the lighthouse at Punta Stella. You can explore at your own pace, run a timed point-to-point drive with a ghost, or race five other cars. Everything runs locally in the browser. The opponents use the game’s driving simulation. Races are single-player.

## First drive

Open the link above or double-click `play/Strada.html` in the offline edition. A current desktop browser with WebGL 2, graphics acceleration and gzip decompression is recommended. The first launch loads the landscape and compiles shaders. The gallery of nine in-game photographs closes as soon as the first frame is ready.

Press **W** to set off. Browser audio starts with an input. Press **Esc** for **Change car**, **Route**, **Photo mode**, **Controls**, **Settings**, **Road race** and **Time trial**. Race and trial rules limit some actions after launch.

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake and reverse |
| A D / ← → | Steer |
| Space | Handbrake |
| Z / X | Shift down / up with Paddles selected |
| C | Cycle chase, wide, hood, bumper and driver views |
| Q / E / B | Look left, right or behind |
| R | Recover and repair |
| V | Engage or disengage cruise in free drive |
| M / N | Toggle sound / change music |
| H / F | Toggle instruments / fullscreen |
| P | Open or close Photo mode |
| Esc | Pause or go back |

A standard gamepad uses the left stick for steering, triggers for braking and acceleration, the right stick for looking around, the bottom face button for the handbrake and the top face button for the camera. The two bumpers shift gears with Paddles enabled. Touch controls appear on touch devices. Landscape orientation gives more room to steer.

**Photo mode** freezes the simulation. Use C for the chase, three-quarter, nose, driver, passenger, steering-wheel and centre-console cameras. Drag to reframe. Use the wheel or plus and minus to zoom. F changes aperture and G sets the focus target. Press Enter or choose **Save photo** to export a PNG.

### Garage

| Verona | Engine | Character |
| --- | --- | --- |
| Corsa 6S | Twin-turbo flat six | Broad torque and a traditional analogue cluster |
| Falco R | Naturally aspirated V10 | Fast shifts, high revs and a digital race instrument |
| Strale 82 | Turbocharged V6 | Light, rear-led handling and mechanical instruments |

Paint, wheels and trim are saved per car. New profiles start in mph. Change **Settings → Speed units** for km/h. The game stores preferences, previous times and a free-drive bookmark in the current browser profile. The public site and the local file can have different saves.

### Route

| Distance | Region | Look for |
| --- | --- | --- |
| 0 km | Lago di Sera | Lake road, long viaducts and the island fortress |
| 4 km | Bosco Verde | Waterfall, woodland creek and rock shelters |
| 8 km | San Luca | Harbour, footbridge and villages |
| 12 km | Val di Rocca | Upper valley, tunnels and the high bridge |
| 16 km | Passo delle Aquile | Cable cars and the observatory |
| 20 km | Costa d’Oro | Clifftop villages and the sunset run to Punta Stella |

The route menu lets you revisit locations. A clean time trial starts at the beginning. Hits and recovery cost time. In free drive R restores the car after a collision. Deformation, shattered lights and glass, tyre pressure, sparks, fire and barriers respond to contact. This is a real-time driving game with an approximate damage model.

### Performance

Start with **Settings → Graphics → Ultra** and **Resolution → Adaptive** on the development laptop. Auto is the default for new players. Adaptive changes the internal shading resolution, shadow resolution and reflection workload during driving. The chosen road and forest distances stay in place. The display is reconstructed across frames. Parked views and photos return to the preset’s full budget. **Fixed** holds that preset’s pixel budget while moving and can be much slower.

The frame rate display measures presented game frames during motion. It can show a dash when stopped. Leave the frame limit at 60 or above to test 60 Hz. Other GPU applications, the weather, the camera and power settings affect the result. The film is captured in fixed time and is not a performance benchmark.

## Development

The source archive includes the runtime files, original editable Blender projects, procedural geometry and sound scripts, tests and film tools. It omits generated builds, dependencies, temporary captures and external music files. The game already includes its own two playable tracks.

Use Node.js 22.22 or a compatible recent Node.js release. Run these commands from the extracted project root. On Windows PowerShell, `npm.cmd` also works.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Run `npm run build` to create the static website in `dist/`. Run `npm run portable` to build the standalone HTML file in `play/`. That file embeds all geometry, surfaces, music, gallery images and executable code. It can be copied to another computer as a single file.

```sh
npm test
npm run verify:route
npm run verify:portable
node tools/check-canopy.mjs
node tools/check-signs.mjs long
node tools/check-audio.mjs --quick
```

`npm run verify:shaders` requires the Khronos `glslangValidator` executable on PATH or in `GLSLANG_VALIDATOR`. The optional browser checks use the installed Google Chrome and Playwright. `node tools/drive-check.mjs` tests the offline version silently. Set `WEBSITE` to a game URL to check a hosted build instead.

The shipped Sites deployment uses the same content with an additional lossless geometry packing step. `tools/site-static.mjs` expects a separately initialized Sites checkout. `tools/check-site.mjs` verifies unpacked model and asset hashes against `dist/`. A standard static web server can use the regular `dist/` output directly.

### Editing the world

- `art/Verona.blend` contains the three player cars. `art/Lampglass.blend` holds the lamp optics. `art/Cockpits.blend` contains the three interiors. The corresponding Python scripts construct meshes in metres. Blender 5.2 was used to generate them.
- `src/route.js` defines the road and terrain. A landscape worker streams 80 m packets. `src/renderer.js` coordinates light, road reflections, cabin mirrors and camera views. `src/fidelity.js` defines the six presets.
- `src/drive.js` advances the simulation. `src/damage-core.js` computes panel deformation. `src/contact-trails.js` follows tyre contact positions. `src/engine.js` connects the real-time synthesizers to the AudioWorklet.
- `src/instrument-type.js` holds the original vector legends. `src/cockpit-dials.js` draws the working instruments. `public/plates/` contains the owner’s nine Photo mode pictures.
- Regenerate affected terrain tables with `node tools/crinale.mjs`, `node tools/riva.mjs` and `node tools/relief.mjs` after changing the route. Recheck pre-positioned props and bridges.
- Scripts in `art/` include tool requirements. Some surface and music generators use a separate Python environment with NumPy, Pillow, SciPy, Numba, ModernGL or FFmpeg. They are unnecessary for playing or building from the included assets.

To regenerate the cabins, run the following in a working copy. These commands recreate the editable scene and runtime export from the scripts, replacing manual edits to those outputs.

```sh
node tools/cockpit-layout.mjs
blender -b --factory-startup --threads 1 --python-exit-code 1 --python art/cockpit.py --
```

## Films

The 40-second trailer uses all three cars, race cameras, a staged guardrail impact driven by the collision solver, the mountain pass and the final coastal road. The revised 30-second Falco cut has its own soundtrack. See [Film workflow](FILMS.md) for reproduction and credits. Include the relevant music credit and links when posting either film.

## License

The game code, original assets, procedural generators and Blender scenes are released under the [MIT license](LICENSE). The two separately licensed film tracks are not bundled. See [FILMS.md](FILMS.md) for the corresponding credits and links.

Three.js and other libraries retain their own licences. The Three.js licence is included in the offline HTML, the hosted page and `THREE-LICENSE.txt` in the source kit.
