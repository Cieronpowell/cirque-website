import type { Page } from '@playwright/test'
import { getPayload } from 'payload'

import type { DesignKey } from '../../src/designs/list'
import config from '../../src/payload.config.js'

/** Puts a homepage design live. Put 'basic' back afterwards. */
export async function pickDesign(design: DesignKey) {
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'homepage-design', data: { design } })
}

/**
 * Presses "Pause motion" before the page loads, so a slow test machine draws a handful of frames.
 * The reduced motion setting can't be used for that: it shows the basic site instead of the design.
 */
export const pauseMotion = (page: Page) => page.addInitScript(() => localStorage.setItem('cirque-motion', 'paused'))
