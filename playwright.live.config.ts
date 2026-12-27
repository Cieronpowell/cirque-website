import { defineConfig, devices } from '@playwright/test'

/**
 * Checks on a site that is already running (docs/live-checks.md). They change nothing, except
 * purchase.live.spec.ts, which buys a test ticket on the dev site.
 */
export default defineConfig({
  testDir: './tests/live',
  testMatch: '**/*.live.spec.ts',
  forbidOnly: !!process.env.CI,
  // The internet hiccups, and a new version takes a moment to reach everywhere.
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // No traces or HTML report: they can hold the Cloudflare Access key, and anyone can download them.
  use: { ...devices['Desktop Chrome'], channel: 'chromium', baseURL: process.env.LIVE_URL, screenshot: 'only-on-failure' },
})
