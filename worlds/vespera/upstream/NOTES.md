# Vespera II

[Play the silent Three.js film](https://millzach.github.io/agent-demos/prompts/vespera-floating-city/generations/gpt-6.3-astra-codex-v2/film/index.html) · [Download the scored MP4s](https://github.com/millZach/agent-demos/releases/tag/vespera-floating-city-gpt-6-3-astra-v2) · [Read the full prompt](../../prompt.md)

GPT-6.3 Astra (`gpt-6.3-astra`) in Codex, max reasoning effort. December 11, 2026.

## One continuous flight

The camera circles the island, descends past the spillways, passes the beacon and Solis Opera House, and follows a water taxi beneath the railway. It climbs past the terrace gardens as a train crosses in front of the conservatory. An orbit of Meridian Observatory reveals the harbor again before the final pullback.

The first film took its cue from a 12-second, square video of a floating New York miniature. This second version keeps blue hour and the 54-second score. The new flight aims for the scale of an inhabited harbor city. The reference footage is omitted from the archive.

## Three visual reviews

Three separate GPT-6.3 Astra judges evaluated successive cuts. Each saw full-flight time sheets, selected stills and the first film for comparison. Their motion judgments relied on sampled frames. The final exports were checked separately.

| Round | Main findings | Changes after review |
| --- | --- | --- |
| 1 | The canal pass worked. The garden turn was abrupt, the transit interiors repeated, and the cliff looked shallow. | Slowed the turn, changed the orbit, deepened the rock, varied train occupancy, gave the ferries waterline shadows and reworked the conservatory. |
| 2 | A new rock spur crossed the beacon. The rim still read as a circle, the ferry left the frame early, and the tower needed more room. | Capped the spurs below the waterline, reshaped the shore and water surface together, lowered the ferry view, darkened the train and expanded the tower orbit. |
| 3 | The new silhouette and route worked. Waterfall edges, the plaza, the outer basin and the tower connections still needed attention. | Cleared rock from the spillways, added fine side streams, detailed the beacon steps and gardens, built a breakwater with harbor lights, and tied the observatory supports into the crown. |

## Picture and sound

The [Three.js scene](https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city/generations/gpt-6.3-astra-codex-v2/film) builds the geometry in the browser. Instanced parts, lofted skins, interior mapping, a city reflection probe, a mirrored water pass and contact shadows give the architecture depth. The camera and moving objects share a deterministic clock.

Poly Haven's CC0 [Rock Face 03](https://polyhaven.com/a/rock_face_03) by Dario Barresi and Rico Cilliers provides the color, displacement and normal maps. The sky uses an upper-hemisphere crop of [Wasteland Clouds (Pure Sky)](https://polyhaven.com/a/wasteland_clouds_puresky) by Sergej Majboroda and Jarod Guest. A procedural cloud layer moves beneath the island.

Both MP4s use *Afterglow*, the original 80 BPM lo-fi score from the first film. The [synthesizer](tools/score.py) builds electric keys, soft pads, bass, melody and swinging drums over eighteen bars. The live scene is silent.

## Playback and reproduction

Tap the scene or press Space to pause and resume. Use the arrow keys to move three seconds or Home to restart. Append `?light` to reduce the graphics load. Live playback needs WebGL 2, and its frame rate depends on the device.

To run locally, serve this directory with `python -m http.server 8000 --bind 127.0.0.1` and open [the film](http://127.0.0.1:8000/film/). The Three.js modules and textures are included.

The [capture script](tools/render.py) uses Python, Playwright, Chromium and FFmpeg. The master was captured on a GeForce RTX 4060 with Vulkan. The first pass ran out of GPU memory at 369 frames. Capture resumed at frame 369 in batches of up to 120 frames using `--first` and `--frames`. FFmpeg joined the completed parts without re-encoding. The commands below reproduce the film as one capture. The score generator uses NumPy and SciPy.

```sh
python tools/render.py --width 3840 --fps 60 --crf 18 --file vespera-ii-4k60.mp4
python tools/score.py
ffmpeg -i out/afterglow.wav -c:a aac -b:a 256k -ar 48000 -movflags +faststart out/afterglow.m4a
ffmpeg -i out/vespera-ii-4k60.mp4 -i out/afterglow.m4a -map 0:v -map 1:a -c copy -movflags +faststart out/vespera-ii-lofi-4k60.mp4
ffmpeg -i out/vespera-ii-lofi-4k60.mp4 -vf scale=1920:1080:flags=lanczos,format=yuv420p -c:v libx264 -preset fast -crf 18 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a copy -movflags +faststart out/vespera-ii-lofi-1080p60.mp4
```

## Verification

Both deliveries contain 3,240 frames at 60 fps and 54 seconds of stereo AAC at 48 kHz. The 4K master was decoded from start to finish, checking changes between adjacent frames while creating the 1080p edition. Both resolutions passed the frame-count and timing checks. Video and audio stream hashes matched before and after muxing. Spot checks included playback in Edge, the first batch boundary, the camera's fastest rise and sampled images from the full flight.
