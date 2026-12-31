import type { Payload } from 'payload'

import type { Event, Order, Ticket, TicketOffer, TicketTier, Waitlist } from '@/payload-types'
import { currentTier } from '../eventDisplay'
import { isFeatureOn } from '../featureFlags'
import { createRateLimiter } from '../rateLimit'
import { normalizeEmail } from '../subscribe'
import { buyerKey } from '../ticketing/buyer'
import { compareAndSetStatus, setColumnsIf } from '../ticketing/cas'
import { newAccessToken, newOrderNumber } from '../ticketing/codes'
import { toCents } from '../ticketing/money'
import { computeTotals } from '../ticketing/pricing'
import {
  eventTiers,
  findOrderByToken,
  getTicketingSettings,
  hashIp,
  openPayment,
  releaseOrder,
  syncOrderWithSquare,
  type CheckoutResult,
  type TicketingDeps,
} from '../ticketing/service'
import { confirmEmail, joinedEmail, offeredEmail, takenBackEmail } from './email'
import { sendPassOnEmail } from './mail'
import { KEEP_WAITLIST_MS, MIN_OFFER_MS, offerEnds, passOnMoney } from './rules'
import { idOf, payFirstOwner } from './transfer'

const nowOf = (deps: Pick<TicketingDeps, 'now'>) => deps.now?.() ?? new Date()
const OFF = 'The waitlist is closed.'

const startsLaterThan = (event: Pick<Event, 'date'>, now: Date, ms: number) => new Date(event.date).getTime() - now.getTime() >= ms

export const waitlistUrl = (siteUrl: string, token: string) => `${siteUrl}/tickets/waitlist/${token}`
export const waitlistOn = (payload: Payload) => isFeatureOn(payload, 'waitlist')

/** Whether the event page of a sold-out night shows the waitlist form. */
export const canJoinWaitlist = async (payload: Payload, event: Pick<Event, 'date'>, now = new Date()) =>
  startsLaterThan(event, now, MIN_OFFER_MS) && (await waitlistOn(payload))

/** Whether every ticket for the event has gone, by the same rule as the event page. */
export async function isSoldOut(payload: Payload, event: Pick<Event, 'id' | 'date'>, now: Date) {
  return currentTier(await eventTiers(payload, event, now)) === 'sold-out'
}

/* ---------------------------------------------------------------- Joining */

// A few a day for each person and night, so nobody can fill someone's inbox by typing their email into the form.
const allowEmail = createRateLimiter({ limit: 3, windowMs: 24 * 60 * 60_000 })

export type JoinResult = { ok: true } | { ok: false; error: string; field?: 'name' | 'email' }

/**
 * Takes someone's details for the waitlist and emails them a link. They get their place in line when they press
 * the button behind it, so nobody can fill the line with addresses that aren't theirs. The answer is the same for
 * someone who is already on it, so the form can't be used to find out who is.
 */
