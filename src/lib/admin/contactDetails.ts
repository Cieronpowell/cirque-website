/** What a contact is to the Cirque. The first three also have their own pages in the admin. */
export const CONTACT_KINDS = [
  { value: 'venue', label: 'Venue', plural: 'Venues' },
  { value: 'dj', label: 'DJ', plural: 'DJs' },
  { value: 'team', label: 'Team', plural: 'Team' },
  { value: 'production', label: 'Production company', plural: 'Production' },
  { value: 'supplier', label: 'Supplier', plural: 'Suppliers' },
  { value: 'agent', label: 'Agent or promoter', plural: 'Agents & promoters' },
  { value: 'media', label: 'Photo, video or press', plural: 'Photo, video & press' },
  { value: 'other', label: 'Other', plural: 'Other' },
] as const

export type ContactKind = (typeof CONTACT_KINDS)[number]['value']

/**
 * The fields that link a contact to other records: where each one points, and the kind of contact
 * and address-bar name (?venue=4) that go with it.
 */
export const CONTACT_LINKS = [
  { field: 'venues', collection: 'venues', kind: 'venue', param: 'venue', page: '/overview' },
  { field: 'djs', collection: 'djs', kind: 'dj', param: 'dj', page: '/overview' },
  { field: 'teamMembers', collection: 'team-members', kind: 'team', param: 'team', page: '' },
] as const

type Link = (typeof CONTACT_LINKS)[number]
export type LinkedCollection = Link['collection']

export type LinkedFields = Partial<Record<Link['field'], unknown>>

const hasAny = (value: unknown) => Array.isArray(value) && value.length > 0

/** The kind to use when nobody picked one: whatever it is linked to, or Other. */
export function kindFromLinks(data: LinkedFields): ContactKind {
  return CONTACT_LINKS.find((l) => hasAny(data[l.field]))?.kind ?? 'other'
}

/** Record ids from a relationship value, whether or not the records were loaded with it. */
export function linkedIds(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return value
    .map((v) => Number(typeof v === 'object' && v ? (v as { id: unknown }).id : v))
    .filter((id) => Number.isInteger(id) && id > 0)
}

/** A tel: link, or null when the text has no usable number. Keeps a leading + and any extension. */
export function telHref(phone: string | null | undefined): string | null {
  if (!phone) return null
  const [main, ext] = phone.split(/\s*(?:ext\.?|x)\s*(?=\d+\s*$)/i)
  const digits = main.replace(/\D/g, '')
  if (digits.length < 3) return null
  return `tel:${main.trim().startsWith('+') ? '+' : ''}${digits}${ext ? `;ext=${ext.trim()}` : ''}`
}

/** Where "Add a contact" on a venue, DJ or team member goes: a new contact already linked to it. */
export function newContactHref(collection: LinkedCollection, id: number) {
  const { param } = CONTACT_LINKS.find((l) => l.collection === collection)!
  return `/admin/collections/contacts/create?${param}=${id}`
}

/** The record to link a new contact to, from ?venue=4 in the address bar. */
export function linkFromQuery(query: unknown, param: Link['param']): number[] {
  const id = Number((query as Record<string, unknown> | null | undefined)?.[param])
  return Number.isInteger(id) && id > 0 ? [id] : []
}
