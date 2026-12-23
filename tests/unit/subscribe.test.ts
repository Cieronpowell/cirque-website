import { describe, expect, it, vi } from 'vitest'

import { raiseAlert } from '@/lib/alerts'
import { addSubscriber, normalizeEmail, SUBSCRIBED } from '@/lib/subscribe'

vi.mock('@/lib/alerts', () => ({ raiseAlert: vi.fn() }))

function fakePayload(existing: Array<{ id: number; email?: string; unsubscribedAt?: string | null }> = []) {
  return {
    find: vi.fn().mockResolvedValue({ docs: existing }),
    logger: { error: vi.fn() },
    sendEmail: vi.fn().mockResolvedValue(undefined),
    create: vi.fn().mockResolvedValue({ id: 1 }),
  }
}

describe('normalizeEmail', () => {
  it('trims and lowercases a valid email', () => {
    expect(normalizeEmail('  Ringmaster@Cirque.CA ')).toBe('ringmaster@cirque.ca')
  })
  it.each([undefined, null, 42, '', 'nope', 'a@b', 'a b@c.com', `${'x'.repeat(250)}@c.com`])(
    'rejects %s',
    (v) => {
      expect(normalizeEmail(v)).toBeNull()
    },
  )
})

describe('addSubscriber', () => {
  it('rejects an invalid email without touching the database', async () => {
    const payload = fakePayload()
    const res = await addSubscriber(payload as never, { email: 'bad' })
    expect(res.status).toBe('error')
    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('creates a new signup with a normalized email', async () => {
    const payload = fakePayload()
    const res = await addSubscriber(payload as never, {
      email: 'New@Fan.com',
      name: '  Jo ',
      source: 'signup-page',
    })
    expect(res.status).toBe('success')
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'subscribers',
        data: { email: 'new@fan.com', name: 'Jo', source: 'signup-page' },
      }),
    )
  })

  it('answers a repeat signup exactly like a new one, without a duplicate', async () => {
    const payload = fakePayload([{ id: 1, unsubscribedAt: null }])
    const res = await addSubscriber(payload as never, { email: 'fan@cirque.ca' })
    expect(res).toEqual(SUBSCRIBED)
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.sendEmail).not.toHaveBeenCalled()
  })

  it('emails someone who had unsubscribed a link, once a day, with the same answer on screen', async () => {
    vi.stubEnv('PAYLOAD_SECRET', 'unit-secret')
    const payload = fakePayload([{ id: 7, email: 'left@cirque.ca', unsubscribedAt: '2027-01-01T00:00:00.000Z' }])
    for (let i = 0; i < 2; i++) expect(await addSubscriber(payload as never, { email: 'left@cirque.ca' })).toEqual(SUBSCRIBED)
    vi.unstubAllEnvs()
    expect(payload.sendEmail).toHaveBeenCalledOnce()
    const sent = payload.sendEmail.mock.calls[0][0]
    expect(sent.to).toBe('left@cirque.ca')
    for (const body of [sent.text, sent.html]) expect(body).toMatch(/\/unsubscribe\/7-[0-9a-f]{32}/)
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("answers the same when that email fails, and tells the team instead", async () => {
    vi.stubEnv('PAYLOAD_SECRET', 'unit-secret')
    const payload = fakePayload([{ id: 8, email: 'down@cirque.ca', unsubscribedAt: '2027-01-01T00:00:00.000Z' }])
    payload.sendEmail.mockRejectedValue(new Error('mail is down'))
    expect(await addSubscriber(payload as never, { email: 'down@cirque.ca' })).toEqual(SUBSCRIBED)
    vi.unstubAllEnvs()
    expect(raiseAlert).toHaveBeenCalledWith(payload, expect.objectContaining({ kind: 'email', link: '/admin/collections/subscribers/8' }))
  })

  it('treats a simultaneous duplicate (unique index error) as success', async () => {
    const payload = fakePayload()
    payload.create.mockRejectedValue(
      Object.assign(new Error('The following field is invalid: email'), {
        name: 'ValidationError',
        data: { errors: [{ path: 'email' }] },
      }),
    )
    expect(await addSubscriber(payload as never, { email: 'fan@cirque.ca' })).toEqual(SUBSCRIBED)
  })

  it('passes other database errors on', async () => {
    const payload = fakePayload()
    payload.create.mockRejectedValue(new Error('connection lost'))
    await expect(addSubscriber(payload as never, { email: 'fan@cirque.ca' })).rejects.toThrow('connection lost')
  })

  it('falls back to the homepage source for unknown values', async () => {
    const payload = fakePayload()
    await addSubscriber(payload as never, { email: 'fan@cirque.ca', source: 'evil' })
    expect(payload.create.mock.calls[0][0].data.source).toBe('homepage')
  })
})
