# Lanternfall sky

`await createSky({ renderer, seed, quality })` returns the far background, star properties, fold setter and a disposal function.

- Add `far` to the far scene. It draws first at infinity and leaves depth intact. A perspective camera can translate, roll or change FOV with no sky update.
- `sunDir` points toward the star in world space, `normalize(0.68,0.46,-0.57)`. `sunColor` is its 5500 K linear THREE.Color. The source subtends a radius of 0.0092 radians. Film can use its projected centre for occlusion-tested lens ghosts.
- `setBrightness(gain)` sets an absolute linear multiplier on the gas and distant stars only. Use `1` for normal shots and `0.6` to separate silhouettes during battle. Set it on each subframe if using a variable gain. The primary and its illumination stay fixed.
- `setFold(p, centre)` takes **linear progress** over a fold, 0 at rest, .5 at peak, 1 at rest again. Centre is bottom-left UV as a Vector2 or pair and defaults to [.5,.5]. No frame history.
- To bend the complete composited scene, use `sky.foldGLSL` or import `{ foldGLSL }` from `./fold/index.js`, insert in the fragment shader, and use `skyFoldFrame(linearSceneSampler, uv, centre, width/height, p)` returning linear vec3. `skyFoldExposure` takes the same inputs, and returns vec4 with the shutter-weighted emission mask in alpha. In this mode leave the sky at `setFold(0)` to avoid double lensing.
- `dispose()` frees the baked HDR cubemap and background geometry and material.

## Rendering

The 128³ seeded noise volume drives a 14-layer integration of line emission, absorption and dust scattering. The integrator runs once per sky in a 1024² preview or 2048² final HDR cubemap. Its alpha records the fraction of background starlight that escapes the cloud. The foreground pillars, detached globules and stellar images render at camera resolution so that the near edges remain sharp when zoomed.

The starfield uses overlapping equal-area hemispheres and four reciprocal-flux bins. The primary integrates the Planck spectrum against the CIE observer functions. The star itself saturates under the normal film exposure. The QA preset called `eclipse` uses a 1.9° lens with reduced exposure to inspect surface and limb detail.

Both the standalone sky and Film use the same finite-core gravitational lens and curved shutter path. The standalone pass takes seven angular samples during folds. The whole-scene pass spaces taps by the actual length of the projected path, up to 72. The colour change is an RGB Doppler approximation. Film integrates outgoing and incoming world exposures around the three cuts.

## Reproduce the stills

Run from the project root. These commands use the Producer's capture API and GPU lock. The scripts write stills to `src/sky/qa` and append the resulting paths to the team log.

```powershell
node src/sky/qa/check.mjs wide medium battle 2m hero sun eclipse fold arc again --prefix check-
node src/sky/qa/check.mjs lens --sweep --width 432 --scale 1.5 --prefix sweep-
node src/sky/qa/film.mjs 4.9833333 5 5.0166667 11 41 32.95 --prefix check-film-
```

`hero` places the camera 2 m from the current Warden cockpit anchor. `2m` is a 23° detail view of the cloud with the camera translated 2 m. `medium` and `again` must be byte-identical despite the intervening views, exposure changes and translation. The sweep checks 55 phases, including both endpoints, of one 0.90 s fold at 60 fps.

For low-sample motion tests, `shutter.js` exports `skyExposure(uniforms, width, height)`. Its returned function takes `(t, subframeDuration, evaluate)`, where evaluate is Film's camera evaluator. It samples the difference between camera ray matrices at the ends of the interval, with a limit of nine taps. The QA harness uses this for `pan`, `pan2` and `film.mjs --dt`. Production uses Film's whole-scene sampling. This extra pass is disabled by default.

## Credits

- **Sky lead** integrated the GPU volume bake, foreground pillars and Bok globules, embedded cluster, fold optics, brightness control, motion tests and all camera checks.
- **Nebula** built the emission and absorption layers, gold dust, reflection knots and turbulent front.
- **Field** built the four stellar populations, blackbody colours, binary systems and diffraction profiles.
- **Primary** built the Planck colour integration, stellar disc, spicules, prominences and corona.
- **Lens** built the finite-core lens equation, spectral response and curved sampling of the HDR image.
- **Critic** reviewed wide, close and integrated views independently and rechecked the corrections to the peak fold, pillar contrast and solar limb.
