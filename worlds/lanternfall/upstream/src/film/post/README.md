# LANTERNFALL optics

`createPost({ renderer, width, height, quality })` returns `{ render, dispose }`. Dimensions refer to the internal scene buffer. Create a fresh instance when those dimensions change. Three r180 renders the intermediate half-float targets in linear sRGB. The print pass applies ACES Filmic once, at the requested exposure, and encodes the renderer's display colour space.

`render(t, draw, settings)` clears a scene target and invokes `draw(sampleTime, index)` for each shutter bin. Draw the far pass, clear depth and draw the near pass. Keep the current render target bound. The callback owns scene-time wrapping. Frame 2879 should use the same time argument as frame 0 for a matching loop. The final image goes to the canvas. The caller's renderer target, auto-clear, clear colour, tone mapping and exposure are restored.

| Setting | Default | Meaning |
| --- | --- | --- |
| `near`, `far` | 0.05, 1e6 | Near-scene camera clip distances in metres. Pass the actual values to decode log depth. |
| `focus`, `fov` | 30, 45 | Axial focus distance in metres and vertical field of view in degrees |
| `fStop`, `sensorHeight` | 2.8, 0.036 | Thin lens aperture and sensor height in metres |
| `samples`, `shutter` | 7, 9, 13 or 15 final, 1 preview, 1/120 normal | Number of centred samples and total shutter duration in seconds |
| `exposure` | 1 | Multiplier with the same response as Three ACES Filmic |
| `bloom`, `threshold` | 0.075, 1.65 | Normalized optical spill gain and peak channel cutoff in scene-linear light |
| `vignette`, `fringe`, `grain` | 0.15, 0.00058, 1 | Corner light loss, lateral colour separation and grain amplitude |
| `flare` | off | Projected star or reactor only, `{ x, y, strength }` in NDC. The shader checks occlusion at five points. |
| `fold` | off | `{ p, centre }` with progress 0 to 1 and a lower-left UV centre. Set the separate background fold progress to zero. |

### Calibration

At a 45° vertical field of view, f/2.8, 36 mm gate height and 2025 internal rows, an infinity point focused at 2 m produces a 9.69 px blur radius. The radius falls below 1 px at 20 m. Subpixel disks remain sharp, while very near foreground disks are capped at roughly 22 px. The depth input comes from the frontmost depth-writing surface. Transparent effects rely on that surface's depth. The far pass receives infinity focus.

The bloom gate uses positive HDR radiance above the threshold before temporal integration. Set diffuse whites below 1.65 and use values around 3 to 15 for emitters. This is a radiometric discriminator, so an unusually strong specular glint can also scatter. Each tap needs one far and one near scene render. During the central 0.142 seconds of a fold two exposures share a tap, weighted by the lens progress. The threshold is independent of exposure. The glow pyramid has five octaves in preview and six in final.

### Checks

Run `node src/film/post/check.mjs` from the film root. This makes `calibration.png` and `fold.png`, verifies exact repeatability after a seek, sample times, occluded and visible flare response, focus response, an unbloomed grey card, WebGL error state and renderer restoration.

Run `node src/film/post/study.mjs` to review `wide.png`, `medium.png`, `close.png` and `warp.png`. These isolate the current sky and Warden fighter under the ring camera with a simple light rig. The canopy test is 2 m from the cockpit anchor. Both checks acquire the shared GPU lock and use 1620 × 2025 internally, then downsample to 1080 × 1350.
