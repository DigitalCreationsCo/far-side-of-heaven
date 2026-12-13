# LANTERNFALL score

The opening tune rises from D through F and E, then jumps to B and falls to A. Its return at the battle puts violins an octave above the horns. The final dominant bar breaks two tenths of a second early so the first D major chord can arrive on the flagship split. The next bar absorbs that extra time. The pickup and the room tail continue into the first frame on every repeat.

## Rendering

From the project root, the synchronous ES module takes the Film cue array and returns two planar Float32Array channels at 48 kHz.

```js
import { cues } from './src/film/cues.js';
import { renderScore } from './src/sound/score/index.js';

const { left, right } = renderScore(cues, { sampleRate: 48000, duration: 48 });
```

The music is a stem for the Sound mix. Final gain, limiting and AAC checks belong to the master. No network, instrument libraries or audio device are required. The synthesizers run at 24 kHz internally and use a circular, windowed-sinc interpolator for output.

## Reading the score

- `index.js` holds the 32-bar chart, written melodies and accents. The chord arrays are MIDI pitches from bass through four inner voices. Each bar lasts 1.5 seconds at the base tempo of 120 bpm in 3/4.
- `stage.js` synthesizes individual string, choir and horn players, the pulsing bass, coupled drum modes, harp and bronze, and a stereo hall with eight feedback paths. The seed resets on every call.
- The film's 18 story marks move the following gestures. The two spinal marks are read in order. The score contains no exterior sound effects.

| Film marks | Musical gesture |
| --- | --- |
| ice, spinal | Early second note and bronze cascade, low drum answer |
| moon, enemyHit, lava | Horn descent, antiphonal short bows, drums and descending bronze |
| orbit | Harp and voices exposed over the suspension |
| contrailEnd, airglow, aurora, breath | Rising harmonics, choir vowel change and synchronized release into the room |
| battle, launch, spinal, driveHit | Full theme, second note, drum accent and upper-string turn |
| reactor, breakup | Leading tone and cymbal swell, D major arrival and falling answer |
| return, incoming | Thin theme over the fold, then pickup into the rings |

## Verification

Run these commands from this directory. Python with NumPy, SciPy and Matplotlib is needed only for the optional plot.

```powershell
node inspect.mjs --verify --pcm
python spectrogram.py
ffmpeg -hide_banner -f f32le -ar 48000 -ac 2 -i qa.f32 -af ebur128=peak=true -f null -
```

The inspection checks duration, headroom, mono compatibility, the loop boundary against adjacent sample differences and agreement between two renders. The diagnostic file `qa.f32` is interleaved stereo. The resulting `orchestral-score.png` shows the score spectrum, 50 ms RMS with peak trace, and stereo correlation. The graph labels use the original picture timings.
