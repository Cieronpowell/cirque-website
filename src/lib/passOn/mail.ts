import type { Payload } from 'payload'

import { raiseAlert } from '../alerts'
import { getTicketingSettings } from '../ticketing/settings'

/** Sends one of the waitlist's emails. Never throws: a failed email is raised with the team, and the answer is false. */
export async function sendPassOnEmail(
  payload: Payload,
  to: string,
  mail: { subject: string; html: string; text: string },
  /** What the team should do if it fails. */
  ifItFails: string,
): Promise<boolean> {
  try {
    const { supportEmail } = await getTicketingSettings(payload)
    await payload.sendEmail({ to, ...mail, ...(supportEmail ? { replyTo: supportEmail } : {}) })
    return true
  } catch (err) {
    payload.logger.error({ err, subject: mail.subject }, 'Waitlist email failed')
    await raiseAlert(payload, {
      kind: 'email',
      key: `waitlist-email:${to}:${mail.subject}`,
      title: `An email to ${to} failed: ${mail.subject}`,
      detail: ifItFails,
      err,
    })
    return false
  }
}
