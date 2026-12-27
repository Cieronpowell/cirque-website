import { defineConfig, devices } from '@playwright/test'

import base from './playwright.config'
import { SITE, siteEnv, SITE_PORT, STAND_IN } from './tests/helpers/standIn/settings'

/**
 * Checkout journeys against a stand-in Square: the site's real Square code, card form and webhooks,
 * with no real Square and no money. Needs the built Worker (pnpm build:worker) and a migrated
 * local database, like the main e2e tests. Run with pnpm test:e2e:square.
 */
const vars = Object.entries(siteEnv).map(([name, value]) => `--var ${name}:${value}`)

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: 'square/**/*.e2e.spec.ts',
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report-square' }], ['json', { outputFile: 'e2e-square-results.json' }]]
    : 'list',
  use: { ...base.use, baseURL: SITE },
  // Most fans buy on an iPhone, so the same journeys run in Safari's engine too.
  projects: [...base.projects!, { name: 'webkit', use: { ...devices['iPhone 15'] } }],
  webServer: [
    { command: 'pnpm exec tsx tests/helpers/standIn/server.ts', url: `${STAND_IN}/test/ready`, reuseExistingServer: !process.env.CI },
    {
      command: `pnpm preview:test --port ${SITE_PORT} ${vars.join(' ')}`,
      url: SITE,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
