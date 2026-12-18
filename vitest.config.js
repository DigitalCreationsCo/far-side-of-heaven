import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^three\/addons\/(.+)$/, replacement: `${root}vendor/three/addons/$1` },
      { find: /^three$/, replacement: `${root}vendor/three/three.module.js` },
    ],
  },
  test: {
    include: ['tests/**/*.test.js'],
    coverage: {
      include: [
        'src/gameplay.js', 'src/atlas.js', 'src/boundaries.js', 'src/config.js', 'src/tuning.js', 'src/streaming.js', 'src/compositor.js', 'src/celestial-coverage.js', 'src/depth-coverage.js', 'src/transitions.js',
        'worlds/frozen-battle/visibility.js', 'worlds/frozen-battle/fire-sampling.js', 'worlds/frozen-battle/pipeline-local.js',
        'worlds/lanternfall/formations.js', 'src/index-instances.js', 'src/instance-clusters.js', 'src/local-lights.js', 'worlds/seijaku/shadow-batches.js', 'worlds/seijaku/architecture.js',
        'src/assets.js', 'src/resources.js', 'src/warmup.js', 'src/ground.js',
        'src/worlds.js', 'src/shared-renderer.js', 'src/host-context.js', 'src/performance.js',
        'src/metrics.js', 'src/performance-hud.js', 'src/hud.js', 'src/player.js', 'scripts/check-worlds.mjs',
      ],
      reporter: ['text'],
    },
  },
});
