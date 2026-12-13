# Canopy Passage

A first-person rainforest walk built with Three.js. The game opens directly onto the trail.

Open [Canopy Passage.html](./Canopy%20Passage.html) directly in a browser with WebGL 2 and graphics acceleration. This single file includes the renderer, forest and sound synthesis and works offline.

## Play

- **W / S** or **Up / Down** walk forward and backward. **A / D** move across the tread.
- Click the scene and move the mouse to look around. **Escape** releases the pointer. You can also drag to look. **Left / Right** turn with the keyboard, and **Page Up / Page Down** look up and down.
- On a touchscreen, drag from the left half to walk. Drag on the right half to look. Both gestures work together.
- Press **N** or double-tap with **two fingers** to switch between daylight and moonlight anywhere on the trail. The walk opens in daylight. To start under the moon, append `#night` to the game URL or the local file address.
- Your first movement key, click, or touch enables stereo sound. The sound pauses when you leave the tab.

## Run locally

Use Node.js 22.12 or newer and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to regenerate both `dist/index.html` and the portable copy at the root. Run `npm run preview` to serve the production build.

For a source map and verification commands, see [AGENTS.md](./AGENTS.md).

Geometry, textures, and the forest soundscape are generated in the browser. Bird calls come from individual perches. The waterfall grows louder as the path opens into the clearing, and footsteps change on the sanctuary’s flagstones. The production build includes Three.js and runs from a static web server.

## Film

The 30-second cinematic short follows the trail through the sanctuary to the waterfall. Download the MP4 from [Releases](https://github.com/shubhu121/canopy-passage/releases) or open the [editable film project](./film/README.md).

## License

The original project is available under the [MIT License](./LICENSE). Three.js retains its [MIT license](./licenses/three.txt). EB Garamond is distributed under the [SIL Open Font License](./film/assets/fonts/OFL-eb-garamond.txt).
