# Frozen Battle

[![Frozen Battle](docs/poster.jpg)](https://github.com/millZach/frozen-battle/releases/latest)

A 45-second science fiction short made entirely in code with [Three.js](https://threejs.org). A fleet fights
above a ringed gas giant. A slug from an enemy capital ship breaks the flagship, and time freezes.
The camera flies through the frozen wreck, time rewinds to show the shot that did it, and then the battle
plays out.

**[Watch the finished film (with sound) on the releases page](https://github.com/millZach/frozen-battle/releases/latest).**

Every ship, the planet, the rings, fire, debris and lighting are built from code at load time. There are
no 3D models or textures. The film is a pure function of time, so any frame can be rendered on its own, in
any order.

## Watch it live in your browser

The film needs only a static web server. Nothing has to be installed or built for it.

```sh
python -m http.server 8000 -d film
```

Open http://localhost:8000/ and the film starts playing on its own. **Play** or Space pauses it, the bar
scrubs, and the shot buttons jump. The live view is 1280 wide with one sample per frame, then sharpens when
you pause. On a laptop RTX 5070 it plays at about 35 frames per second, and slower GPUs will be choppier.
The finished film on the releases page is the full-quality render.

## Render the film yourself

Needs [Node.js](https://nodejs.org) 20+, Google Chrome, [ffmpeg](https://ffmpeg.org) on your PATH, and Python
3.10+ with numpy.

```sh
npm install
python -m http.server 8000 -d film          # leave this running in its own terminal

node tools/render.mjs http://localhost:8000/ render/frames      # 1,350 PNG frames at 1920x1080
python tools/encode.py                                          # -> video-review/ (silent film)
```

The renderer drives headless Chrome on your GPU. It skips frames that already exist, so you can stop it and
start it again, or delete a range of frames to redo just those. It looks for Chrome in the usual Windows
location; set `CHROME_PATH` to point at it on other systems. Its GPU flags (`--use-angle=d3d11`) are for
Windows, so remove that one on macOS or Linux. Rendering the whole film takes a long time, because the
heavy shots take up to 128 samples per frame for motion blur.

## Rebuild the soundtrack

The sound effects are laid out on the film's own battle clock and read back through it. So they slow down,
stop, play backwards in the rewind and start again with the picture, with no hand-placed cuts.

```sh
python -I sound/fetch_mixkit.py                       # download the 14 Mixkit recordings
python sound/mix.py music_b sound/out/mix_b.wav       # mix score, effects and recordings
python tools/final.py                                 # put the sound on the film -> video-final/
```

`sound/events.json` lists every event in the film that makes a sound. It's included in the repo, and
`node sound/cues.mjs http://localhost:8000/` writes it again from the film. `sound/raw/` holds the ElevenLabs
takes, and [sound/raw/PROMPTS.md](sound/raw/PROMPTS.md) lists the prompts that made them. To make your own
takes, run `sound/generate.py` with your own ElevenLabs API key.

## What's where

| Path | What it is |
|---|---|
| `film/src/timeline.js` | The story: shots, cameras, and the clock that freezes, rewinds and releases |
| `film/src/ships/` | Flagship, capital ships, escorts and fighters, with their hull detail and materials |
| `film/src/fx/` | Gunfire, fire, debris and trails |
| `film/src/sky/`, `film/src/gfx/` | Planet, rings and stars; the render pipeline (depth of field, motion blur, soft shadows, bloom and grade) |
| `tools/` | Renderer, encoder and the check scripts used while making the film |
| `sound/` | Event extraction, mixing, and the ElevenLabs and Mixkit sources |

## Outside material

- **Three.js** r187 (MIT), copied into `film/vendor/`.
- **Score and sci-fi sound effects** in `sound/raw/`: generated with [ElevenLabs](https://elevenlabs.io).
  They aren't covered by this repo's MIT license.
- **Explosion, metal and rumble recordings** from [Mixkit](https://mixkit.co), used under the
  [Mixkit Sound Effects Free License](https://mixkit.co/license/#sfxFree). They aren't included in the repo;
  `sound/fetch_mixkit.py` downloads them.
- Hull lettering uses your system's fonts.

## License

The code is under the [MIT license](LICENSE). The sound files and the finished video aren't covered by it.
