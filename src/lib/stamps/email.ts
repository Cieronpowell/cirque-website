import { emailPage, esc } from '../ticketing/email'
import { promoWords, type StampPromo } from './reward'

/** Sent when a scan at the door fills someone's stamp card. */
export function stampCodeEmail(input: { name: string; code: string; promo: StampPromo; siteUrl: string; cardUrl: string; supportEmail?: string | null }) {
  const gets = promoWords(input.promo)
  const events = `${input.siteUrl}/events`
  const how = 'Type it in the promo code box when you buy tickets on our site. It works once.'
  const html = emailPage(`<tr><td>
      <h1 style="margin:0 0 8px;color:#b3261e;font-size:26px">You filled your stamp card</h1>
      <p style="margin:0 0 16px">Hi ${esc(input.name)}, thanks for coming out so often. Here's ${esc(gets)}.</p>
      <p style="margin:0 0 16px;padding:16px;border:2px dashed #b3261e;border-radius:8px;text-align:center;font-family:monospace;font-size:20px">${esc(input.code)}</p>
      <p style="margin:0 0 16px">${how}</p>
      <p style="margin:0 0 16px"><a href="${esc(events)}" style="color:#b3261e">See what's on</a> · <a href="${esc(input.cardUrl)}" style="color:#b3261e">Your stamp card</a></p>
    </td></tr>
    <tr><td style="font-size:12px;color:#6b4f3a">
      ${input.supportEmail ? `<p>Questions? Email <a href="mailto:${esc(input.supportEmail)}">${esc(input.supportEmail)}</a>.</p>` : ''}
      <p>The Cirque · Whistler, BC</p>
    </td></tr>`)
  const text = [
    'You filled your stamp card',
    '',
    `Hi ${input.name}, thanks for coming out so often. Here's ${gets}.`,
    '',
    `Code: ${input.code}`,
    how,
    '',
    `See what's on: ${events}`,
    `Your stamp card: ${input.cardUrl}`,
    input.supportEmail ? `Questions? ${input.supportEmail}` : '',
  ].join('\n')
  return { subject: `You filled your stamp card: ${gets}`, html, text }
}
