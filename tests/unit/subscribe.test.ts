import { describe, expect, it, vi } from 'vitest'

import { addSubscriber, normalizeEmail } from '@/lib/subscribe'

function fakePayload(existing = 0) {
  return {
    find: vi.fn().mockResolvedValue({ totalDocs: existing, docs: [] }),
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

  it('treats a repeat signup as success without creating a duplicate', async () => {
    const payload = fakePayload(1)
    const res = await addSubscriber(payload as never, { email: 'fan@cirque.ca' })
    expect(res).toMatchObject({ status: 'success', message: expect.stringMatching(/already/) })
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('falls back to the homepage source for unknown values', async () => {
    const payload = fakePayload()
    await addSubscriber(payload as never, { email: 'fan@cirque.ca', source: 'evil' })
    expect(payload.create.mock.calls[0][0].data.source).toBe('homepage')
  })
})
