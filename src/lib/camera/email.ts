import { formatDate } from '../format'

export type PhotosEmailInput = {
  siteUrl: string
  buyerName: string
  event: string
  /** Each ticket with photos on it. */
  cameras: Array<{ code: string; photos: number }>
  /** When the photos are deleted. */
  deletedOn: Date
  supportEmail?: string | null
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const photos = (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`

/** "Your photos are ready", with a link to each camera. Plain inline styles, like the ticket email. */
export function photosEmail({ siteUrl, buyerName, event, cameras, deletedOn, supportEmail }: PhotosEmailInput) {
  const links = cameras.map(({ code, photos: n }, i) => ({
    url: `${siteUrl}/tickets/camera/${code}`,
    label: cameras.length === 1 ? `See your ${photos(n)}` : `Camera ${i + 1}: ${photos(n)}`,
  }))
  const by = formatDate(deletedOn.toISOString())
  const share = cameras.length > 1 ? 'If a friend used one of your tickets, send them their link.' : ''
  const html = `<!doctype html><html><body style="margin:0;background:#f4ead5;font-family:Arial,sans-serif;color:#2b1d14">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fffaf0;border-radius:12px;padding:24px"><tr><td>
    <h1 style="margin:0 0 8px;color:#b3261e;font-size:26px">Your photos are ready</h1>
    <p style="margin:0 0 16px">Hi ${esc(buyerName)}, the film from ${esc(event)} is back from the darkroom.</p>
    ${links.map((l) => `<p style="margin:0 0 12px"><a href="${l.url}" style="display:inline-block;padding:12px 20px;background:#b3261e;color:#ffffff;text-decoration:none;border-radius:4px">${l.label}</a></p>`).join('')}
    <p style="margin:16px 0">${share ? `${share} ` : ''}Save the ones you want by <strong>${esc(by)}</strong>. After that we delete them.</p>
    <p style="font-size:12px;color:#6b4f3a">${supportEmail ? `Questions? Email <a href="mailto:${esc(supportEmail)}">${esc(supportEmail)}</a>.<br>` : ''}The Cirque · Whistler, BC</p>
  </td></tr></table></td></tr></table></body></html>`
  const text = [
    `Hi ${buyerName}, the film from ${event} is back from the darkroom.`,
    '',
    ...links.map((l) => `${l.label}: ${l.url}`),
    '',
    ...(share ? [share] : []),
    `Save the ones you want by ${by}. After that we delete them.`,
    ...(supportEmail ? ['', `Questions? ${supportEmail}`] : []),
  ].join('\n')
  return { subject: `Your photos from ${event} are ready`, html, text }
}
