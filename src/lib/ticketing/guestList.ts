/** Guest list rules and the paste-a-list parser. No database here, so forms can use it too. */

export const MAX_PLUS_ONES = 20
/** Each guest is saved on its own, and a Worker request can only make so many database calls. */
export const MAX_GUESTS_PER_ADD = 100
const MAX_NAME = 100
const MAX_NOTE = 200

type Party = { plusOnes?: number | null; arrived?: number | null }

/** Everyone on one entry: the guest and who they can bring. */
export const partySize = (g: Party) => 1 + (g.plusOnes ?? 0)

/** What door staff see for one guest list entry. */
export type DoorGuest = { id: string; name: string; note: string; size: number; arrived: number }

export type NewGuest = { name: string; plusOnes: number; note?: string }

const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Reads a pasted list, one guest per line: "Sam Lee", "Sam Lee +2", "Sam Lee +2, with DJ Nova".
 * Repeated names, and names in `existing`, are skipped rather than added twice.
 */
export function parseGuestLines(
  text: string,
  existing: string[] = [],
): { guests: NewGuest[]; skipped: string[]; errors: string[] } {
  const seen = new Set(existing.map(nameKey))
  const guests: NewGuest[] = []
  const skipped: string[] = []
  const errors: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/\s+/g, ' ')
    if (!line) continue
    const comma = line.indexOf(',')
    const who = comma === -1 ? line : line.slice(0, comma).trim()
    const note = comma === -1 ? '' : line.slice(comma + 1).trim()
    const plus = /^(.*?)\s*\+\s*(\d+)$/.exec(who)
    const name = (plus ? plus[1] : who).trim()
    const plusOnes = plus ? Number(plus[2]) : 0
    if (!name) errors.push(`"${line}" has no name.`)
    else if (name.length > MAX_NAME) errors.push(`"${name.slice(0, 30)}…" is too long for a name.`)
    else if (plusOnes > MAX_PLUS_ONES) errors.push(`${name}: the most a guest can bring is ${MAX_PLUS_ONES}.`)
    else if (note.length > MAX_NOTE) errors.push(`${name}: the note is too long.`)
    else if (seen.has(nameKey(name))) skipped.push(name)
    else {
      seen.add(nameKey(name))
      guests.push({ name, plusOnes, ...(note ? { note } : {}) })
    }
  }
  if (guests.length > MAX_GUESTS_PER_ADD) errors.push(`Add up to ${MAX_GUESTS_PER_ADD} guests at a time.`)
  return { guests, skipped, errors }
}

export type GuestTotals = { entries: number; people: number; arrived: number }

/** People (not entries) expected and in, so "+2" counts as three. */
export const guestTotals = (guests: Party[]): GuestTotals => ({
  entries: guests.length,
  people: guests.reduce((n, g) => n + partySize(g), 0),
  arrived: guests.reduce((n, g) => n + (g.arrived ?? 0), 0),
})

const wholeFrom0 = (v: unknown) => Number.isInteger(v) && (v as number) >= 0

export function validatePlusOnes(value: unknown): true | string {
  if (value == null) return true
  return wholeFrom0(value) && (value as number) <= MAX_PLUS_ONES ? true : `Use a whole number from 0 to ${MAX_PLUS_ONES}.`
}

export function validateArrived(value: unknown, { siblingData }: { siblingData?: unknown } = {}): true | string {
  if (value == null) return true
  if (!wholeFrom0(value)) return 'Use a whole number, 0 or more.'
  const size = partySize((siblingData ?? {}) as Party)
  return (value as number) <= size ? true : `Only ${size} on this entry.`
}
