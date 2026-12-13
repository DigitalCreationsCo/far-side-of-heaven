# LANTERNFALL

A 48-second pursuit, built from procedural geometry, shading, physical units, an original score and synthesized sound. It follows a Warden Kestrel from a ring ambush through volcanic plumes, a hurricane and a low-altitude chase. A continuous climb leads to the orbital engagement. Three gravitational folds connect the locations. All imagery, ship markings and sound are generated from code.

## Viewing

Open [the film](out/space-battle.mp4) or [the local player](out/space-battle.html). Keep those two files together. The player uses the film as its only external asset. Click the play icon for sound.

| Control | Action |
| --- | --- |
| Space or Enter | Play or pause |
| Left or right | Seek one second. Hold Shift to step by a frame |
| F | Toggle full screen |
| E | Pause on the current moment and explore the scene. Press again to return |
| Drag / right-drag | Orbit / pan |
| Wheel or double-click | Zoom to the pointed surface or focus it |
| B | Frame a ceramic locking pin on the Kestrel |
| Home / Escape | Reset orbit / leave inspection |

Free orbit loads WebGL2 on demand. It shows the preview scene at a frozen instant and drops the film shutter, lens and grading passes. Zoom starts on the actual craft and reaches 1.5 million km. The film uses different local coordinates on either side of each fold. Beyond 35,000 km the viewer assembles those locations in a common overview, with an illustrative displacement for the ocean world. This view illustrates scale. The relative orbits are fixed.

## Picture and sound

| Check | Delivered result |
| --- | --- |
| Duration | 48.000 s, 2,880 frames at 60 fps |
| Picture | 1080 × 1350, 4∶5, H.264 High, YUV 4∶2∶0, BT.709, fast start |
| Movie size | 193.90 MB |
| Sound | AAC-LC stereo, 48 kHz, 2,304,000 samples per channel, 95 cues |
| Decoded integrated loudness | −14.009 LUFS, 6.09 LU range |
| Measured true peak | −1.6289 dBTP, including a separate 4× loop check |
| Loop | Frames 0 and 2879 match exactly in decoded YUV and RGB |
| Mean coded luma | 37.937% |
| Peak changes in a rolling second | 4 at 25% coverage, 3 at 50%, 1 at 75%, 0 at 90% |
| Review | 130/130 uncompressed exposures matched their approved SHA-256 values on the delivery pass |
| Encoded image comparison | Mean luma PSNR 42.02 dB and mean 10 × 10 block SSIM 0.9822 on 130 frames |

The [flash scan](out/hook/flashes.txt) checks every one-second window including the loop. It looks for opposing changes of at least 0.10 in the same 10 × 10 pixel cells in display-linear light within 15 frames either side of a candidate. Camera movement can trigger this test. It found no near-white frame. The two largest single-frame drops, 830 and 831, are consecutive darkenings during cloud entry. At 18.03–18.90 seconds the sea chase produces the peak broad count. The quarter-frame count peaks as the camera crosses rock, foam and the edge of the fireball at 19.38–20.12 seconds. The [review grid](out/hook/exposure.png) shows cloud entry across the top two rows and the measured sea passages below. These are production measurements. Formal photosensitivity testing was outside the scope of this work.

The local player passed the Edge tests with sound, five orbit entry times and the actual movie loop. The measured orbit range ran from 8.5 cm at a fastener to 1.5 million km.

The [verification report](out/verification.json) records the movie hash, audio readings and loop results. Eight direct repeat tests matched exactly. During the first long capture, three atmospheric shots differed from the original raw GPU readings. A [separate stress test](out/checks/stress-815.json) reproduced one-level changes on four and five of 3,280,500 pixels in two of those shots. We retook the affected four-second sections and checked the approved exposures again in the browser and after transfer. Byte identity across different GPUs or all possible seek orders cannot be guaranteed. [The encoding comparison](out/checks/encode.json) includes changes from resampling and compression.

