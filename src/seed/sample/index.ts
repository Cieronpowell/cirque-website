/**
 * Writes the sample content in data.ts to a database, or removes it again.
 *
 *   pnpm seed:sample            add sample content (skipped if it is already there)
 *   pnpm seed:sample --reset    remove it, then add it again with dates around today
 *   pnpm seed:sample --remove   remove it
 *
 * Only ever touches sample content: events and DJs whose slug starts with "sample-", photos named
 * "sample-…" (and the merch that uses them), the sample-… signups at example.com, and the sample
 * promo codes. Orders, tickets, guests, tiers, galleries and ledger entries go with their sample event. Real content is left alone.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CollectionSlug, Payload, Where } from 'payload'

import { newAccessToken, newOrderNumber, newTicketCode } from '../../lib/ticketing/codes'
import { slugify } from '../../lib/slugField'
import { inParallel } from './inParallel'
import { rich } from '../rich'
import {
  SAMPLE_BOOKING_FEE,
  SAMPLE_EMAIL_DOMAIN,
  SAMPLE_NOTE,
  SAMPLE_PREFIX,
  SAMPLE_PROMO_CODES,
  SAMPLE_VENUES,
  buildSampleData,
} from './data'

const imagesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'images')

/** DJ slugs in data.ts are short keys; in the database they carry the sample prefix. */
export const djSlug = (key: string) => `${SAMPLE_PREFIX}${key}`
export const venueSlug = (name: string) => `${SAMPLE_PREFIX}${slugify(name)}`

type Log = (msg: string) => void
type Id = number

export async function hasSampleData(payload: Payload) {
  return (await sampleEventIds(payload)).length > 0
}

/** Ids of sample events, drafts included. `like` matches anywhere, so check the start too. */
async function sampleEventIds(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'events',
    where: { slug: { like: SAMPLE_PREFIX } },
    pagination: false,
    depth: 0,
    draft: true,
    select: { slug: true },
    overrideAccess: true,
  })
  return docs.filter((e) => e.slug?.startsWith(SAMPLE_PREFIX)).map((e) => e.id)
}

