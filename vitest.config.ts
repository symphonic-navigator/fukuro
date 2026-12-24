import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['packages/*/test/**/*.test.ts', 'assets/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'] },
})
