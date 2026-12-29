import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'

const PORT = Number(process.env.PORT ?? 3000)

export default defineConfig({
  testDir: './tests/e2e',
  // These have their own server and settings: playwright.square.config.ts.
  testIgnore: 'square/**',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Tests share one database, so run them one at a time.
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }], ['json', { outputFile: 'e2e-results.json' }]] : 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  webServer: {
    // CI builds the Worker first (pnpm build:worker) and runs it in workerd, as on Cloudflare.
    // Locally the dev server is reused.
    command: process.env.CI ? `pnpm preview:test --port ${PORT}` : 'pnpm dev',
    reuseExistingServer: !process.env.CI,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
  },
})
