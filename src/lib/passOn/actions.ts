'use server'

import { headers } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { clientIp, createRateLimiter } from '../rateLimit'
import type { BuyState } from '../ticketing/actions'
import { ticketingDeps } from '../ticketing/deps'
import type { TicketingDeps } from '../ticketing/service'
import { buyOfferedTicket, changePlace, joinWaitlist, putUpTicket, takeBackTicket, type ChangeResult } from './waitlist'

export type JoinState = { status: 'idle' } | { status: 'joined' } | { status: 'error'; message: string; field?: string }

const allowJoin = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 })
// Looser: these links are already impossible to guess.
const allowChange = createRateLimiter({ limit: 30, windowMs: 10 * 60_000 })
const TOO_MANY = 'Too many tries. Please wait a few minutes and try again.'
const BROKEN = 'Something went wrong. Please try again.'

export async function joinWaitlistAction(_prev: JoinState, formData: FormData): Promise<JoinState> {
  // Honeypot: real visitors never fill this hidden field.
  if (formData.get('company')) return { status: 'joined' }
  if (!allowJoin(clientIp(await headers()))) return { status: 'error', message: TOO_MANY }
  try {
    const deps = ticketingDeps(await getPayload({ config }))
    const res = await joinWaitlist(deps, { eventId: formData.get('eventId'), name: formData.get('name'), email: formData.get('email') })
    return res.ok ? { status: 'joined' } : { status: 'error', message: res.error, field: res.field }
  } catch (err) {
    console.error('Joining the waitlist failed', err)
    return { status: 'error', message: BROKEN }
  }
}

export async function buyOfferedAction(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const ip = clientIp(await headers())
  if (!allowChange(ip)) return { status: 'error', message: TOO_MANY }
  try {
    const deps = ticketingDeps(await getPayload({ config }))
    const res = await buyOfferedTicket(deps, {
      token: formData.get('token'),
      acceptPolicy: formData.get('acceptPolicy') === 'on',
      ip: ip === 'unknown' ? null : ip,
    })
    if (!res.ok) return { status: 'error', message: res.error, field: res.field }
    return { status: 'pay', token: res.token, orderNumber: res.orderNumber, total: res.total, expiresAt: res.expiresAt }
  } catch (err) {
    console.error('Buying an offered ticket failed', err)
    return { status: 'error', message: BROKEN }
  }
}

async function change(what: string, run: (deps: TicketingDeps) => Promise<ChangeResult>): Promise<ChangeResult> {
  if (!allowChange(clientIp(await headers()))) return { ok: false, error: TOO_MANY }
  try {
    return await run(ticketingDeps(await getPayload({ config })))
  } catch (err) {
    console.error(`${what} failed`, err)
    return { ok: false, error: BROKEN }
  }
}

export const changePlaceAction = async (token: string, to: 'leave' | 'rejoin') =>
  change('Changing a waitlist place', (deps) => changePlace(deps, token, to === 'leave' ? 'leave' : 'rejoin'))

export const putUpTicketAction = async (orderToken: string, ticketId: string) =>
  change('Passing on a ticket', (deps) => putUpTicket(deps, { orderToken, ticketId }))

export const takeBackTicketAction = async (orderToken: string, ticketId: string) =>
  change('Taking back a ticket', (deps) => takeBackTicket(deps, { orderToken, ticketId }))