export async function joinWaitlist(deps: TicketingDeps, input: { eventId: unknown; name: unknown; email: unknown }): Promise<JoinResult> {
  const { payload } = deps
  const now = nowOf(deps)
  if (!(await waitlistOn(payload))) return { ok: false, error: OFF }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : ''
  if (!name) return { ok: false, error: 'Please enter your name.', field: 'name' }
  const email = normalizeEmail(input.email)
  if (!email) return { ok: false, error: 'Please enter a valid email address.', field: 'email' }

  const eventId = Number(input.eventId)
  const event = eventId ? await payload.findByID({ collection: 'events', id: eventId, depth: 0, overrideAccess: true, disableErrors: true }) : null
  if (!event || event._status !== 'published' || !startsLaterThan(event, now, MIN_OFFER_MS))
    return { ok: false, error: 'The waitlist for this event has closed.' }
  if (!(await isSoldOut(payload, event, now))) return { ok: false, error: 'Good news: there are tickets on sale. Refresh the page to buy one.' }

  await reopenLapsed(deps, now, event.id)
  const emailKey = buyerKey(email)
  const { docs } = await payload.find({
    collection: 'waitlist',
    where: { and: [{ event: { equals: event.id } }, { emailKey: { equals: emailKey } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  let entry = docs[0]
  if (!entry) {
    entry = await payload.create({
      collection: 'waitlist',
      data: { event: event.id, name, email, emailKey, status: 'unconfirmed', queuedAt: now.toISOString(), token: newAccessToken() },
      overrideAccess: true,
    })
  } else if (await compareAndSetStatus(payload, 'waitlist', entry.id, ['left', 'missed', 'bought'], { status: 'unconfirmed' })) {
    // Anyone can type an email into the form, so going back in line needs the link too.
    entry = { ...entry, status: 'unconfirmed' }
  }
  if (allowEmail(`${event.id}:${emailKey}`)) {
    const mail = { name: entry.name, event, link: waitlistUrl(deps.siteUrl, entry.token) }
    const sent = await sendPassOnEmail(
      payload,
      entry.email,
      entry.status === 'unconfirmed' ? confirmEmail(mail) : joinedEmail(mail),
      "They haven't had the link to their place in line. They can fill in the form again.",
    )
    if (!sent) return { ok: false, error: "We couldn't send you an email just now. Please try again in a few minutes." }
  }
  return { ok: true }
}

/** Puts someone at the back of the line: they confirmed their email, or left, missed their turn or bought a ticket before. */
const queue = (payload: Payload, entry: Waitlist, now: Date) =>
  compareAndSetStatus(payload, 'waitlist', entry.id, ['unconfirmed', 'left', 'missed', 'bought'], { status: 'waiting', queuedAt: now.toISOString() })

export async function findPlace(payload: Payload, token: unknown): Promise<Waitlist | null> {
  if (typeof token !== 'string' || !/^[A-Z2-9]{32}$/.test(token)) return null
  const { docs } = await payload.find({
    collection: 'waitlist',
    where: { token: { equals: token } },
    limit: 1,
    // 2 so the event's venue comes with it.
    depth: 2,
    overrideAccess: true,
  })
  return docs[0] ?? null
}

/** The ticket saved for someone right now, if any. */
async function offerFor(payload: Payload, entryId: number, now: Date): Promise<TicketOffer | null> {
  const { docs } = await payload.find({
    collection: 'ticket-offers',
    where: { and: [{ promisedTo: { equals: entryId } }, { status: { equals: 'promised' } }, { promisedUntil: { greater_than: now.toISOString() } }] },
    limit: 1,
    depth: 2,
    overrideAccess: true,
  })
  return docs[0] ?? null
}

export type Place =
  | { state: 'waiting'; ahead: number }
  | { state: 'offered'; tier: string; until: string; total: number; bookingFee: number; gst: number; price: number }
  | { state: 'unconfirmed' | 'bought' | 'missed' | 'left' | 'closed' }

/** What someone sees when they open the link to their place in line. */
export async function placeInLine(deps: TicketingDeps, entry: Waitlist): Promise<Place> {
  const { payload } = deps
  const now = nowOf(deps)
  if (entry.status === 'bought') return { state: 'bought' }
  const offer = await offerFor(payload, entry.id, now)
  if (offer) {
    const tier = (offer.ticket as Ticket).tier as TicketTier
    const { totals } = await priceOf(payload, offer)
    return { state: 'offered', tier: tier.name, until: offer.promisedUntil!, price: totals.subtotal, bookingFee: totals.bookingFee, gst: totals.gst, total: totals.total }
  }
  if (entry.status === 'left') return { state: 'left' }
  if (!startsLaterThan(entry.event as Event, now, MIN_OFFER_MS)) return { state: 'closed' }
  if (entry.status === 'unconfirmed') return { state: 'unconfirmed' }
  // An offer that has run out but hasn't been tidied up yet has still been missed.
  if (entry.status !== 'waiting') return { state: 'missed' }
  const { totalDocs: ahead } = await payload.count({
    collection: 'waitlist',
    where: { and: [{ event: { equals: idOf(entry.event) } }, { status: { equals: 'waiting' } }, { queuedAt: { less_than: entry.queuedAt } }] },
    overrideAccess: true,
  })
  return { state: 'waiting', ahead }
}

async function priceOf(payload: Payload, offer: TicketOffer) {
  const settings = await getTicketingSettings(payload)
  const tier = (offer.ticket as Ticket).tier as TicketTier
  const lines = [{ tierId: tier.id, name: tier.name, unitPrice: toCents(offer.price), quantity: 1 }]
  return { settings, tier, lines, totals: computeTotals(lines, null, settings) }
}

export type ChangeResult = { ok: true } | { ok: false; error: string }

/** Leaves the waitlist (which passes any saved ticket to the next person), or joins the end of it. */
export async function changePlace(deps: TicketingDeps, token: unknown, change: 'leave' | 'join'): Promise<ChangeResult> {
  const { payload } = deps
  const now = nowOf(deps)
  const entry = await findPlace(payload, token)
  if (!entry) return { ok: false, error: "This link doesn't work any more." }
  if (change === 'join') {
    if (!(await waitlistOn(payload))) return { ok: false, error: OFF }
    await reopenLapsed(deps, now, idOf(entry.event)!)
    await queue(payload, entry, now)
  } else {
    const offer = await offerFor(payload, entry.id, now)
    if (offer && (await livePayment(payload, offer, now))) return { ok: false, error: "You're part way through paying. Finish, or wait a few minutes and try again." }
    if (offer) await reopen(payload, offer)
    await compareAndSetStatus(payload, 'waitlist', entry.id, ['unconfirmed', 'waiting', 'offered', 'missed'], { status: 'left' })
  }
  await runWaitlist(deps, idOf(entry.event)!)
  return { ok: true }
}

/* ------------------------------------------------------- Offering tickets */

/** The order someone is paying for an offered ticket with, while its hold lasts. */
async function livePayment(payload: Payload, offer: TicketOffer, now: Date): Promise<Order | null> {
  const id = idOf(offer.buyerOrder)
  if (!id) return null
  const order = await payload.findByID({ collection: 'orders', id, depth: 0, overrideAccess: true, showHiddenFields: true })
  return order.status === 'pending' && order.expiresAt && new Date(order.expiresAt) > now ? order : null
}

/** Frees an offered ticket for the next person, unless it changed since we read it (e.g. it was just paid for). */
const reopen = (payload: Payload, offer: TicketOffer) =>
  setColumnsIf(
    payload,
    'ticket-offers',
    offer.id,
    { status: 'promised', promisedTo: idOf(offer.promisedTo), promisedUntil: offer.promisedUntil, buyerOrder: idOf(offer.buyerOrder) },
    { status: 'open', promisedTo: null, promisedUntil: null, buyerOrder: null },
  )

/** Takes back offers nobody bought in time. */
async function reopenLapsed(deps: TicketingDeps, now: Date, eventId?: number) {
  const { payload } = deps
  const { docs } = await payload.find({
    collection: 'ticket-offers',
    where: {
      and: [{ status: { equals: 'promised' } }, { promisedUntil: { less_than_equal: now.toISOString() } }, ...(eventId ? [{ event: { equals: eventId } }] : [])],
    },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const offer of docs) {
    const orderId = idOf(offer.buyerOrder)
    if (orderId) {
      // They may have paid without us hearing about it. This finishes the sale if so.
      await syncOrderWithSquare(deps, await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true }))
    }
    if (!(await reopen(payload, offer))) continue
    if (orderId) await releaseOrder(payload, orderId)
    if (offer.promisedTo) await compareAndSetStatus(payload, 'waitlist', idOf(offer.promisedTo)!, ['offered'], { status: 'missed' })
  }
}

/**
 * Keeps the line moving: takes back offers that ran out, then offers each free ticket to the person who has
 * waited longest. Run whenever something changes, and hourly. Safe to run twice at once: each step only goes
 * ahead if nothing changed since it looked.
 */
export async function runWaitlist(deps: TicketingDeps, eventId?: number): Promise<void> {
  const { payload } = deps
  const now = nowOf(deps)
  if (!(await waitlistOn(payload))) return
  await reopenLapsed(deps, now, eventId)
  const { docs: offers } = await payload.find({
    collection: 'ticket-offers',
    where: { and: [{ status: { equals: 'open' } }, { 'event.date': { greater_than: now.toISOString() } }, ...(eventId ? [{ event: { equals: eventId } }] : [])] },
    sort: 'createdAt',
    limit: 100,
    depth: 2,
    overrideAccess: true,
  })
  if (!offers.length) return
  const { passOn } = await getTicketingSettings(payload)
  for (const offer of offers) {
    const ticket = offer.ticket as Ticket
    const event = offer.event as Event
    // Used at the door, voided or refunded since.
    if (ticket.status !== 'valid' || idOf(ticket.order) !== idOf(offer.sellerOrder)) {
      await compareAndSetStatus(payload, 'ticket-offers', offer.id, ['open'], { status: 'withdrawn' })
      continue
    }
    const until = offerEnds(now, event.date, passOn.offerHours)
    if (until && event._status === 'published') await offerToNext(deps, offer, event, (ticket.tier as TicketTier).name, until)
  }
}

async function offerToNext(deps: TicketingDeps, offer: TicketOffer, event: Event, tier: string, until: Date) {
  const { payload } = deps
  // Bounded, in case others keep getting to each person first. The next run carries on.
  for (let attempt = 0; attempt < 10; attempt++) {
    const { docs } = await payload.find({
      collection: 'waitlist',
      where: { and: [{ event: { equals: event.id } }, { status: { equals: 'waiting' } }] },
      sort: ['queuedAt', 'id'],
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const next = docs[0]
    if (!next) return
    const promise = { status: 'promised', promisedTo: next.id, promisedUntil: until.toISOString() }
    if (!(await setColumnsIf(payload, 'ticket-offers', offer.id, { status: 'open' }, { ...promise, buyerOrder: null }))) return
    if (!(await compareAndSetStatus(payload, 'waitlist', next.id, ['waiting'], { status: 'offered' }))) {
      // They left, or were offered another ticket, a moment ago.
      await setColumnsIf(payload, 'ticket-offers', offer.id, promise, { status: 'open', promisedTo: null, promisedUntil: null })
      continue
    }
    await sendPassOnEmail(
      payload,
      next.email,
      offeredEmail({ name: next.name, event, tier, price: toCents(offer.price), until: until.toISOString(), link: waitlistUrl(deps.siteUrl, next.token) }),
      `A ticket is saved for them until ${until.toISOString()} but they don't know. It goes to the next person after that.`,
    )
    return
  }
}

/* --------------------------------------------------- Buying an offered one */

/** Starts paying for the ticket saved for someone. The card form then works as for any other order. */
export async function buyOfferedTicket(
  deps: TicketingDeps,
  input: { token: unknown; acceptPolicy: boolean; ip?: string | null },
): Promise<Extract<CheckoutResult, { next: 'pay' } | { ok: false }>> {
  const { payload } = deps
  const now = nowOf(deps)
  if (deps.mode === 'off') return { ok: false, error: 'Online ticket sales are not open yet.' }
  if (!(await waitlistOn(payload))) return { ok: false, error: OFF }
  const entry = await findPlace(payload, input.token)
  const offer = entry && (await offerFor(payload, entry.id, now))
  if (!entry || !offer) return { ok: false, error: 'This ticket has gone to the next person. Refresh the page to see your place in line.' }
  if (!input.acceptPolicy) return { ok: false, error: 'Please accept the ticket policy.', field: 'acceptPolicy' }
  const event = entry.event as Event
  const ticket = offer.ticket as Ticket
  if (event._status !== 'published' || ticket.status !== 'valid' || idOf(ticket.order) !== idOf(offer.sellerOrder))
    return { ok: false, error: 'Sorry, this ticket is not available any more.' }

  const { settings, tier, lines, totals } = await priceOf(payload, offer)
  // They reloaded the page while paying. Start again with a new order; the old one can no longer take the ticket.
  const before = await livePayment(payload, offer, now)
  if (before) await syncOrderWithSquare(deps, before)

  const expiresAt = new Date(now.getTime() + settings.holdMinutes * 60_000).toISOString()
  const dollars = (cents: number) => cents / 100
  const order = await payload.create({
    collection: 'orders',
    overrideAccess: true,
    showHiddenFields: true,
    depth: 0,
    data: {
      orderNumber: newOrderNumber(),
      accessToken: newAccessToken(),
      status: 'pending',
      event: event.id,
      buyerName: entry.name,
      buyerEmail: entry.email,
      items: [{ tier: tier.id, name: tier.name, quantity: 1, unitPrice: offer.price }],
      subtotal: dollars(totals.subtotal),
      discount: 0,
      bookingFee: dollars(totals.bookingFee),
      gst: dollars(totals.gst),
      total: dollars(totals.total),
      acceptedPolicy: true,
      expiresAt,
      passOnOffer: offer.id,
      ipHash: input.ip ? await hashIp(input.ip) : undefined,
    },
  })
  // Only one order at a time can end up with the ticket: the one the offer names.
  const mine = await setColumnsIf(
    payload,
    'ticket-offers',
    offer.id,
    { status: 'promised', promisedTo: entry.id, buyerOrder: idOf(offer.buyerOrder) },
    // Someone who starts paying in the last minute gets the full time to finish.
    { buyerOrder: order.id, promisedUntil: expiresAt > offer.promisedUntil! ? expiresAt : offer.promisedUntil },
  )
  if (!mine) {
    await releaseOrder(payload, order.id)
    return { ok: false, error: 'Something changed while you were buying. Refresh the page and try again.' }
  }
  if (before) await releaseOrder(payload, before.id)
  return openPayment(deps, order, { lines, totals, settings, description: (l) => `${event.title} – ${l.name}` })
}

/* ------------------------------------------------------- Passing a ticket on */

const activeOffers = (payload: Payload, where: { sellerOrder: number } | { ticket: number }) =>
  payload.find({
    collection: 'ticket-offers',
    where: {
      and: ['ticket' in where ? { ticket: { equals: where.ticket } } : { sellerOrder: { equals: where.sellerOrder } }, { status: { in: ['open', 'promised'] } }],
    },
    sort: 'id',
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })

export type TicketPassOn = {
  /** What comes back to their card if someone buys it, in cents. */
  payback: number
  /** What is kept for the card fee, in cents. */
  fee: number
  /** 'can': not put up yet. 'up': waiting for a buyer. 'buying': someone is paying for it right now. */
  state: 'can' | 'up' | 'buying'
}

/**
 * Which of an order's tickets can be passed on or already are, by ticket id, for its order page. Empty while the
 * feature is off. A ticket can be put up once the night has sold out, until an hour before it starts.
 */
export async function passOnByTicket(payload: Payload, order: Order, tickets: Ticket[], now = new Date()): Promise<Record<string, TicketPassOn>> {
  const out: Record<string, TicketPassOn> = {}
  const event = order.event as Event
  if (order.status !== 'paid' || !tickets.length || !startsLaterThan(event, now, 0) || !(await waitlistOn(payload))) return out
  const { docs: offers } = await activeOffers(payload, { sellerOrder: order.id })
  const canStart = startsLaterThan(event, now, MIN_OFFER_MS) && !(await refundedByHand(payload, order)) && (await isSoldOut(payload, event, now))
  const { passOn } = await getTicketingSettings(payload)
  for (const ticket of tickets) {
    if (ticket.status !== 'valid') continue
    const offer = offers.find((o) => idOf(o.ticket) === ticket.id)
    if (offer) {
      out[ticket.id] = { payback: toCents(offer.payback), fee: 0, state: (await livePayment(payload, offer, now)) ? 'buying' : 'up' }
      continue
    }
    const money = canStart ? passOnMoney(order, idOf(ticket.tier)!, passOn.ownerPaysFee) : null
    if (money) out[ticket.id] = { payback: money.payback, fee: money.fee, state: 'can' }
  }
  return out
}

/** Tickets of this order that someone else has now, and the money for each. */
export async function passedOnTickets(payload: Payload, orderId: number) {
  const { docs } = await payload.find({
    collection: 'ticket-offers',
    where: { and: [{ sellerOrder: { equals: orderId } }, { status: { equals: 'sold' } }, { movedAt: { exists: true } }] },
    sort: 'soldAt',
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  return docs.map((o) => ({ payback: toCents(o.payback), sent: o.paybackStatus === 'sent' }))
}

/** Part of the order was refunded by the team, so we can't tell which ticket the money was for. */
async function refundedByHand(payload: Payload, order: Order) {
  const passedOn = (await passedOnTickets(payload, order.id)).reduce((n, p) => n + p.payback, 0)
  return toCents(order.refundedAmount) > passedOn
}

/** Puts a ticket up for the next person on the waitlist. It keeps working until someone has paid for it. */
export async function putUpTicket(deps: TicketingDeps, input: { orderToken: unknown; ticketId: unknown }): Promise<ChangeResult> {
  const { payload } = deps
  const now = nowOf(deps)
  const found = await ticketOf(payload, input)
  if (!found) return { ok: false, error: "We couldn't find that ticket. Refresh the page and try again." }
  const { order, ticket } = found
  const state = (await passOnByTicket(payload, order, [ticket], now))[ticket.id]
  if (!state) return { ok: false, error: "This ticket can't be passed on right now." }
  if (state.state !== 'can') return { ok: true }
  const { passOn } = await getTicketingSettings(payload)
  const money = passOnMoney(order, idOf(ticket.tier)!, passOn.ownerPaysFee)!
  const offer = await payload.create({
    collection: 'ticket-offers',
    data: {
      event: idOf(order.event)!,
      ticket: ticket.id,
      sellerOrder: order.id,
      status: 'open',
      price: money.price / 100,
      payback: money.payback / 100,
      paybackGst: money.gst / 100,
    },
    overrideAccess: true,
  })
  // Two taps at once: the first one counts.
  const { docs } = await activeOffers(payload, { ticket: ticket.id })
  if (docs[0]?.id !== offer.id) await compareAndSetStatus(payload, 'ticket-offers', offer.id, ['open'], { status: 'withdrawn' })
  await runWaitlist(deps, idOf(order.event)!)
  return { ok: true }
}

/** The first owner keeps their ticket after all. Works until someone starts paying for it. */
export async function takeBackTicket(deps: TicketingDeps, input: { orderToken: unknown; ticketId: unknown }): Promise<ChangeResult> {
  const { payload } = deps
  const now = nowOf(deps)
  const found = await ticketOf(payload, input)
  if (!found) return { ok: false, error: 'Someone has already bought this ticket. Refresh the page to see your refund.' }
  const { docs: offers } = await activeOffers(payload, { ticket: found.ticket.id })
  for (const offer of offers) {
    if (await livePayment(payload, offer, now)) return { ok: false, error: 'Someone is paying for this ticket right now. Try again in a few minutes.' }
    const guard = { status: offer.status, promisedTo: idOf(offer.promisedTo), buyerOrder: idOf(offer.buyerOrder) }
    if (!(await setColumnsIf(payload, 'ticket-offers', offer.id, guard, { status: 'withdrawn', promisedUntil: null })))
      return { ok: false, error: 'Something changed while you were doing that. Refresh the page and try again.' }
    const entryId = idOf(offer.promisedTo)
    // They keep the place they had, at the front.
    if (entryId && (await compareAndSetStatus(payload, 'waitlist', entryId, ['offered'], { status: 'waiting' }))) {
      const entry = await payload.findByID({ collection: 'waitlist', id: entryId, depth: 0, overrideAccess: true })
      await sendPassOnEmail(
        payload,
        entry.email,
        takenBackEmail({ name: entry.name, event: found.order.event as Event, link: waitlistUrl(deps.siteUrl, entry.token) }),
        'They were offered a ticket that its owner has since kept, and do not know. Email them yourself.',
      )
    }
  }
  return { ok: true }
}

/** A working ticket, if it's in the order this link opens. */
async function ticketOf(payload: Payload, input: { orderToken: unknown; ticketId: unknown }) {
  const order = await findOrderByToken(payload, String(input.orderToken ?? ''))
  if (!order || order.status !== 'paid') return null
  const { docs } = await payload.find({
    collection: 'tickets',
    where: { and: [{ id: { equals: Number(input.ticketId) } }, { order: { equals: order.id } }, { status: { equals: 'valid' } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return docs[0] ? { order, ticket: docs[0] } : null
}

/* ------------------------------------------------------------- Hourly job */

/** Pays anyone still owed money, keeps the line moving, and deletes old waitlists. Paying goes on even when the feature is off. */
export async function waitlistHourly(deps: TicketingDeps) {
  const { payload } = deps
  const now = nowOf(deps)
  const { docs: owed } = await payload.find({
    collection: 'ticket-offers',
    where: { and: [{ status: { equals: 'sold' } }, { movedAt: { exists: true } }, { paybackStatus: { exists: false } }] },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const offer of owed) {
    try {
      await payFirstOwner(deps, offer.id, now)
    } catch (err) {
      payload.logger.error({ err, offer: offer.id }, 'Could not pay the first owner of a passed-on ticket')
    }
  }
  await runWaitlist(deps)
  await payload.delete({
    collection: 'waitlist',
    where: { 'event.date': { less_than: new Date(now.getTime() - KEEP_WAITLIST_MS).toISOString() } },
    overrideAccess: true,
  })
}