export async function seedSampleData(payload: Payload, { now = new Date(), log = (m: string) => payload.logger.info(m) }: { now?: Date; log?: Log } = {}) {
  if (await hasSampleData(payload)) {
    log('Sample data is already there. Use --reset to replace it.')
    return false
  }
  const data = buildSampleData(now)
  const opts = { overrideAccess: true }

  log(`Uploading ${data.images.length} photos`)
  const media = new Map<string, Id>()
  for (const img of data.images) {
    const buf = await readFile(path.join(imagesDir, img.file))
    const doc = await payload.create({
      collection: 'media',
      data: { alt: img.alt },
      file: { data: buf, mimetype: 'image/jpeg', name: `${SAMPLE_PREFIX}${img.file}`, size: buf.length },
      ...opts,
    })
    media.set(img.file, doc.id)
  }

  log(`Creating ${data.djs.length} DJs`)
  const djs = new Map<string, Id>()
  await inParallel(data.djs, async (dj) => {
    const doc = await payload.create({
      collection: 'djs',
      data: {
        name: dj.name,
        slug: djSlug(dj.slug),
        genres: dj.genres,
        basedIn: dj.basedIn,
        resident: dj.resident,
        shortBio: dj.shortBio,
        bio: rich(...dj.bio),
        photo: dj.photo ? media.get(dj.photo) : undefined,
        links: dj.links,
      },
      ...opts,
    })
    djs.set(dj.slug, doc.id)
  })
  // Tag DJs in photos now that the DJs exist, so their profiles show photos.
  await inParallel(
    data.images.filter((i) => i.djs.length),
    (img) => payload.update({ collection: 'media', id: media.get(img.file)!, data: { djs: img.djs.map((k) => djs.get(k)!) }, ...opts }),
  )

  log(`Creating ${SAMPLE_VENUES.length} venues`)
  const venues = new Map<string, Id>()
  for (const v of SAMPLE_VENUES) {
    const doc = await payload.create({
      collection: 'venues',
      data: { ...v, slug: venueSlug(v.name), city: 'Whistler, BC', teamNotes: { notes: SAMPLE_NOTE } },
      ...opts,
    })
    venues.set(v.name, doc.id)
  }

  log(`Creating ${data.events.length} events`)
  const events = new Map<string, Id>()
  const tiers = new Map<string, Id>()
  await inParallel(data.events, async (e) => {
    const doc = await payload.create({
      collection: 'events',
      data: {
        title: e.title,
        slug: e.slug,
        category: e.category,
        date: e.date,
        endDate: e.endDate,
        venue: venues.get(e.venue) ?? null,
        city: 'Whistler, BC',
        summary: e.summary,
        description: rich(...e.description),
        image: media.get(e.image),
        djs: e.djs.map((k) => djs.get(k)!),
        lineup: e.lineup.map((name) => ({ name })),
        featured: e.featured,
        ticketUrl: e.ticketUrl,
        _status: e.status,
      },
      draft: e.status === 'draft',
      ...opts,
    })
    events.set(e.slug, doc.id)
    for (const t of e.tiers) {
      const tier = await payload.create({ collection: 'ticket-tiers', data: { event: doc.id, ...t }, ...opts })
      tiers.set(`${e.slug}/${t.name}`, tier.id)
    }
  })

  // Publishing a past event creates its (empty) gallery; fill most of them with photos.
  log(`Filling ${data.galleries.length} galleries`)
  for (const g of data.galleries) {
    await payload.update({
      collection: 'galleries',
      where: { event: { equals: events.get(g.eventSlug)! } },
      data: { photographer: g.photographer, photos: g.photos.map((p) => ({ image: media.get(p.image)!, caption: p.caption })) },
      ...opts,
    })
  }

  log('Creating promo codes')
  const promos = new Map<string, Id>()
  const ticketedEvents = [...events.entries()].filter(([slug]) => data.events.find((e) => e.slug === slug)?.tiers.length).map(([, id]) => id)
  for (const p of data.promoCodes) {
    const existing = await payload.find({ collection: 'promo-codes', where: { code: { equals: p.code } }, limit: 1, ...opts })
    const doc = existing.docs[0] ?? (await payload.create({ collection: 'promo-codes', data: { ...p, events: ticketedEvents, active: true }, ...opts }))
    promos.set(p.code, doc.id)
  }

  log(`Creating ${data.orders.length} orders and their tickets`)
  // Each save is several trips to the database, so on the dev site one at a time takes minutes.
  await inParallel(data.orders, async (o) => {
    const eventId = events.get(o.eventSlug)!
    const order = await payload.create({
      collection: 'orders',
      data: {
        orderNumber: newOrderNumber(),
        status: o.status,
        event: eventId,
        buyerName: o.buyerName,
        buyerEmail: o.buyerEmail,
        items: o.items.map((i) => ({ tier: tiers.get(`${o.eventSlug}/${i.tier}`), name: i.tier, quantity: i.quantity, unitPrice: i.unitPrice })),
        subtotal: o.subtotal,
        discount: o.discount,
        bookingFee: o.bookingFee,
        gst: o.gst,
        total: o.total,
        processingFee: o.processingFee,
        refundedAmount: o.refundedAmount,
        promoCode: o.promoCode ? promos.get(o.promoCode) : undefined,
        acceptedPolicy: true,
        notes: SAMPLE_NOTE,
        accessToken: newAccessToken(),
        paidAt: o.paidAt,
        refundedAt: o.refundedAt,
        emailSentAt: o.paidAt,
      },
      ...opts,
    })
    for (const t of o.tickets) {
      await payload.create({
        collection: 'tickets',
        data: {
          code: newTicketCode(),
          event: eventId,
          tier: tiers.get(`${o.eventSlug}/${t.tier}`)!,
          order: order.id,
          holderName: t.holderName,
          status: t.status,
          checkedInAt: t.checkedInAt,
        },
        ...opts,
      })
    }
  })

  log(`Creating ${data.ledger.length} income and expense entries`)
  await inParallel(data.ledger, async (l) => {
    const { eventSlug, ...entry } = l
    await payload.create({
      collection: 'ledger-entries',
      data: { ...entry, category: entry.category as never, event: events.get(eventSlug), notes: SAMPLE_NOTE },
      ...opts,
    })
  })

  log('Adding merch')
  for (const m of data.merch) {
    const exists = await payload.count({ collection: 'merch', where: { name: { equals: m.name } }, ...opts })
    if (exists.totalDocs) continue
    await payload.create({ collection: 'merch', data: { ...m, sizes: [...m.sizes], stock: [...m.stock], image: media.get(m.image) }, ...opts })
  }

  log(`Adding ${data.subscribers.length} newsletter signups`)
  await inParallel(data.subscribers, async (s) => {
    const exists = await payload.count({ collection: 'subscribers', where: { email: { equals: s.email } }, ...opts })
    if (!exists.totalDocs) await payload.create({ collection: 'subscribers', data: s, ...opts })
  })

  // Only fill in settings that are still empty, so real choices are never overwritten.
  const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
  if (!settings.heroImage) {
    await payload.updateGlobal({ slug: 'site-settings', data: { heroImage: media.get('bigtop-1.jpg') } })
  }
  const ticketing = await payload.findGlobal({ slug: 'ticketing-settings', depth: 0 })
  if (!ticketing.bookingFee) {
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { bookingFee: SAMPLE_BOOKING_FEE } })
  }
  const about = await payload.count({ collection: 'pages', where: { slug: { equals: 'about' } }, ...opts })
  if (!about.totalDocs) {
    await payload.create({
      collection: 'pages',
      data: {
        title: 'About the Cirque',
        slug: 'about',
        intro: 'Vintage circus meets rave, at the foot of the mountains.',
        content: rich(
          'The Cirque is a Whistler music and events crew. We throw club nights, a summer series, guest DJ takeovers and pop-ups.',
          'Sample text. Edit this page in the admin under Pages.',
        ),
        _status: 'published',
      },
      ...opts,
    })
  }

  log('Sample data added.')
  return true
}

