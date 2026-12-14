# FreeBlock Asset Attribution & License Manifest / 资产来源与许可清单

> Stage: `world-studio-v2` (9 Walk-In Boutique Shops) · Asset Tier: `mit-world + open-npc-guide`

This release contains **100% original MIT code and architectural world assets** (1 base street + 9 walk-in boutique shops), plus a single open-licensed human guide citizen and motion library for Auto-Nav live guiding.

## Original 3D Architectural World Modules (`MIT`) / 原创 3D 街区与室内资产

All 10 architectural `.glb` modules and `street-slots.json` below are **100% original works** created for FreeBlock in Blender and released under the permissive **[MIT License](LICENSE)**.

| File Path | Bytes | Size (MiB) | Compression | Coordinate Origin | License |
| --- | ---: | ---: | --- | --- | --- |
| `public/worlds/assets/mercer/mod_base_street.glb` | `8,209,188` | `7.83 MB` | Meshopt + WebP PBR | World `[0, 0, 0]`, sidewalk `Y = 0.0 m`, road `-0.16 m` | MIT |
| `public/worlds/assets/mercer/mod_convenience_store.glb` | `3,469,300` | `3.31 MB` | Meshopt + WebP PBR | Front doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` interior) | MIT |
| `public/worlds/assets/mercer/mod_bank_lobby.glb` | `2,209,456` | `2.11 MB` | Meshopt + WebP PBR | Bronze double-door threshold `[0, 0, 0]` (`+Z` street, `-Z` lobby) | MIT |
| `public/worlds/assets/mercer/mod_afterglow_bar.glb` | `3,547,152` | `3.38 MB` | Meshopt + WebP PBR | Recessed brick doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` bar) | MIT |
| `public/worlds/assets/shops/mod_corner_cafe.glb` | `2,425,064` | `2.31 MB` | Meshopt + WebP PBR | Front doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` cafe, `8.5×8.0×3.6m`) | MIT |
| `public/worlds/assets/shops/mod_ramen_shop.glb` | `1,972,164` | `1.88 MB` | Meshopt + WebP PBR | Open noren doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` shop, `8.0×7.5×3.4m`) | MIT |
| `public/worlds/assets/shops/mod_retro_arcade.glb` | `2,425,012` | `2.31 MB` | Meshopt + WebP PBR | Marquee doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` arcade, `9.0×8.5×3.6m`) | MIT |
| `public/worlds/assets/shops/mod_laundromat.glb` | `2,073,416` | `1.98 MB` | Meshopt + WebP PBR | Storefront doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` shop, `8.5×8.0×3.5m`) | MIT |
| `public/worlds/assets/shops/mod_barber_shop.glb` | `2,008,612` | `1.92 MB` | Meshopt + WebP PBR | Storefront doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` shop, `8.0×7.5×3.5m`) | MIT |
| `public/worlds/assets/shops/mod_antique_shop.glb` | `2,804,304` | `2.67 MB` | Meshopt + WebP PBR | Storefront doorway threshold `[0, 0, 0]` (`+Z` street, `-Z` shop, `8.5×8.5×3.8m`) | MIT |
| `public/worlds/assets/mercer/street-slots.json` | `5,345` | `0.01 MB` | UTF-8 JSON | Right-handed glTF 2.0 (`+Y` up, `1 unit = 1 meter`) | MIT |
| **Total World Payload** | **`31,149,013`** | **`29.71 MB`** | — | — | **MIT** |

## Open-Licensed Guide NPC & Locomotion Library (`CC0` / `CC BY` / `CMU`) / 街区向导角色与动作库

| File Path | Size | Upstream Sources & Licenses |
| --- | ---: | --- |
| `public/worlds/assets/mercer/npc/office.glb` | `3.30 MB` | MakeHuman System Assets & Hair (`CC0`), Margaret Toigo `toigo_male_suit_3` (`CC0`), Elvaerwyn `elvs_male_trouser` (`CC BY`), reyshapes `Briefcase` (`CC0`) |
| `public/worlds/assets/mercer/npc/street-mocap.glb` | `1.20 MB` | Quaternius Universal Animation Library 1 & 2 (`CC0 1.0`), CMU Graphics Lab Motion Capture Database (embedded use permitted; funded by NSF EIA-0196217), Ian Mason 100STYLE (`CC BY 4.0`) |

## Day 11 · Soul Studio

- ciw-sdk 2baa356, MIT © 2026 Marble Characters contributors ([notice](public/soul/CIW-LICENSE.txt)). Adapted public/character-studio (HTML, panels, language, icons, stage, styles and controller) for local cards and relative paths. Selected client/npc/outer Foundry runtime modules, removed legacy models and wardrobe editing. Geist is unchanged ([OFL](public/soul/GEIST-LICENSE.txt)).
- [Asset hashes](scripts/soul-assets.json) pin the existing FreeBlock world set at 2721dd6 and the following CC0 additions under public/soul. Paths under modules and environment map unchanged to client/npc/outer/foundry-assets. Catalog metadata trimmed to four looks. Models were fitted, rigged, textured and compressed by Foundry. Audited against SDK ASSETS and Foundry ASSET_LICENSES and WARDROBE_SOURCES.
- Both bodies, skin, wind-shell (cropped casualsuit05), crew-cut, low-pony, street-bob, long-layers and sneakers/leather/canvas shoes (05/04/06) use [MakeHuman System Assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), [Hair Editor](https://static.makehumancommunity.org/assets/assetpacks/haireditor.html) and Mika Suominen’s [Faceunits 01](https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html).
- Margaret Toigo’s [suit](https://static.makehumancommunity.org/assets/assetpacks/suits01.html) cropped to blazer, [knit and tee](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html) for knitted-top and shop-apron with system worksuit01, shortened [A-line skirt](https://static.makehumancommunity.org/assets/assetpacks/skirts01.html), Cortu’s [cargo pants](https://static.makehumancommunity.org/assets/assetpacks/pants01.html).
- Scaled and attached [Backpack by Quaternius](https://poly.pizza/m/2g9Jm7kvIU) and [Smartphone by smallbigsquare](https://poly.pizza/m/4DRZmTs3jq). [Studio Small 09 HDR by Poly Haven](https://polyhaven.com/a/studio_small_09).
- Three.js r180 distributes [Basis Universal](https://github.com/BinomialLLC/basis_universal) by Binomial, copied unchanged at build time under [Apache 2.0](public/soul/BASIS-LICENSE.txt).

The MIT adaptation also covers the JSON portions of SDK server/npc/characters (cards, portable, lorebook, context), character-core, template/personality/contracts, studio routes and model routing. Street behavior adapts character-autonomy, autonomy, ambient-life, street-reflex and seat/street gesture actions to FreeBlock navigation and interaction receipts. No private event packs, remote model URLs from cards, new motion packs or model weights are included.
