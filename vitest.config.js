import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    coverage: { include: ['src/atlas.js', 'src/shared-renderer.js', 'src/host-context.js', 'scripts/check-worlds.mjs'], reporter: ['text'] },
  },
});