/**
 * Deletes matching documents a page at a time. D1 allows at most 100 values in one query, and one
 * bulk delete of a few hundred tickets goes over that.
 */
async function deleteAll(payload: Payload, collection: CollectionSlug, where: Where, pageSize = 40) {
  for (;;) {
    const { docs } = await payload.find({ collection, where, limit: pageSize, depth: 0, pagination: false, overrideAccess: true })
    if (!docs.length) return
    const res = await payload.delete({ collection, where: { id: { in: docs.map((d) => d.id) } }, overrideAccess: true })
    // Stop rather than loop forever on documents that won't delete.
    if (res.errors.length) throw new Error(`Could not delete ${collection}: ${res.errors.map((e) => e.message).join('; ')}`)
  }
}

const chunks = <T>(list: T[], size = 40) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

/** Deletes everything seedSampleData created (and nothing else). */
export async function removeSampleData(payload: Payload, { log = (m: string) => payload.logger.info(m) }: { log?: Log } = {}) {
  const opts = { overrideAccess: true }
  const eventIds = await sampleEventIds(payload)
  if (eventIds.length) log(`Removing ${eventIds.length} sample events and their tickets, orders and galleries`)
  for (const ids of chunks(eventIds)) {
    const byEvent = { event: { in: ids } }
    for (const collection of ['tickets', 'guests', 'orders', 'ledger-entries', 'ticket-tiers', 'galleries'] as const) {
      await deleteAll(payload, collection, byEvent)
    }
  }
  // Promo codes before events: they point at them.
  // Only codes the seed made (their notes start "Sample:"), never a real code with the same name.
  await deleteAll(payload, 'promo-codes', {
    and: [{ code: { in: SAMPLE_PROMO_CODES.map((p) => p.code) } }, { notes: { like: 'Sample:' } }],
  })
  for (const ids of chunks(eventIds)) await deleteAll(payload, 'events', { id: { in: ids } })

  const { docs: venues } = await payload.find({ collection: 'venues', where: { slug: { like: SAMPLE_PREFIX } }, pagination: false, depth: 0, ...opts })
  const venueIds = venues.filter((v) => v.slug?.startsWith(SAMPLE_PREFIX)).map((v) => v.id)
  for (const ids of chunks(venueIds)) await deleteAll(payload, 'venues', { id: { in: ids } })

  const { docs: djs } = await payload.find({ collection: 'djs', where: { slug: { like: SAMPLE_PREFIX } }, pagination: false, depth: 0, ...opts })
  const djIds = djs.filter((d) => d.slug?.startsWith(SAMPLE_PREFIX)).map((d) => d.id)
  for (const ids of chunks(djIds)) await deleteAll(payload, 'djs', { id: { in: ids } })

  const { docs: fans } = await payload.find({ collection: 'subscribers', where: { email: { like: SAMPLE_PREFIX } }, pagination: false, depth: 0, ...opts })
  const fanIds = fans.filter((s) => s.email.startsWith(SAMPLE_PREFIX) && s.email.endsWith(`@${SAMPLE_EMAIL_DOMAIN}`)).map((s) => s.id)
  for (const ids of chunks(fanIds)) await deleteAll(payload, 'subscribers', { id: { in: ids } })

  const { docs: media } = await payload.find({ collection: 'media', where: { filename: { like: SAMPLE_PREFIX } }, pagination: false, depth: 0, ...opts })
  const mediaIds = media.filter((m) => m.filename?.startsWith(SAMPLE_PREFIX)).map((m) => m.id)
  if (mediaIds.length) {
    // Sample merch is the merch showing a sample photo; merch that was there before is kept.
    for (const ids of chunks(mediaIds)) await deleteAll(payload, 'merch', { image: { in: ids } })
    // Don't leave the homepage pointing at a deleted photo.
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    if (settings.heroImage && mediaIds.includes(settings.heroImage as Id)) {
      await payload.updateGlobal({ slug: 'site-settings', data: { heroImage: null } })
    }
    for (const ids of chunks(mediaIds)) await deleteAll(payload, 'media', { id: { in: ids } })
  }
  log('Sample data removed.')
}
