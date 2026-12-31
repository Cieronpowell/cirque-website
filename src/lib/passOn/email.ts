import { formatEventDateTime } from '../format'
import { formatCents } from '../ticketing/money'

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Mail = { subject: string; html: string; text: string }
type Night = { title: string; date: string }

/** One short email with one button. Plain inline styles so it renders in Gmail. */
function build(input: { subject: string; heading: string; lines: string[]; button?: { label: string; url: string }; after?: string[] }): Mail {
  const { subject, heading, lines, button, after = [] } = input
  const p = (s: string) => `<p style="margin:0 0 12px">${esc(s)}</p>`
  const html = `<!doctype html><html><body style="margin:0;background:#f4ead5;font-family:Arial,sans-serif;color:#2b1d14">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fffaf0;border-radius:12px;padding:24px"><tr><td>
    <h1 style="margin:0 0 12px;color:#b3261e;font-size:26px">${esc(heading)}</h1>
    ${lines.map(p).join('\n    ')}
    ${button ? `<p style="margin:20px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#b3261e;color:#fffaf0;padding:14px 22px;font-weight:bold;text-decoration:none">${esc(button.label)}</a></p>` : ''}
    ${after.map(p).join('\n    ')}
    <p style="margin:0;font-size:12px;color:#6b4f3a">The Cirque · Whistler, BC</p>
  </td></tr></table></td></tr></table></body></html>`
  const text = [heading, ...lines, ...(button ? [`${button.label}: ${button.url}`] : []), ...after, 'The Cirque · Whistler, BC'].join('\n\n')
  return { subject, html, text }
}

const CHANGED_PLANS = 'Changed your plans? You can leave the waitlist from the same page.'

export const confirmEmail = (i: { name: string; event: Night; link: string }) =>
  build({
    subject: `Confirm your place on the waitlist: ${i.event.title}`,
    heading: 'One more step',
    lines: [
      `Hi ${i.name}, ${i.event.title} (${formatEventDateTime(i.event.date)}) is sold out. Press the button, then confirm your place on the waitlist.`,
      "When someone passes on a ticket, we email the next person in line. You haven't paid anything.",
    ],
    button: { label: 'Confirm my place', url: i.link },
    after: ["If you didn't ask for this, ignore it. You aren't on the list until you confirm."],
  })

/** For someone who filled in the form again while they were already in line. */
export const joinedEmail = (i: { name: string; event: Night; link: string }) =>
  build({
    subject: `You're on the waitlist: ${i.event.title}`,
    heading: "You're on the waitlist",
    lines: [
      `Hi ${i.name}, ${i.event.title} (${formatEventDateTime(i.event.date)}) is sold out. When someone passes on a ticket, we email the next person in line.`,
      "Keep an eye on your inbox: you'll have a limited time to buy it. You haven't paid anything.",
    ],
    button: { label: 'See your place in line', url: i.link },
    after: [CHANGED_PLANS],
  })

export const offeredEmail = (i: { name: string; event: Night; tier: string; price: number; until: string; link: string }) =>
  build({
    subject: `A ticket for ${i.event.title} is yours to buy`,
    heading: 'A ticket came up',
    lines: [
      `Hi ${i.name}, someone passed on a ticket for ${i.event.title} (${formatEventDateTime(i.event.date)}) and you're next in line.`,
      `${i.tier}, ${formatCents(i.price)}. It's saved for you until ${formatEventDateTime(i.until)}, then it goes to the next person.`,
    ],
    button: { label: 'Buy the ticket', url: i.link },
    after: [CHANGED_PLANS],
  })

export const takenBackEmail = (i: { name: string; event: Night; link: string }) =>
  build({
    subject: `That ticket for ${i.event.title} has gone`,
    heading: 'Sorry, that ticket has gone',
    lines: [
      `Hi ${i.name}, the person passing on their ticket for ${i.event.title} has kept it after all.`,
      "You haven't lost your place. We'll email you when the next ticket comes up.",
    ],
    button: { label: 'See your place in line', url: i.link },
  })

export const soldEmail = (i: { name: string; event: Night; payback: number; orderNumber: string; link: string }) =>
  build({
    subject: `Your ticket found a new home (${i.orderNumber})`,
    heading: 'Someone took your ticket',
    lines: [
      `Hi ${i.name}, your ticket for ${i.event.title} has been bought by the next person on the waitlist. Its QR code no longer works.`,
      `${formatCents(i.payback)} is on its way back to the card you paid with. It can take a few days to show.`,
    ],
    button: { label: 'See your order', url: i.link },
  })
