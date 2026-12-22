import type { Payload, PayloadRequest } from 'payload'

import type { Contact } from '../../payload-types'
import { CONTACT_KINDS, CONTACT_LINKS, linkedIds, type LinkedCollection, type LinkedFields } from './contactDetails'
import { canUseContacts } from './contactsAccess'

export type RelatedPage = { key: string; name: string; kind: string; href: string }

/** The venues, DJs and team members a contact is linked to, with where to find each in the admin. */
export async function loadRelatedPages(payload: Payload, contact: LinkedFields): Promise<RelatedPage[]> {
  const groups = await Promise.all(
    CONTACT_LINKS.map(async ({ field, collection, kind, page }) => {
      // D1 allows 100 bound values per query; nobody needs more links than this in one place.
      const ids = linkedIds(contact[field]).slice(0, 50)
      if (!ids.length) return []
      const { docs } = await payload.find({
        collection,
        where: { id: { in: ids } },
        pagination: false,
        depth: 0,
        joins: false,
        select: { name: true },
        overrideAccess: true,
      })
      const label = CONTACT_KINDS.find((k) => k.value === kind)!.label
      return docs.map((d) => ({
        key: `${collection}-${d.id}`,
        name: d.name,
        kind: label,
        href: `/admin/collections/${collection}/${d.id}${page}`,
      }))
    }),
  )
  return groups.flat()
}

/**
 * Contacts linked to a venue, DJ or team member, by name. Null when this person can't see contacts
 * (or the feature is off), so the page can leave the whole section out.
 */
export async function loadContactsFor(req: PayloadRequest, collection: LinkedCollection, id: number): Promise<Contact[] | null> {
  if (!(await canUseContacts(req))) return null
  const { field } = CONTACT_LINKS.find((l) => l.collection === collection)!
  const { docs } = await req.payload.find({
    collection: 'contacts',
    where: { [field]: { in: [id] } },
    sort: 'name',
    pagination: false,
    depth: 0,
    req,
    overrideAccess: false,
    user: req.user,
  })
  return docs
}
