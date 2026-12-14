<div align="center">

<a href="https://zeshentian.github.io/freeblock/?mode=studio&soul=1&lang=en"><img src="docs/media/day11-soul.jpg" alt="Soul Studio" width="100%" /></a>

**[Day 11 · Soul Studio](https://zeshentian.github.io/freeblock/?mode=studio&soul=1&lang=en)** · [v0.4.5](docs/drops/day-11.md)

Wave to A-Yin, change curiosity alone and watch her choose again on the same street. Preview prompts online. Send through a locally configured service.

# FreeBlock

**An open-source, modular 3D living-world street block running right in your browser.**

**English** · [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Three.js WebGPU](https://img.shields.io/badge/Three.js-WebGPU%20%2F%20WebGL2-black.svg)](#quick-start)
[![Current Drop](https://img.shields.io/badge/Release-Day%2011%20%C2%B7%20v0.4.5--soul--studio-brightgreen.svg)](#whats-new)
[![Live World Studio](https://img.shields.io/badge/%E2%9C%A8%20Play%20World%20Studio-GitHub%20Pages-0071e3.svg)](https://zeshentian.github.io/world-studio/)
[![Watch Teaser](https://img.shields.io/badge/%E2%96%B6%20Watch%2020s%20Teaser-MP4-ff2e63.svg)](https://github.com/ZeshenTian/freeblock/releases/download/v0.1/freeblock-teaser-en.mp4)

</div>

---

## Quick Start

[Try the linked shops](https://zeshentian.github.io/freeblock/?mode=studio&lang=en&view=play&scale=town_3x3&seed=42&theme=tokyo_shibuya_rain) · Press F in the laundromat, follow the gold ring to the arcade and tap F on two of three flashes. Find a record at the antique shop and play it at the bar.

**Play online:** [zeshentian.github.io/world-studio](https://zeshentian.github.io/world-studio/) *(standalone)* · [zeshentian.github.io/freeblock](https://zeshentian.github.io/freeblock/?mode=studio) *(full workbench, no install)*

**Run locally:**

```bash
git clone https://github.com/ZeshenTian/freeblock.git
cd freeblock
npm ci
npm run dev
```

---

## What is FreeBlock?

**FreeBlock** is an open, playable 3D street block right in your browser—roam freely, step into shops, drive the avenue, stir up rumors with AI citizens, and make the neighborhood your own. We're open-sourcing the entire world step by step, one usable drop a day, so anyone can play, remix, or reuse any piece.

### Preview

<table>
  <tr>
    <td width="50%">
      <img src="docs/media/street-dusk.jpg" alt="Main Street at dusk with wet neon reflections" width="100%" />
      <p align="center"><em>Main Street — Wet dusk neon reflections in WebGPU</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/scene-convenience-store.jpg" alt="Walk-in 24/7 Convenience Store interior" width="100%" />
      <p align="center"><em>24/7 Convenience Store — Walk-in aisles &amp; checkout counter</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/media/scene-bank-lobby.jpg" alt="Walk-in First Reserve Bank Lobby" width="100%" />
      <p align="center"><em>First Reserve Bank — Neoclassical lobby &amp; teller hall</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/scene-afterglow-bar.jpg" alt="Walk-in Afterglow Neon Bar interior" width="100%" />
      <p align="center"><em>Afterglow Bar — Neon lounge, booths &amp; bartender</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/media/scene-corner-cafe.jpg" alt="Walk-in Corner Cafe interior" width="100%" />
      <p align="center"><em>Corner Cafe — Espresso bar, brick walls &amp; cozy booths</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/scene-ramen-shop.jpg" alt="Walk-in Ramen Shop interior" width="100%" />
      <p align="center"><em>Ramen Shop — Open noodle counter, warm lanterns &amp; booths</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/media/scene-retro-arcade.jpg" alt="Walk-in Retro Arcade interior" width="100%" />
      <p align="center"><em>Retro Arcade — Neon walls, checkerboard floor &amp; classic cabinets</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/scene-laundromat.jpg" alt="Walk-in 24h Laundromat interior" width="100%" />
      <p align="center"><em>24h Laundromat — Stacked washer-dryers, folding tables &amp; vending nook</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/media/scene-barber-shop.jpg" alt="Walk-in Barber Shop interior" width="100%" />
      <p align="center"><em>Barber Shop — Vintage leather chairs, checkered floor &amp; tonic shelves</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/scene-antique-shop.jpg" alt="Walk-in Antique Shop interior" width="100%" />
      <p align="center"><em>Antique Shop — Mahogany curios, brass gramophone &amp; watch display</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/media/gameplay-rumor.jpg" alt="Spreading rumors to AI citizens on Mercer Street" width="100%" />
      <p align="center"><em>Rumor Mill — Plant a rumor on the street and watch AI citizens spread it</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/gameplay-driving.jpg" alt="Driving down wet neon-lit Mercer Street" width="100%" />
      <p align="center"><em>Night Drive — Cruise wet neon avenues alongside live traffic &amp; citizens</em></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%">
      <a href="https://zeshentian.github.io/freeblock/">
        <img src="docs/media/lighting-workbench.jpg" alt="FreeBlock M1 Interactive Lighting, Weather & Street Slots Workbench" width="100%" />
      </a>
      <p align="center"><em><a href="https://zeshentian.github.io/freeblock/">M1 World &amp; Weather Workbench (Live Demo)</a> — Drag real-time rain-to-snow, vivid neon, daylight/full moon &amp; Lego street slots right in the browser.</em></p>
    </td>
    <td width="50%">
      <img src="docs/media/character-studio.jpg" alt="FreeBlock Character Studio — Modular 3D outfits and Hair &amp; Wardrobe workbench" width="100%" />
      <p align="center"><em>Character Studio (Coming in Chapter 2) — Real-time 3D body, face, hair, modular outfits, color dyes &amp; persona cards applied straight to the street.</em></p>
    </td>
  </tr>
</table>

> 🎬 **Watch the full 20-second teaser video:** [FreeBlock Teaser (1080p MP4)](https://github.com/ZeshenTian/freeblock/releases/download/v0.1/freeblock-teaser-en.mp4)

---

## What's New

### Day 11 · [Soul Studio](docs/drops/day-11.md)

[![Soul Studio](docs/media/day11-street.jpg)](https://zeshentian.github.io/freeblock/?mode=studio&soul=1&lang=en)

### Day 10 (`v0.4.0` · Chapter 1 Finale) — World Studio 1.0, Canvas Editing, Live Sync & Autonomous Citizen

Branch: [`day10`](https://github.com/ZeshenTian/freeblock/tree/day10) (merged into `main` & live on [World Studio](https://zeshentian.github.io/world-studio/) / [FreeBlock Pages](https://zeshentian.github.io/freeblock/?mode=studio)) · Details: [Day 10](docs/drops/day-10.md) · Guide: [`docs/VIBE-WORLD-STUDIO.md`](docs/VIBE-WORLD-STUDIO.md) · Standalone Repo: [`ZeshenTian/world-studio`](https://github.com/ZeshenTian/world-studio)

Pick New York, Shibuya, Coast, or Chinatown with unified English architectural signage, then paint tiles into plazas, rotate streetlights or alert zones with **R**, and adjust weather or time without losing manual edits. Undo/redo restores each step cleanly, and the local dev server streams revisioned HTTP/SSE and file edits live. Switch to **Play** to follow an autonomous citizen walking between all 9 streaming shops, locate shops and traffic on the radar, and hear street audio muffle as you step indoors.

![Nine walk-in shop interiors captured in World Studio](docs/media/day10-nine-shops.jpg)

### Day 9 (`v0.3.9` · M3) — World Studio v2, 4-Theme Seeded Towns & 9 Walk-In MIT Shops

Branch: [`day9`](https://github.com/ZeshenTian/freeblock/tree/day9) (merged into `main` & live on [GitHub Pages](https://zeshentian.github.io/freeblock/?mode=studio)) · Details: [Day 9](docs/drops/day-09.md) · Guide: [`docs/WORLD-GENERATOR.md`](docs/WORLD-GENERATOR.md) · Assets: [`ASSETS.md`](ASSETS.md) · AI Skill: [`skills/vibe-world-generator`](skills/vibe-world-generator/SKILL.md) · **100% MIT Code, 9 Walk-In Shops & Blender Craft Scripts**

<p align="center">
  <img src="docs/media/day9-studio-v2.jpg" alt="FreeBlock Day 9 — World Studio v2 with 2x2 zero-scroll dock, 2D block map, and generated New York dusk town" width="100%" />
</p>

<p align="center">
  <img src="docs/media/day9-shops-contact-sheet.jpg" alt="FreeBlock Day 9 — 6 brand-new Blender-crafted walk-in MIT shops: Corner Cafe, Ramen Shop, Retro Arcade, 24h Laundromat, Barber Shop, and Antique Shop" width="100%" />
</p>

1. **World Studio v2 (`?mode=studio`)**: Switch between **New York**, **Shibuya**, **Coast**, and **Chinatown** with strong architectural contrast while preserving seed, scale (`1×·3` / `Cross·4` / `2×2·6` / `3×3·9`), orthogonal **Time × Weather** (`Day/Dusk/Night` × `Clear/Cloudy/Rain/Snow`), and shop bindings.
2. **9 Walk-In MIT Shops + Open-Source Blender Pipeline**: Adds **6 brand-new museum-grade walk-in `.glb` shops** (**Corner Cafe**, **Ramen Shop**, **Retro Arcade**, **24h Laundromat**, **Barber Shop**, **Antique Shop** — all `<2.7 MB` Meshopt + WebP PBR with `[F]` shop-specific audio/visual FX) alongside the 3 Mercer classics, plus the full Blender build scripts in [`tools/shop-craft/`](tools/shop-craft/). Swap any storefront live via the **2D block map**, **3D storefront slot picker**, or by dropping your own `≤4 MB .glb`.
3. **Walk, Drive & Share**: Click **Play** to walk straight into any open shop doorway (`WASD`), trigger shop FX (`F`), drive the coupe through yielding two-way traffic (`E`), fly (`G`), or export `#bp=` shareable world blueprints.

> Looking for earlier drops ([Day 8](docs/drops/day-08.md) Street Coffee Heist Chaos, [Day 7](docs/drops/day-07.md) Drivable Coupe & Two-Way Traffic AI, [Day 6](docs/drops/day-06.md) Street Interactions & Affordance Detector, [Day 5](docs/drops/day-05.md) Rapier3D Walking & Ghost Mode, [Day 4](docs/drops/day-04.md) Auto-Nav & Guide NPC, [Day 3](docs/drops/day-03.md) 4-Axis Weather/Lighting, [Day 2](docs/drops/day-02.md) Lego Street Slots, or [Day 1](docs/drops/day-01.md) MIT `.glb` assets)? Browse every drop in the [30-Day Open-Source Roadmap](#30-day-open-source-roadmap) below.

---

## 30-Day Open-Source Roadmap

Every drop lands on its own branch (`day1`, `day2`, ...) with a dedicated page, and rolls forward into `main`.

| Chapter | Days | Key Milestones |
| --- | --- | --- |
| **Chapter 1 · Build the World** | Day 1 – 10 | Modular MIT 3D world & WebGPU lookdev (`M1`) · Auto-nav & physics movement (`M2`) · Interactive fixtures, drivable cars & first autonomous NPC (`M3`) |
| **Chapter 2 · Living Citizens** | Day 11 – 21 | Character Studio for looks & soul (`M4`) · Street mocap, streaming voice & `<0.1s` reflexes (`M5`) · Social graph, community rules & 14-citizen 60 FPS block (`M6`) |
| **Chapter 3 · Emergent Stories & Live Director** *(Preview 🔮)* | Day 22 – 30 | **Coming next:** Live world director, rippling street rumors, multi-character memory chains, playable street scenarios & shareable world seeds |

> 💬 **Feedback & Ideas Welcome!**
> This is a 30-day open build and we're shaping upcoming chapters in the open. Have ideas for **Chapter 3** scenarios, want a specific 3D module, or hit any snag? [Open an Issue](https://github.com/ZeshenTian/freeblock/issues) and tell us what you want to see next!

### Chapter 1 · Build the World (`Day 1 – 10`)

| Day | Status | What Drops | Details | Branch |
| --- | --- | --- | --- | --- |
| **Day 1** | ✅ Live | MIT 3D world assets (4 `.glb` modules), browser 3D viewer & `web-3d-world` AI Skill | [Day 1](docs/drops/day-01.md) | [`day1`](https://github.com/ZeshenTian/freeblock/tree/day1) |
| **Day 2** | ✅ Live | Modular Lego street slots workbench, standalone `slot-loader.js`, procedural Easter Eggs & custom `.glb` auto-fit | [Day 2](docs/drops/day-02.md) | [`day2`](https://github.com/ZeshenTian/freeblock/tree/day2) |
| **Day 3** | ✅ Live | 4-axis real-time weather (rain→snow) & lighting workbench, standalone `atmosphere-controller.js`, JSON recipes & `webgpu-atmosphere-weather` AI Skill | [Day 3](docs/drops/day-03.md) | [`day3`](https://github.com/ZeshenTian/freeblock/tree/day3) |
| **Day 4** | ✅ Live | Zero-bake 3D floor/obstacle scanner, A* walk grid, natural guide NPC (`npc-navigator.js`), click-anywhere workbench & `auto-nav-npc-pathfinding` AI Skill | [Day 4](docs/drops/day-04.md) | [`day4`](https://github.com/ZeshenTian/freeblock/tree/day4) |
| **Day 5** | ✅ Live | Curb-tolerant Rapier3D physics walking (`walking.js`), `three-mesh-bvh` collider proxy, one-key Ghost Mode free-fly (`ghost-mode.js`) & `physics-walk-ghost-mode` AI Skill | [Day 5](docs/drops/day-05.md) | [`day5`](https://github.com/ZeshenTian/freeblock/tree/day5) |
| **Day 6** | ✅ Live | NPC & player world interactions (`actions.js`, `room-interactions.js`), markerless 3D affordance & seat detector (`affordance-detector.js`, `seat-solver.js`) & `interactive-world-fixtures` AI Skill | [Day 6](docs/drops/day-06.md) | [`day6`](https://github.com/ZeshenTian/freeblock/tree/day6) |
| **Day 7** | ✅ Live | Drivable coupe (`player-vehicle.js`, `mercer-vehicle.js`), yielding 6-car two-way street traffic AI (`street-traffic.js`), headlights, dual-tone horn & `drivable-street-traffic` AI Skill | [Day 7](docs/drops/day-07.md) | [`day7`](https://github.com/ZeshenTian/freeblock/tree/day7) |
| **Day 8** | ✅ Live | Street coffee heist chaos director (`god-director.js`), 10-citizen cast (`town-cast.js`), 3D coffee props (`coffee-props.js`), 45° God View, Tabloid recap, offline Web Audio SFX (`town-sfx.js`) & `street-chaos-director` AI Skill | [Day 8](docs/drops/day-08.md) | [`day8`](https://github.com/ZeshenTian/freeblock/tree/day8) |
| **Day 9** | ✅ Live | World Studio v2 (4-theme seeded towns, 4 scales, orthogonal Time×Weather, 2D/3D storefront picker), **6 brand-new walk-in MIT shops** (9 total + `[F]` FX), Blender `tools/shop-craft/` pipeline & `vibe-world-generator` AI Skill | [Day 9](docs/drops/day-09.md) | [`day9`](https://github.com/ZeshenTian/freeblock/tree/day9) |
| **Day 10** | ✅ Live | World Studio 1.0 (`v0.4.0`): unified English signage, canvas tile/prop/zone editing, revisioned HTTP/SSE live sync, 9-shop streaming, autonomous shopper, labeled radar, indoor low-pass audio & standalone repo | [Day 10](docs/drops/day-10.md) | [`day10`](https://github.com/ZeshenTian/freeblock/tree/day10) |

<details>
<summary><strong>Chapter 2 · Living Citizens (Day 11 – 21)</strong> — click to expand</summary>

| Day | Status | What Drops | Details | Branch |
| --- | --- | --- | --- | --- |
| **Day 11** | ✅ | [Soul Studio](https://zeshentian.github.io/freeblock/?mode=studio&soul=1&lang=en) | [Day 11](docs/drops/day-11.md) | [day11](https://github.com/ZeshenTian/freeblock/tree/day11) |
| **Day 12** | 🔜 Coming Soon | Modular 3D Appearance Workbench (body morphs, modular wardrobe & color dyes) | — | — |
| **Day 13** | 🔜 Coming Soon | Full Character Studio (`v0.5`): Appearance + Soul + presets & randomizer | — | — |
| **Day 14** | 🔜 Coming Soon | In-world real-time 3D dressing camera & live street makeover | — | — |
| **Day 15** | 🔜 Coming Soon | 28-clip street locomotion & gesture library + layered blending & eye tracking | — | — |
| **Day 16** | 🔜 Coming Soon | Streaming sentence voice, barge-in interrupt & 52-blendshape lip-sync | — | — |
| **Day 17** | 🔜 Coming Soon | `<0.1s` street reflexes, anti-overlap 3D bubbles & full-body interaction demo | — | — |
| **Day 18** | 🔜 Coming Soon | 5-tier community relationship graph & anti-OOC personality guard | — | — |
| **Day 19** | 🔜 Coming Soon | Extensible social attributes & rules plugin contract *(flexible slot)* | — | — |
| **Day 20** | 🔜 Coming Soon | Social rules emergent showcase & replay *(flexible slot)* | — | — |
| **Day 21** | 🔜 Coming Soon | 14-citizen 60 FPS living community (`v0.7`) & full bilingual UI | — | — |

</details>

<details>
<summary><strong>Chapter 3 · Emergent Stories &amp; Live Director (Day 22 – 30)</strong> — Coming Soon 🔮</summary>

| Day | Status | What Drops | Details | Branch |
| --- | --- | --- | --- | --- |
| **Day 22 – 30** | 🔜 Coming Soon | Live world director, rumor propagation across citizens, multi-character memory chains, playable street scenarios & shareable world seeds (`Share Seed #42`) | — | — |

</details>

---

## License

[MIT License](LICENSE) for all original code, docs, skills, and 3D assets. Third-party open assets are credited in [ASSETS.md](ASSETS.md).
