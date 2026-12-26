import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/int/**/*.int.spec.ts'],
    // Integration tests share one SQLite file, so run files one at a time.
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 30_000,
    // `pnpm test:coverage`: every source file counts, tested or not. E2E tests aren't measured, so pages show as 0%.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/migrations/**', 'src/payload-types.ts', 'src/app/?payload?/**'],
      reporter: ['text-summary', 'html', 'json-summary'],
    },
  },
})
