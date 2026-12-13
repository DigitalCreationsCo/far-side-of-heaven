# Atmospheric exterior

`renderAir(cues, { sampleRate: 48000, duration: 48 })` synchronously returns stereo `{ left, right }` Float32Arrays. Pass the complete Film cue array. The two cloud crossings frame the storm and the second climb. The burn near 20 seconds ends the water pass, and `contrailEnd` determines the last pressure decay. Source tags keep vacuum and hull cues out of the exterior channel.

Each pressure band has a seeded noise source and three scales of turbulent modulation. The four continuous bands carry the changing wind through entry, low flight and ascent. Shorter events add two-front transonic pressure waves, rolling thunder, individual damped droplet impacts on glass, reflected whitecap noise, directional spray and a two-stage sea-stack fireball. The stereo return includes short canopy reflections, a 32 Hz high-pass and a four-pole low-pass at 1870 Hz. The mix bus handles final gain and limiting.

Run `node src/sound/air/check.mjs` from the project root to compare repeated renders, verify silence, mute each air cue individually to check its first changed sample and recreate `air-spectrogram.png`. Only the QA plot needs Python with NumPy, SciPy and Matplotlib. Runtime synthesis uses ordinary JavaScript.
