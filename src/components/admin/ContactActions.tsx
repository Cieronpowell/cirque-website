import type { Contact } from '@/payload-types'
import { telHref } from '@/lib/admin/contactDetails'
import { validateUrl } from '@/lib/validators'

/** Call, email and website buttons for whichever details a contact has. */
export function ContactActions({ contact }: { contact: Partial<Pick<Contact, 'phone' | 'email' | 'website'>> }) {
  const { phone, email, website } = contact
  const tel = telHref(phone)
  const site = website && validateUrl(website) === true ? website : null
  if (!tel && !email && !site) return null
  return (
    <div className="cirque-overview__actions">
      {tel && (
        <a className="cirque-button" href={tel}>
          Call {phone}
        </a>
      )}
      {email && (
        <a className="cirque-button cirque-button--ghost" href={`mailto:${email}`}>
          Email {email}
        </a>
      )}
      {site && (
        <a className="cirque-button cirque-button--ghost" href={site} target="_blank" rel="noreferrer">
          Website
        </a>
      )}
    </div>
  )
}
