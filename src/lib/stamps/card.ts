/** How many stamps fill a card when nobody has chosen. */
export const DEFAULT_CARD_SIZE = 5
export const MIN_CARD_SIZE = 2
export const MAX_CARD_SIZE = 20

/** One night someone came to. */
export type Stamp = {
  eventId: number
  title: string
  date: string
  /** Null when the event has no public page to link to. */
  slug: string | null
  /** The first ticket scanned for them that night, which is the one that put the stamp on. */
  ticketId: number
}

/** Splits stamps, oldest first, over cards that hold `size` each. Someone new gets one empty card. */
export function cardsOf<T>(stamps: T[], size: number): T[][] {
  const cards: T[][] = []
  for (let i = 0; i < stamps.length; i += size) cards.push(stamps.slice(i, i + size))
  return cards.length ? cards : [[]]
}

/** The number of the card this ticket's scan filled (1 is their first), or null when it didn't fill one. */
export function filledCard(stamps: Array<Pick<Stamp, 'ticketId'>>, ticketId: number, size: number) {
  const n = stamps.findIndex((s) => s.ticketId === ticketId) + 1
  return n > 0 && n % size === 0 ? n / size : null
}
