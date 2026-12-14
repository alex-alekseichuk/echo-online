import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests keep the project's `*_unit.js` naming convention.
    include: ['test/**/*_unit.js'],
    // Expose describe/it/before/expect as globals so CJS test files need no imports.
    globals: true,
  },
});
