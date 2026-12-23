import type { Payload } from 'payload'

import type { Alert } from '@/payload-types'
import { isFeatureOn } from '../featureFlags'
import { siteUrl } from '../ticketing/env'
import { alertEmail } from './email'
import type { AlertKind } from './kinds'

/** After an alert email, more of the same kind wait for the hourly job, which puts them in one email. */
export const QUIET_MS = 60 * 60_000

export type AlertInput = {
  kind: AlertKind
  /** Names the problem. While an alert with this key is open, it happening again only adds to the count. */
  key: string
  /** One line for a person who doesn't know the code. */
  title: string
  /** What to do about it. */
  detail?: string
  /** The error itself, added after the detail. */
  err?: unknown
  /** Admin path to the thing with the problem, e.g. /admin/collections/orders/4. */
  link?: string
}

/** The part of Cloudflare's email binding used here (wrangler.jsonc → send_email). */
type Mailer = { send: (m: { from: { name: string; email: string }; to: string; subject: string; text: string }) => Promise<unknown> }

const errorText = (err: unknown) => (err == null ? '' : `Error: ${((err as Error).message || String(err)).slice(0, 500)}`)

/**
 * Tells the team something broke: on the admin Home screen, and by email. Never throws, so it is
 * safe in the middle of a sale. Does nothing while the feature is off. Await it: a Worker can stop
 * as soon as it has answered.
 */
export async function raiseAlert(payload: Payload, input: AlertInput, now = new Date()): Promise<void> {
  try {
    if (!(await isFeatureOn(payload, 'problemAlerts'))) return
    // Two failures in the same instant can both find nothing and open one each. clearAlert closes both.
    const { docs } = await payload.find({
      collection: 'alerts',
      where: { and: [{ key: { equals: input.key } }, { status: { equals: 'open' } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const detail = [input.detail, errorText(input.err)].filter(Boolean).join('\n\n')
    if (docs[0]) {
      await payload.update({
        collection: 'alerts',
        id: docs[0].id,
        data: { count: (docs[0].count ?? 1) + 1, lastSeenAt: now.toISOString(), detail },
        overrideAccess: true,
      })
      return
    }
    const alert = await payload.create({
      collection: 'alerts',
      data: { title: input.title, kind: input.kind, key: input.key, detail, link: input.link, status: 'open', count: 1, lastSeenAt: now.toISOString() },
      overrideAccess: true,
    })
    const { totalDocs: recent } = await payload.count({
      collection: 'alerts',
      where: { and: [{ kind: { equals: input.kind } }, { emailedAt: { greater_than: new Date(now.getTime() - QUIET_MS).toISOString() } }] },
      overrideAccess: true,
    })
    if (!recent) await emailAlerts(payload, [alert], now)
  } catch (err) {
    payload.logger.error({ err, alert: input.key }, 'Could not raise an alert')
  }
}

/** Closes an alert whose problem has gone away by itself, e.g. the tickets were sent again. Never throws. */
export async function clearAlert(payload: Payload, key: string): Promise<void> {
  try {
    if (!(await isFeatureOn(payload, 'problemAlerts'))) return
    await payload.update({
      collection: 'alerts',
      where: { and: [{ key: { equals: key } }, { status: { equals: 'open' } }] },
      data: { status: 'fixed' },
      overrideAccess: true,
    })
  } catch (err) {
    payload.logger.error({ err, alert: key }, 'Could not close an alert')
  }
}

/** Emails every open alert that hasn't been emailed, in one go. Run hourly. Returns how many it covered. */
export async function sendWaitingAlerts(payload: Payload, now = new Date()): Promise<number> {
  const { docs } = await payload.find({
    collection: 'alerts',
    where: { and: [{ status: { equals: 'open' } }, { emailedAt: { exists: false } }] },
    sort: 'createdAt',
    // Marked as emailed in one query below, and D1 allows 100 variables in each. The next run gets the rest.
    limit: 80,
    depth: 0,
    overrideAccess: true,
  })
  if (!docs.length) return 0
  return (await emailAlerts(payload, docs, now)) ? docs.length : 0
}

/**
 * Sends one email about these alerts and marks them as emailed. Goes through Cloudflare first,
 * because the thing that broke may be Resend, and falls back to Resend. If both fail, the alerts
 * stay unmarked and the hourly job tries again.
 */
async function emailAlerts(payload: Payload, alerts: Alert[], now: Date): Promise<boolean> {
  const { email: to } = await payload.findGlobal({ slug: 'alert-settings', depth: 0, overrideAccess: true })
  if (!to) return false
  const mail = alertEmail(siteUrl(), alerts)
  if (!(await sendWithCloudflare(payload, to, mail))) {
    try {
      await payload.sendEmail({ to, ...mail })
    } catch (err) {
      payload.logger.error({ err }, 'Could not email an alert')
      return false
    }
  }
  await payload.update({
    collection: 'alerts',
    where: { id: { in: alerts.map((a) => a.id) } },
    data: { emailedAt: now.toISOString() },
    overrideAccess: true,
  })
  return true
}

async function sendWithCloudflare(payload: Payload, to: string, mail: { subject: string; text: string }) {
  const mailer = payload.config.custom?.alertMailer as Mailer | undefined
  const from = process.env.EMAIL_FROM
  if (!mailer || !from) return false
  try {
    await mailer.send({ from: { name: 'The Cirque website', email: from }, to, ...mail })
    return true
  } catch (err) {
    payload.logger.warn({ err }, 'Cloudflare could not send an alert, trying Resend')
    return false
  }
}
