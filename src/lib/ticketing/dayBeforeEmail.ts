import { formatEventDateTime, formatEventTime } from '../format'
import { emailPage, esc, orderPageUrl, ticketBoxes } from './email'

export type DayBeforeEmailInput = {
  siteUrl: string
  accessToken: string
  buyerName: string
  event: { title: string; date: string; venue?: string | null; address?: string | null; city?: string | null; mapUrl?: string | null }
  tickets: Array<{ code: string; tierName: string }>
  supportEmail?: string | null
  appleWallet?: boolean
}

/** Sent the day before: when doors open, where to go, and the tickets again so nobody has to dig for them. */
export function dayBeforeEmail(input: DayBeforeEmailInput) {
  const { event } = input
  const doors = `Doors ${formatEventTime(event.date)}`
  const when = formatEventDateTime(event.date)
  const address = [event.address, event.city].map((s) => s?.trim()).filter(Boolean).join(', ')
  const link = orderPageUrl(input.siteUrl, input.accessToken)
  const id = 'Many of our nights are 19+, so bring government photo ID.'
  const count = input.tickets.length === 1 ? 'Your ticket is' : `Your ${input.tickets.length} tickets are`

  const html = emailPage(`<tr><td>
      <h1 style="margin:0 0 8px;color:#b3261e;font-size:26px">See you tomorrow at ${esc(event.title)}</h1>
      <p style="margin:0 0 16px">Hi ${esc(input.buyerName)}, here's everything you need.</p>
      <p style="margin:0;font-size:22px"><strong>${esc(doors)}</strong></p>
      <p style="margin:0 0 16px">${esc(when)}</p>
      ${event.venue ? `<p style="margin:0;font-size:18px"><strong>${esc(event.venue)}</strong></p>` : ''}
      ${address || event.mapUrl ? `<p style="margin:0 0 16px">${[esc(address), event.mapUrl ? `<a href="${esc(event.mapUrl)}" style="color:#b3261e">Get directions</a>` : ''].filter(Boolean).join(' · ')}</p>` : ''}
      <p style="margin:0 0 16px">${id}</p>
      <p style="margin:0 0 16px">${count} below. Each code lets one person in once. You can also <a href="${link}" style="color:#b3261e">open your tickets online</a>.</p>
    </td></tr>
    ${ticketBoxes(input)}
    <tr><td style="font-size:12px;color:#6b4f3a">
      <p>You're getting this because you have tickets for this event.</p>
      ${input.supportEmail ? `<p>Questions? Email <a href="mailto:${esc(input.supportEmail)}">${esc(input.supportEmail)}</a>.</p>` : ''}
      <p>The Cirque · Whistler, BC</p>
    </td></tr>`)

  const text = [
    `See you tomorrow at ${event.title}`,
    '',
    `${doors} (${when})`,
    [event.venue, address].filter(Boolean).join(', '),
    event.mapUrl ? `Directions: ${event.mapUrl}` : '',
    id,
    '',
    `Your tickets: ${link}`,
    ...input.tickets.map((t, i) => `Ticket ${i + 1} (${t.tierName}): ${t.code}`),
    '',
    input.supportEmail ? `Questions? ${input.supportEmail}` : '',
  ].join('\n')

  return { subject: `Tomorrow: ${event.title}, ${doors.toLowerCase().replace(/[ap]m$/, (m) => m.toUpperCase())}`, html, text }
}
