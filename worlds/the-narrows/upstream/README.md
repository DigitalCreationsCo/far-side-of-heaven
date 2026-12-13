# The Narrows

A 27-second Three.js short. A paddler tries to hold a cedar canoe across a breaking wave. The paddle slips loose, he goes over the side, and the lantern keeps burning as the canoe drifts away.

![The lantern-lit canoe on the lake during the first lightning strike, frame 72 of the film](verification/frames/frame-72.png)

[Download the 4K film or the offline browser scene](https://github.com/ramijayd/the-narrows/releases/tag/v1.0.0) · [See the build checks](https://github.com/ramijayd/the-narrows/actions/workflows/verify.yml)

## Rebuild and verify

Use Node.js 22.18.0 and npm. From a clean checkout, run:

```sh
git clone https://github.com/ramijayd/the-narrows.git
cd the-narrows
git checkout v1.0.0
npm ci
npm run build
npm run verify
```

Open **The Narrows.html** and choose **Watch with sound**. The scene needs WebGL 2 and plays offline after the build. It contains lightning flashes and loud thunder.

The verification command hashes the rebuilt HTML and checks it against the original standalone film. GitHub Actions runs the same build and comparison on a clean Linux runner. The [release checksums](verification/SHA256SUMS) cover the HTML and the original 3840 × 1620, 30 fps MP4.

## Inspect the scene

- [scene.js](scene.js) sets the four camera shots, samples the waves under the hull, and choreographs the fall and resurfacing.
- [lake.js](lake.js) evaluates the wave field and shades the water, reflections, crests, foam and distant sky.
- [storm.js](storm.js) times the lightning, rain, splash sheets and spray.
- [craft.js](craft.js) builds the hull, seats, paddle, bedroll and lantern. [man.js](man.js) builds and poses the paddler and clothing.
- [lens.js](lens.js) handles focus, droplets, glare and grain. [player.js](player.js) synchronizes rendering to the stereo mix.

The scene was created with Codex. The distant mountains and cloud panorama are a single ImageGen image. The original [panorama](inlet.png) and [prompt](bg-prompt.txt) are included. The canoe, paddler, waves and weather effects are drawn by WebGL. The [audio credits](credits.txt) identify the recorded sounds and their licenses. The [production folder](production/) contains the stereo mix script, sound sources, event timing and procedural texture generators.

## Compare rendered frames with the film

The [reference frames](verification/frames/) were extracted from the original MP4. The comparison script loads the Three.js modules and renders the same four moments directly from source, including the fall at 16.60 seconds and its splash at 17.10 seconds.

With the npm dependencies installed, Google Chrome with WebGL 2, and Python 3.10 or newer, run:

```sh
python -m pip install playwright Pillow
python verification/check_frames.py
```

Each capture uses the original 3840 × 1620 resolution and five shutter samples. The script compares downsampled RGB images at 768 × 324. It reports the mean absolute channel difference on a 0–255 scale and fails above 8. GPU drivers, resampling and video compression can change individual pixel values. The HTML checksum comparison is exact.
