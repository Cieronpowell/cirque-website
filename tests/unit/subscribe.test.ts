import { describe, expect, it, vi } from 'vitest'

import { addSubscriber, normalizeEmail, SUBSCRIBED } from '@/lib/subscribe'

function fakePayload(existing: Array<{ id: number; unsubscribedAt?: string | null }> = []) {
  return {
    find: vi.fn().mockResolvedValue({ docs: existing }),
    update: vi.fn().mockResolvedValue({ id: 1 }),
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
    expect(payload.update).not.toHaveBeenCalled()
  })

  it('puts someone who had unsubscribed back on the list', async () => {
    const payload = fakePayload([{ id: 7, unsubscribedAt: '2027-01-01T00:00:00.000Z' }])
    expect(await addSubscriber(payload as never, { email: 'fan@cirque.ca' })).toEqual(SUBSCRIBED)
    expect(payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 7, data: { unsubscribedAt: null } }))
    expect(payload.create).not.toHaveBeenCalled()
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
