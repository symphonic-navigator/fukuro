import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Whole fights and landscapes take their time on a busy machine.
    testTimeout: 20_000, include: ['packages/*/test/**/*.test.ts', 'assets/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'] },
})