- [Contact sheet](out/contact_sheet.jpg) samples the decoded programme once per second. Read left to right from 0 through 47 seconds.
- [Still gallery](out/stills/) contains 130 film stills and 15 studio inserts. It includes the full-size approved pre-encode exposures and separate inspection views. The number after each `t` is the time in seconds rounded to the nearest film frame. The cockpit insert was measured against triangles on the glass.
- [Hook](out/hook/) includes the two 432 × 540 phone views, the brightness curve, a per-frame CSV and a flash report with witness times and thresholds.
- [Audio report](out/audio_report/) contains the EBU R128 and astats logs, loudness history, spectrogram and short-term plot. The decoded audio matches the AAC master sample for sample.

### Production method

The scene seed is 73193. The renderer draws the camera-relative sky and planets, clears depth, then draws real-scale ships, terrain, weather and effects with logarithmic depth. A thin-lens model uses linear depth. The film accumulates seven or nine jittered shutter samples at 1620 × 2025 before the ACES finish. The quick descent and aurora use thirteen samples. The closest debris uses fifteen. During the fold crossover, the shutter integrates a pair of exposures per tap. Bright-pass optics use a scene-linear threshold, so exceptionally bright reflections can bloom too. Dedicated flares are limited to the primary and the reactor.

The Kestrel spans 19.103 m nose to tail and has 7,833 modeled pieces, including 1,616 ceramic panels, plus 5,336 instanced fasteners. The tandem Thorn is 21.98 m long with 2,820 parts. The ships fly through a field of 24,565 ice fragments. The 1.4 km Meridian carries a turning habitat with 2,770 lit windows. The 2.2 km Sinter has 14 turret blisters and three articulated fracture sections. Cinder remains at the rings. Solstice and Flintglass are independently seeded hulls on more distant orbital tracks. The fleet also has six frigates and six escorts. Each large ship has more than 20,000 instanced fittings. The orbital sequence uses 140 fighters and drones, 359 missile launches and 3,575 tracer events. The [flight checks](out/checks/film.json) include launch and impact timing.

The 32-bar original score takes its theme from D–F–E–B–A. The engine, valve and recoil voices travel through the pilot's hull. The exterior air stem is silent in vacuum. A wrapped lead-in and tail supply context to the AAC encoder at the loop. Picture uses the first encoded keyframe again at frame 2879. Each video sample timestamp, display order and decoded endpoint is checked after muxing.

### Three weakest moments

1. At 7–8 seconds the dense sulfur frost and dust compete with the chasing Thorn. The more distant scarps have softer profiles now, though the fastest ground sweep still flattens their apparent depth.
2. The 20–27 second ascent compresses 350 km of travel into seven seconds. The order of the layers and the joins are continuous. Reading that as real elapsed time implies a peak load of 38,935 g, far beyond what a pilot could survive.
3. At 32.7–34.7 seconds the repeating ribs around the keel and radiator fastenings are conspicuous. Warm reflected light helps track the Kestrel, but the wingman can blend into the hull.

## Rebuild

Use Node, npm, an NVIDIA GPU, desktop Edge or Chrome, FFmpeg with libx264, and ffprobe. Run from this folder. [Tool details](tools/README.md) describe leases, inspection shots and restart behavior.

```powershell
npm.cmd ci
node tools/preflight.mjs
node tools/replay.mjs --diff
node tools/inspect.mjs out/qa/approved --all --repeat 0,13,17,27,38,43,0
# Review the two sheets and full-resolution plates before rendering.
node tools/deliver.mjs audio stills player
node tools/deliver.mjs render
node tools/deliver.mjs measure verify
node tools/qc/compare.mjs
node tools/qc/exposure.mjs
node tools/playback/test.mjs --delivery
```

The GPU lock permits two browser sessions. The ordered capture queue streams immutable RGBA buffers directly to FFmpeg for Lanczos downsampling and BT.709 encoding. Raw intermediate frame sequences never go to disk. Completed four-second segments are reusable for a matching source signature. After verification the temporary review and encode directories were removed.

## Team and subagents

Names below are local to each department. [The production log](TEAM.md) records the review rounds and decisions. It includes paths to work in progress that was retired during cleanup.

