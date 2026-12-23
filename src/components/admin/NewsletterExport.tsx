import type { Payload } from 'payload'

import { isFeatureOn } from '@/lib/featureFlags'
import { isAdminUser } from '@/lib/ticketing/access'

/** Above the Signups list: download the mailing list, and the people who have left it. */
export async function NewsletterExport({ payload, user }: { payload: Payload; user?: { role?: string | null } | null }) {
  if (!isAdminUser(user) || !(await isFeatureOn(payload, 'newsletterExport'))) return null
  return (
    <div className="cirque-bulk-link">
      <a className="cirque-button" href="/api/newsletter/subscribed.csv" download>
        Download the mailing list
      </a>
      <a className="cirque-button cirque-button--ghost" href="/api/newsletter/unsubscribed.csv" download>
        Download who unsubscribed
      </a>
      <span className="cirque-muted">
        Each person on the mailing list has their own unsubscribe link. Put it in every newsletter you send them, and
        download a fresh list each time.
      </span>
    </div>
  )
}
