import { GRACE_HOURS } from '../eventQueries'
import { formatEventDateTime } from '../format'

const TZ = 'America/Vancouver'

export type TicketPassInput = {
  passTypeId: string
  teamId: string
  code: string
  tierName: string
  holderName?: string | null
  orderNumber: string
  event: {
    title: string
    date: string
    endDate?: string | null
    venue?: string | null
    address?: string | null
    city?: string | null
  }
  refundPolicy: string
  supportEmail?: string | null
}

/** Wallet refuses dates with milliseconds. */
const passDate = (at: string | number) => new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z')

const format = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, ...opts }).format(new Date(iso))

type Field = { key: string; label: string; value: string }
/** Wallet shows an empty box for a field with no value, so leave those out. */
const fields = (...list: Array<[key: string, label: string, value: string | null | undefined]>): Field[] =>
  list.flatMap(([key, label, value]) => (value?.trim() ? [{ key, label, value: value.trim() }] : []))

/** pass.json for one ticket. Its QR code is the same one as in the email, so the door scanner reads it. */
export function ticketPass(input: TicketPassInput) {
  const { event } = input
  const start = new Date(event.date).getTime()
  // Same rule as the site: a night is over 6 hours after it ends (or starts, with no end time).
  const over = new Date(event.endDate || event.date).getTime() + GRACE_HOURS * 3_600_000
  const place = [event.venue, event.address, event.city].map((s) => s?.trim()).filter(Boolean).join(', ')

  return {
    formatVersion: 1,
    passTypeIdentifier: input.passTypeId,
    teamIdentifier: input.teamId,
    // One pass per ticket: adding it again replaces it, e.g. after the event time changes.
    serialNumber: input.code,
    organizationName: 'The Cirque Whistler',
    description: `Ticket to ${event.title}`,
    // Site colours: burgundy, cream and dust (globals.css).
    backgroundColor: 'rgb(42, 10, 12)',
    foregroundColor: 'rgb(226, 214, 191)',
    labelColor: 'rgb(201, 187, 160)',
    // Puts the ticket on the Lock Screen around the event. iOS 18 reads relevantDates, older ones relevantDate.
    relevantDate: passDate(start),
    relevantDates: [{ startDate: passDate(start - 3 * 3_600_000), endDate: passDate(over) }],
    // Moves it to Wallet's expired passes afterwards.
    expirationDate: passDate(over),
    barcodes: [
      { format: 'PKBarcodeFormatQR', message: input.code, messageEncoding: 'iso-8859-1', altText: input.code },
    ],
    eventTicket: {
      headerFields: fields(['date', format(event.date, { weekday: 'short' }), format(event.date, { month: 'short', day: 'numeric' })]),
      primaryFields: fields(['event', 'Event', event.title]),
      secondaryFields: fields(
        ['venue', 'Venue', event.venue || event.city],
        ['starts', 'Starts', format(event.date, { hour: 'numeric', minute: '2-digit' })],
      ),
      auxiliaryFields: fields(['tier', 'Ticket', input.tierName], ['name', 'Name', input.holderName]),
      backFields: fields(
        ['eventFull', 'Event', event.title],
        ['when', 'When', formatEventDateTime(event.date)],
        ['where', 'Where', place],
        ['entry', 'At the door', 'Show this code at the door. It lets one person in, once.'],
        ['order', 'Order', input.orderNumber],
        ['policy', 'Ticket policy', input.refundPolicy],
        ['support', 'Questions', input.supportEmail],
      ),
    },
  }
}