- **Producer** built the harness, blocking models, camera passes, GPU leases, studio, capture, secondary fleet integration, review tools and final delivery. **playback** built the offline player and orbit controls. **qc** wrote flash analysis, luma plots, phone views and the decoded contact sheet. **master** built the PCM export, AAC finishing and measurements. **speed** benchmarked binary transport and built the ordered capture queue. **continuity** checked poses, framing, ascent and loop across the whole film. **opening_critic**, **ascent_critic** and **battle_critic** reviewed the opening through entry, storm through launch, and engagement through return respectively. **seam** made the first and last H.264 pictures identical and tested packet timing. **detail_critic** reviewed the isolated models and new capital ships. **final_critic** independently reviewed the seven beats, prompting the final pass on the rain horizon, volcanic scarps and the light from the radiators.
- **Fighters** built the Kestrel lifting body, surfaces and controls. **cockpit** made the pilot, suit, pressure canopy and deck. **engines** made the magnetic drives and gimbals. **hollow** built the copper interceptor. **ordnance** made the bay and landing gear. **swarm** built formation craft, missiles and drones. **tandem** made the enemy crew and controls. **occlusion** added contact shading. **review** critiqued the renders.
- **Warden** built the fleet rig, spine, instancing, lighting and wear. **bow** made the prow and command galleries. **hangar** built rails, gates and cranes. **aft** made drives and radiator banks. **frigates** supplied six hull variants. **ring** built the rotor, spokes and accommodation. **eva** made pressure suits, optics and poses. **critique** reviewed and rechecked the stills.
- **Hollow** built the rig, materials, surface equipment, blisters and radiators. **prow** made the forecastle and keel. **citadel** built the truss, bridge and armour. **foundry** made the reactor and drives. **cinders** built the escorts. **breach** made fracture faces and cables. **riggers** built the EVA platform, crew and drone. **filigree** supplied galleries and survey equipment. **dailies** reviewed the full-size stills.
- **Planets** integrated the sites, ring sheet, mutual shadows and nearby terrain. **giant** built storms and advected bands. **ice** made the ring fragments. **volcano** made the sulfur world. **lakes** modeled basalt rafts and vents. **umbrella** built the two plume canopies. **ocean** made the globe, reefs, land, clouds and glint. **satellites** built the three small moons. **eyewall** rebuilt the hurricane in volume. **dailies** reviewed the first full set and **screening** reviewed the revised cut.
- **Atmosphere** integrated scattering, shoreline survey, wake and impact illumination. **storm** modeled volumetric clouds, occlusion and light shafts. **swell** built the Gerstner ocean, foam and capillary detail. **headlands** built the basalt stacks, forest and shore light map. **curtains** modeled the green oxygen band and auroral folds. **discharge** created branched lightning and slanted rain. **critique** reviewed isolated tests and integrated views.
- **Sky** integrated the nebula bake, foreground pillars and brightness controls. **Nebula** built emission and dust layers. **Field** populated stellar clusters and binaries. **Primary** modeled the 5500 K star, disc and corona. **Lens** made the gravitational distortion and spectral shift. **Critic** reviewed the sky and rechecked the revised lens.
- **VFX** built the event timeline, frozen vents, ice, lava, wakes and shock effects. **drive** built plumes and thrusters. **reactor** made rupture vents and jets. **fragments** made torn armour and hot debris. **shots** made rail and interception effects. **fire** made atmospheric flame and smoke. **entry** made the plasma sheath. **beams** made gas-scattered beams and scars. **critique** reviewed the plates and revisions.
- **Film** staged the capitals, launches, strike passes and timing of light, effects and sound. **rings** built the ambush, recoil, flip and pilot return. **volcano** staged the moon chase and lake impact. **tempest** built entry and the sea chase. **ascent** made the climb and matched the flight paths. **wings** routed formations and checked clearance. **glass** implemented the HDR lens and film finish. **check** tested poses and cues at 60 Hz. **dailies** reviewed the first edit. **finaleye** found three framing problems in the integrated stills.
- **Sound** wrote the fold, mix and continuous master. **orchestra** composed the score and synthesized instruments and space. **cockpit** made the propulsion and hull voices. **weather** made wind, sea, pressure waves and thunder. **listening_review** checked the AAC mix, pilot perspective, timing, loop and simulated phone response.
