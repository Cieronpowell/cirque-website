import type { ComponentType } from 'react'

/** What a design can change. Only the homepage is required. */
export type Design = {
  Home: ComponentType
  /** Sits behind every page and stays put while pages change. */
  Backdrop?: ComponentType
}
