import type { ComponentType } from 'react'

import type { Event } from '@/payload-types'

/** What a design can change. Only the homepage is required. */
export type Design = {
  Home: ComponentType
  /** Sits behind every page and stays put while pages change. */
  Backdrop?: ComponentType
  /** Comes after the footer on every page. */
  Deck?: ComponentType
  /** Replaces the top of an event's page. `onSale` is true while that page sells tickets or links to them. */
  EventHero?: ComponentType<{ event: Event; onSale: boolean }>
}
