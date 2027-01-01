import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Route files import through `~/`, as in vite.config.ts.
  resolve: { alias: { '~': new URL('./src', import.meta.url).pathname } },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts', 'tests/**/*.test.ts'],
    hookTimeout: 60000,
    testTimeout: 60000,
    // One test file at a time. Four files under scripts/ drive wrangler
    // against the same local D1 (SQLite) file; run side by side they fail
    // with SQLITE_BUSY "database is locked" and race on `migrations apply`.
    // The unit files take a few seconds in total, so this costs little.
    fileParallelism: false,
  },
})
