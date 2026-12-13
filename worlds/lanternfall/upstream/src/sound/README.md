# LANTERNFALL sound

`import { renderAudio } from './src/sound/index.js'`

`const {left, right} = renderAudio(cues, {sampleRate: 48000, duration: 48})`

Synchronous offline render for Node and browser ES modules. Both channels are planar Float32Array with 2,304,000 samples each. Use Film’s array of `{t, type, strength, pan}` by value, with t in seconds and pan from –1 (left) to +1 (right). Render once before playback. Loop the buffer at exactly 48 seconds. This module has no audio device, timer, network or GPU dependency.

The score and the physical sound of the pilot's cabin run on separate buses. Airborne sound is confined to atmospheric flight. Remote events in vacuum can change the music only. Musical tails and all master envelopes wrap around the loop.

## Printing and checking the soundtrack

From the project root, run `node src/sound/report.mjs` after a change to Film's cues. This reads `src/film/cues.js`, renders twice, checks the sample buffers byte for byte, and calls the Producer’s encoder and meters. It also verifies the decoded hashes and measures the loop in both formats. The QA command uses FFmpeg, ffprobe and Python with NumPy, SciPy and Matplotlib. For a PCM print with Node alone, use `node src/sound/render.mjs --verify`.

The working files are in `src/sound/master/report/`. The Producer owns `out/` and the report on the final video.

| File | Use |
| --- | --- |
| `lanternfall.wav` | Stereo 32-bit float PCM master |
| `lanternfall.m4a` | AAC-LC proof at nominal 320 kb/s, suitable for stream copy |
| `lanternfall.m4a.json` | Input metering, encoder gain and output metering |
| `ebur128.txt`, `astats.txt`, `loudness.csv`, `summary.json` | Measurements on the decoded AAC proof |
| `spectrogram.png`, `short_term_loudness.png` | Stereo spectrum and loudness over the cut |
| `perspective.png`, `audit.json` | Stem levels, atmospheric timing, loop, mono, phone-band and spectrum checks |
| `session.json`, `frames.json` | Cue list, hashes, limiter settings, stereo figures and frame-level RMS |

## Sound design

- `renderStems(cues, opts)` exposes the four unmastered stereo stems for inspection. Film's optional `source` tag distinguishes story marks from pilot and atmospheric sounds.
- `score/` places 32 bars of original music over the shot. A D–F–E–B–A figure opens in D Dorian. The 27 s return broadens into a major resolution at 37.30 s. Voices, concert hall, bowed and struck strings, horns, bronze and drum modes are synthesized. See the [score notes](score/README.md) for the cue map.
- `fx/` models two drives coupled through the keel, panels and ribs excited by flight loads and contact, and reflections from the cockpit. RCS pairs give a short valve knock and a smaller closing stroke. The chamber runs continuously through the loop.
- `air/` models pressure, storms, sea and atmospheric impacts. `glass.js` adds the light grains of rain and spray on the canopy. This entire stem is silent outside the flight in air.
- `fold.js` sweeps detuned modes upward through the drive swell. A common bass voice anchors the stereo field. The width and pressure crest at each lens maximum.
- `mix.js` interpolates level automation per sample. A broad 925 Hz filter briefly makes room for small contact sounds under the orchestra. `master/index.js` controls low-frequency width, meters gated K-weighted loudness, then applies linked circular gain ramps based on 4× intersample peaks. The PCM ceiling of −1.7 dBTP leaves reconstruction headroom.

## Review

`node src/sound/air/check.mjs` and `node src/sound/fx/check.mjs --sync --plot` compare individual muted cues against the dry stems. `node src/sound/review/sync.mjs` collects 20 cue-frame stills through the shared GPU lock. The same command with `--audio` compares the browser's interleaved buffer hash with the Node master. The on-device listening check was simulated using mono with a 220 Hz high pass and an 8.3 kHz low pass. Quiet secondary crystal contacts can recede behind the brass on small speakers.
