# Strada derived assets

Files in this directory are adapter-owned packaging derivatives of the pinned MIT Strada source
(`2b7710444ad44028f7c896d8e9ce86f0b7cb0c6a`). They are not upstream byte files.

- `surface/*.webp` are visually reviewed half-resolution WebP texture derivatives, regenerated from
  the pinned upstream panoramas/material atlases at WebP quality 80 (`cwebp -m 6`).
- `models/bridges-first.bin.gz` contains only the four survey blocks for the first viaduct
  (stations 712–1032), extracted without requantization from the pinned upstream `bridges.bin` and
  gzip-compressed. The walking plot never reaches the later ten viaducts, so their survey blocks are
  not redistributed here.
- `models/pass.bin.gz` is the complete upstream habitat survey, gzip-compressed losslessly. The
  adapter inflates it once at load before the normal upstream parser reads the same bytes.

The uncompressed lake and headland surveys (`lago.bin`, `promontorio.bin`), ridge survey
(`crinale.bin`), forest-floor/wind binary data, source code, license and attribution remain under
`../upstream/`. Binary size reductions are packaging changes only; no geometry, survey values or
texture pixels are procedurally regenerated at runtime.
