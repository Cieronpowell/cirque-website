import 'server-only'
import { cookies } from 'next/headers'
import type { Payload } from 'payload'
import { cache } from 'react'

import { getClient } from '@/lib/data'
import { DEFAULT_DESIGN, isDesignKey, type DesignKey } from './list'
import { LESS_MOTION_COOKIE } from './lessMotion'
import type { Design } from './types'

/** Loaded only when shown, so a page never runs the code of a design that isn't live. */
const LOAD: Record<DesignKey, () => Promise<{ default: Design }>> = {
  basic: () => import('./basic'),
  'last-light': () => import('./last-light'),
  'house-lights': () => import('./house-lights'),
  'white-label': () => import('./white-label'),
  'burn-the-bill': () => import('./burn-the-bill'),
  'the-ring': () => import('./the-ring'),
  'whats-the-damage': () => import('./whats-the-damage'),
}

/**
 * The design picked in the admin. Never picked, or since removed from the code, is the basic site. So
 * is a database that can't answer: every page asks this, and none of them should fail over it.
 */
export async function pickedDesign(payload: Payload): Promise<DesignKey> {
  try {
    const { design } = await payload.findGlobal({ slug: 'homepage-design', depth: 0 })
    return isDesignKey(design) ? design : DEFAULT_DESIGN
  } catch (err) {
    payload.logger.error({ err, msg: 'Could not read the homepage design, so showing the basic site' })
    return DEFAULT_DESIGN
  }
}

/**
 * The design this visitor sees: the picked one, unless their device asks for less motion. They always
 * get the basic site. `picked` still says what is live. Asked by the layout and the page.
 */
export const designForVisitor = cache(async (): Promise<Design & { picked: DesignKey }> => {
  const [picked, jar] = await Promise.all([getClient().then(pickedDesign), cookies()])
  const shown = jar.get(LESS_MOTION_COOKIE)?.value === '1' ? DEFAULT_DESIGN : picked
  return { ...(await LOAD[shown]()).default, picked }
})
