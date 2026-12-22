import Link from 'next/link'

import type { Contact } from '@/payload-types'
import { newContactHref, telHref, type LinkedCollection } from '@/lib/admin/contactDetails'

/** Contacts on a venue's or DJ's Overview tab: who to call, one tap away. */
export function ContactsCard({ contacts, collection, id }: { contacts: Contact[]; collection: LinkedCollection; id: number }) {
  return (
    <section className="cirque-card" aria-labelledby="linked-contacts" data-testid="contacts-card">
      <h2 id="linked-contacts">Contacts</h2>
      {contacts.length === 0 ? (
        <p className="cirque-muted">Nobody yet.</p>
      ) : (
        <ul className="cirque-contacts">
          {contacts.map((c) => {
            const tel = telHref(c.phone)
            const about = [c.role, c.company].filter(Boolean).join(', ')
            return (
              <li key={c.id}>
                <Link href={`/admin/collections/contacts/${c.id}`}>{c.name}</Link>
                {about && <span className="cirque-muted">{about}</span>}
                {c.phone && (tel ? <a href={tel}>{c.phone}</a> : <span>{c.phone}</span>)}
                {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
              </li>
            )
          })}
        </ul>
      )}
      <Link href={newContactHref(collection, id)}>+ Add a contact</Link>
      <p className="cirque-muted">Only admins see these.</p>
    </section>
  )
}
