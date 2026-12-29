import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** WCAG 2.2 A and AA, plus axe's page structure checks (headings, landmarks). */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

/**
 * Fails with a readable list when the page has accessibility problems axe can find. `within` limits
 * the check to one part, for admin screens where the rest is Payload's own interface. `asIs` leaves the
 * device's motion setting alone, for homepage designs: asking for less motion swaps in the basic site.
 */
export async function expectAccessible(page: Page, where: string, { within, asIs }: { within?: string; asIs?: boolean } = {}) {
  // Bulbs, curtains and fades change colours mid-check, so hold everything still.
  if (!asIs) await page.emulateMedia({ reducedMotion: 'reduce' })
  let axe = new AxeBuilder({ page }).withTags(TAGS)
  if (within) {
    await page.locator(within).first().waitFor()
    axe = axe.include(within)
  }
  const { violations } = await axe.analyze()
  const problems = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} (${n.any[0]?.message ?? v.help})`))
  expect.soft(problems, where).toEqual([])
}
