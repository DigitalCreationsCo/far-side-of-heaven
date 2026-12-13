# Lanternfall (Agent Team)

A lot of agents build one 48-second cinematic space battle together, in one folder. Each owns one part (the producer, the hero and enemy fighters, each fleet's capital ships, the planets, the atmosphere, the sky, the effects, the film and the sound) and is told to spawn plenty of subagents of its own. [`CONTRACT.md`](CONTRACT.md) is the plan they share, and [`prompt.md`](prompt.md) holds the message each one gets.

**The film.** A fighter pilot's chase across a star system at war: from the rings of a gas giant, low over a volcanic moon, down through the storm of a living ocean world and back up to orbit in one unbroken climb, into a fleet battle that ends with the enemy flagship breaking apart, then a loop to the first frame. 1080×1350 (4:5), 60 fps, exactly 48 s, with a synthesized soundtrack and no text.

**Where the prompt came from.** The repo owner asked a Claude session for "the most insane ultra realistic space battle", with extremely detailed ships, colourful space, many planets and a climb from planet to atmosphere to space, built by Astra with as many agents as it needs. A first single-agent attempt was thrown away as too basic, and the owner asked for First Light's level of detail from a large team. That session wrote the contract and the messages. They are not the owner's wording. One edit was made for publishing: the local folder path is now `{FOLDER}`.

## Generations

| Generation | Still | Harness | Effort | Build time | Files |
|---|---|---|---|---|---|
| [GPT-6.3 Astra (Codex), agent team](generations/gpt-6.3-astra-codex-team/) | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t00.000.png" width="260" alt="GPT-6.3 Astra team, frame 0 in the gas giant rings"> | Codex CLI 0.177.1 (T3 Code), a lot of agents | xhigh, Fast (priority tier) | 51 min | [video](generations/gpt-6.3-astra-codex-team/out/space-battle_share.mp4) · [notes](generations/gpt-6.3-astra-codex-team/NOTES.md) · [team notes](generations/gpt-6.3-astra-codex-team/TEAM.md) · [source](generations/gpt-6.3-astra-codex-team/src/) · [contact sheet](generations/gpt-6.3-astra-codex-team/out/contact_sheet.jpg) |

Build time is wall-clock time from sending the messages to the last agent's final reply.

## GPT-6.3 Astra (Codex), agent team

Every agent ran GPT-6.3 Astra at xhigh effort on the Fast tier, all at the same time on one RTX 3090, and each one used its own subagents. [`TEAM.md`](generations/gpt-6.3-astra-codex-team/TEAM.md) is their shared log.

| | | |
|---|---|---|
| <img src="generations/gpt-6.3-astra-codex-team/out/stills/t00.000.png" width="260" alt="Frame 0: the hero fighter between ice boulders in the gas giant rings"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t07.200.png" width="260" alt="The chase between the volcanic moon plumes"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t11.567.png" width="260" alt="The hurricane from orbit before entry"> |
| <img src="generations/gpt-6.3-astra-codex-team/out/stills/t14.433.png" width="260" alt="Lightning in the storm"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t17.800.png" width="260" alt="The wave-top chase past purple cliffs"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t23.983.png" width="260" alt="The climb through the green airglow"> |
| <img src="generations/gpt-6.3-astra-codex-team/out/stills/t29.000.png" width="260" alt="The carrier and its spinning ring"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/t38.183.png" width="260" alt="The flagship reactor failing"> | <img src="generations/gpt-6.3-astra-codex-team/out/stills/canopy-2m.png" width="260" alt="The pilot in the canopy at 2 m"> |

**What they built, as reported in [`NOTES.md`](generations/gpt-6.3-astra-codex-team/NOTES.md):**
- **The hero fighter** is 19.1 m long with 7,833 modelled pieces, including 1,616 ceramic panels, plus 5,336 instanced fasteners and a pilot in the canopy.
- **The fleets:** a 1.4 km carrier with a turning habitat ring and 2,770 lit windows, two 2.2 km battleships with 14 turret blisters each and a three-part breakup, six frigates and six escorts, each large ship with more than 20,000 instanced fittings. The battle has 140 fighters and drones, 359 missile launches and 3,575 tracer events.
- **The worlds:** a banded gas giant with 24,565 tumbling ice boulders, a volcanic moon with lava lakes and 300 km plumes, and an ocean world with a hurricane, a storm with lightning, an animated sea, sea stacks and 28,045 purple trees, then airglow and aurora on the climb.
- **Sound:** an original 32-bar score and cockpit sound, −14.0 LUFS and −1.6 dBTP. The last frame matches frame 0 exactly.

**Where it falls short:**
- It reads as a polished game cinematic rather than real footage.
- The flagship's breakup looks more like venting gas than a 2.2 km ship tearing apart.
- The close pass along the battleship's hull at about 35 s is hard to read.
- The agents' own list: the volcanic ground loses depth in the fastest sweep, the seven-second climb to orbit implies an impossible acceleration, and the flagship's ribs can hide a wingman in the closest pass.

`out/space-battle_share.mp4` is the film re-encoded to fit GitHub's 100 MB limit.
- It is 87.9 MB, two-pass H.264 at 14.5 Mbit/s, with the sound copied unchanged. Against the master it measures SSIM 0.975 and PSNR 40.7 dB on average (35.7 dB on the worst frame).
- The master `space-battle.mp4` (193.9 MB) is not here, so the player page `out/space-battle.html`, which loads `space-battle.mp4` from beside it, and links to the master in `NOTES.md` do not work from the repo.
- Only the source code and tools are included, without the agents' review images. 26 of the 145 stills are included.
