import { formatEventDateTime } from '../format'
import { walletPassPath } from '../wallet/device'
import { formatCents } from './money'

export type TicketEmailInput = {
  siteUrl: string
  orderNumber: string
  accessToken: string
  buyerName: string
  event: { title: string; date: string; venue?: string | null; city?: string | null }
  tickets: Array<{ code: string; tierName: string }>
  totalCents: number
  refundPolicy: string
  supportEmail?: string | null
  gstNumber?: string | null
  /** Adds an Apple Wallet link under each QR code. */
  appleWallet?: boolean
  /** The buyer's stamp card. This email is the only place its link may go (src/lib/stamps/service.ts). */
  stampCardUrl?: string | null
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const qrImageUrl = (siteUrl: string, code: string) => `${siteUrl}/tickets/qr/${code}`
export const orderPageUrl = (siteUrl: string, token: string) => `${siteUrl}/tickets/order/${token}`

/** The confirmation email with one QR code per ticket. Plain inline styles so it renders in Gmail. */
export function ticketEmail(input: TicketEmailInput) {
  const when = formatEventDateTime(input.event.date)
  const where = [input.event.venue, input.event.city].filter(Boolean).join(', ')
  const link = orderPageUrl(input.siteUrl, input.accessToken)
  const subject = `Your tickets: ${input.event.title} (${input.orderNumber})`

  const ticketsHtml = input.tickets
    .map(
      (t, i) => `
      <tr><td style="padding:16px;border:2px dashed #b3261e;border-radius:8px;text-align:center">
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#6b4f3a">Ticket ${i + 1} of ${input.tickets.length} · ${esc(t.tierName)}</div>
        <img src="${qrImageUrl(input.siteUrl, t.code)}" width="220" height="220" alt="QR code ${t.code}" style="display:block;margin:12px auto" />
        <div style="font-family:monospace;font-size:14px">${t.code}</div>${
          input.appleWallet
            ? `
        <div style="margin-top:12px;font-size:14px">On an iPhone? <a href="${input.siteUrl}${walletPassPath(t.code)}" style="color:#b3261e">Add this ticket to Apple Wallet</a></div>`
            : ''
        }
      </td></tr><tr><td style="height:12px"></td></tr>`,
    )
    .join('')

  const html = `<!doctype html><html><body style="margin:0;background:#f4ead5;font-family:Arial,sans-serif;color:#2b1d14">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fffaf0;border-radius:12px;padding:24px">
    <tr><td>
      <h1 style="margin:0 0 8px;color:#b3261e;font-size:26px">You're going to ${esc(input.event.title)}!</h1>
      <p style="margin:0 0 4px">Hi ${esc(input.buyerName)}, thanks for your order <strong>${input.orderNumber}</strong>.</p>
      <p style="margin:0 0 4px"><strong>${esc(when)}</strong>${where ? ` · ${esc(where)}` : ''}</p>
      <p style="margin:0 0 16px">Total paid: ${formatCents(input.totalCents)}${input.gstNumber ? ` (GST no. ${esc(input.gstNumber)})` : ''}</p>
      <p style="margin:0 0 16px">Show these QR codes at the door, on your phone or printed. Each code lets one person in once.
      You can also <a href="${link}" style="color:#b3261e">open your tickets online</a>.</p>${
        input.stampCardUrl
          ? `
      <p style="margin:0 0 16px">Every night you come to adds a stamp to <a href="${input.stampCardUrl}" style="color:#b3261e">your stamp card</a>.</p>`
          : ''
      }
    </td></tr>
    ${ticketsHtml}
    <tr><td style="font-size:12px;color:#6b4f3a">
      <p>${esc(input.refundPolicy)}</p>
      ${input.supportEmail ? `<p>Questions? Email <a href="mailto:${esc(input.supportEmail)}">${esc(input.supportEmail)}</a>.</p>` : ''}
      <p>The Cirque · Whistler, BC</p>
    </td></tr>
  </table></td></tr></table></body></html>`

  const text = [
    `You're going to ${input.event.title}!`,
    `Order ${input.orderNumber} · ${when}${where ? ` · ${where}` : ''}`,
    `Total paid: ${formatCents(input.totalCents)}`,
    '',
    `Your tickets: ${link}`,
    ...input.tickets.map((t, i) => `Ticket ${i + 1} (${t.tierName}): ${t.code}`),
    input.appleWallet ? 'On an iPhone? Open your tickets link to add them to Apple Wallet.' : undefined,
    input.stampCardUrl ? `Your stamp card: ${input.stampCardUrl}` : undefined,
    '',
    input.refundPolicy,
    input.supportEmail ? `Questions? ${input.supportEmail}` : '',
  ]
    .filter((l) => l !== undefined)
    .join('\n')

  return { subject, html, text }
}
