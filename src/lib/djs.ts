/** The music and social links a DJ profile can have, in the order they're shown. */
export const DJ_LINKS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'soundcloud', label: 'SoundCloud' },
  { key: 'spotify', label: 'Spotify' },
  { key: 'mixcloud', label: 'Mixcloud' },
  { key: 'residentAdvisor', label: 'Resident Advisor' },
  { key: 'website', label: 'Website' },
] as const

export type DJLinkKey = (typeof DJ_LINKS)[number]['key']
type Links = Partial<Record<DJLinkKey, string | null>> | null | undefined

/** The links a DJ has filled in, in display order, skipping blanks. */
export function djLinks(links: Links) {
  return DJ_LINKS.filter(({ key }) => links?.[key]?.trim()).map(({ key, label }) => ({
    key,
    label,
    url: links![key]!.trim(),
  }))
}

type Sortable = { name: string; resident?: boolean | null }

/** Residents first, then A to Z, ignoring case and a leading "DJ ". */
export function sortDJs<T extends Sortable>(djs: T[]): T[] {
  const key = (n: string) => n.replace(/^dj\s+/i, '').toLocaleLowerCase('en')
  return [...djs].sort(
    (a, b) => Number(!!b.resident) - Number(!!a.resident) || key(a.name).localeCompare(key(b.name), 'en'),
  )
}

/** Keeps only populated DJ documents from a relationship field (drops bare ids and nulls). */
export function populated<T extends object>(value: (number | T | null | undefined)[] | null | undefined): T[] {
  return (value ?? []).filter((v): v is T => typeof v === 'object' && v !== null)
}
