# Seijaku

A continuous, interactive walk through a Kyoto residence, from the entrance garden to the rooms, courtyard and koi pond, rendered live in Three.js.

[**Explore Seijaku**](https://mengto.github.io/seijaku/) · [**Alternate live demo**](https://seijaku.mengto.here.now/) · [**Build prompt**](PROMPT.md)

![The entrance garden and residence in Seijaku's live Three.js scene](assets/seijaku-preview.webp)

## Walk through the house

Scroll to move through the residence without a cut. Follow the garden path, cross the genkan, pass the paper screens and tea room, and continue through the bedroom to the bath and back garden.

- **Inspect the model:** enter inspection mode, drag to orbit, scroll or pinch to zoom, and press Escape to return to the walk.
- **Choose a room:** jump directly from the illustrated floor plan or the room cards.
- **Change the season:** switch between spring, summer, autumn and winter in the Seasons chapter.
- **Explore the materials:** scroll through hinoki, tatami, washi, stone and indigo linen, then inspect an exploded timber-and-paper assembly.
- **Listen to the garden:** enable Ambience for a soundscape synthesized with Web Audio.

The property, price and inquiry form are part of a design concept. Submitting the form only shows a local confirmation; it does not send a message or store a lead.

## How it is made

The page's HTML, CSS, shaders and application code live in `index.html`. Architecture, planting, water, weather, lighting and most surface detail are constructed at runtime. Compressed rock geometry, koi models, texture maps, wall art and responsive photographs are stored alongside the page.

Three.js 0.176.0 supplies the renderer and add-ons, while meshoptimizer 1.2.0 decodes compressed geometry. The scene uses instancing, procedural textures, reflections and post-processing. Camera choreography, typography, floor-plan navigation and the editorial sections share the same application.

Startup work yields between construction batches, uploads textures in stages and warms shader/geometry pipelines before the opening view. Offscreen chapters retain their last rendered frame while unchanged. Below-fold photographs use native lazy loading and responsive WebP sources; room and koi assets wait until their scene is needed. The materials gallery requests its current image and next transition, then reuses them when you scroll back.

## Run locally

Clone the repository, then serve its root with Python 3:

```bash
git clone https://github.com/MengTo/seijaku.git
cd seijaku
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Use an HTTP server because the page loads ES modules and binary assets. There is no package installation, build step, API key or backend.

A modern browser with WebGL2 and an internet connection is required. Three.js and meshoptimizer load from jsDelivr; Instrument Serif and Inter load through Google Fonts. All photographs, models, artwork and texture maps used by the page are included in this repository. Ambience starts after a user gesture.

To check packaged asset paths and responsive image sets without installing dependencies:

```bash
python3 scripts/check-assets.py
```

For a local performance inspection, append `?perf` to the URL. The page records a bounded diagnostic report in the document's `data-performance-audit` attribute; it does not send telemetry.

## Project structure

```text
seijaku/
├── index.html                 # Complete application and asset registries
├── a/                         # Texture maps, artwork and compressed models
├── photos/                    # Responsive WebP photographs
├── assets/seijaku-preview.webp # Screenshot from the running project
├── scripts/check-assets.py    # Dependency-free package checks
├── licenses/                  # Third-party license notices
├── PROMPT.md                  # Portable implementation brief
└── README.md
```

## Design and attribution

Seijaku is an independent architectural visualization and interface study. It is not a real property listing and is not affiliated with a real-estate agency or a particular residence in Kyoto. The supplied scene artwork, photographs, models and procedural visual work are packaged from the original Seijaku project.

Runtime dependencies retain their own licenses: [Three.js](https://github.com/mrdoob/three.js/tree/r176) and [meshoptimizer](https://github.com/zeux/meshoptimizer/tree/v1.2) use MIT; [Instrument Serif](https://github.com/google/fonts/tree/main/ofl/instrumentserif) and [Inter](https://github.com/google/fonts/tree/main/ofl/inter) use the SIL Open Font License. See [third-party notices](licenses/README.md).

## License

No reuse or redistribution license is currently granted for the original Seijaku code, design, photographs, models or artwork. The third-party libraries and fonts retain their respective licenses. This repository makes the project available for public viewing and source inspection; it does not add a new reuse grant.

## More projects

Recent projects by [Meng To](https://github.com/MengTo), ordered by GitHub stars when this repository was published:

- [**Agent Skills**](https://github.com/MengTo/Skills) — reusable skills for designers and builders working with coding agents.
- [**ThreeUI**](https://github.com/MengTo/threeui) — interactive Three.js components and the Community source catalog. [Live](https://threeui.com)
- [**Kage**](https://github.com/MengTo/kage) — a five-chapter night walk through a Kyoto mountain temple. [Live](https://mengto.github.io/kage/)
- [**Complete Shelf**](https://github.com/MengTo/complete-shelf) — seven interactive clothbound hardcovers in a Three.js library. [Live](https://mengto.github.io/complete-shelf/)
- [**Sketchbook**](https://github.com/MengTo/sketchbook) — a page-flipping sketchbook of Singapore. [Live](https://mengto.com)
- [**Sylva / Living Green**](https://github.com/MengTo/sylva) — a procedural moss landscape that responds to the pointer. [Live](https://mengto.github.io/sylva/)
- [**Towers**](https://github.com/MengTo/towers) — Japanese, Chinese and Thai towers that build themselves. [Live](https://mengto.github.io/towers/)
- [**Sublevel Studio**](https://github.com/MengTo/sublevel-studio) — a Three.js studio with a Kyoto lobby, arcade and portfolio CRTs. [Live](https://mengto.github.io/sublevel-studio/)
