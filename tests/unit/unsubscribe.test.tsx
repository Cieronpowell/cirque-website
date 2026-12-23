import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Payload } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NewsletterExport } from '@/components/admin/NewsletterExport'
import { UnsubscribeForm } from '@/components/UnsubscribeForm'
import { unsubscribeAction } from '@/lib/actions'
import { findByUnsubscribeToken, setOnList, unsubscribeToken, unsubscribeUrl } from '@/lib/newsletter/unsubscribe'

vi.mock('@/lib/actions', () => ({ unsubscribeAction: vi.fn() }))

const fan = { id: 7, email: 'fan@example.com', unsubscribedAt: null as string | null }
const fakePayload = (doc: typeof fan | null = fan) => ({
  find: vi.fn().mockResolvedValue({ docs: doc ? [doc] : [] }),
  update: vi.fn().mockResolvedValue(doc),
})

beforeEach(() => {
  vi.stubEnv('PAYLOAD_SECRET', 'unit-secret')
  vi.stubEnv('SITE_URL', 'https://cirque.test')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('unsubscribe links', () => {
  it('lead back to the person they were made for', async () => {
    const token = await unsubscribeToken(fan)
    expect(await unsubscribeUrl(fan)).toBe(`https://cirque.test/unsubscribe/${token}`)
    expect(await findByUnsubscribeToken(fakePayload() as never, token)).toEqual(fan)
  })

  it('are refused when altered, without a lookup if they are the wrong shape', async () => {
    const token = await unsubscribeToken(fan)
    const flipped = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')
    expect(await findByUnsubscribeToken(fakePayload() as never, flipped)).toBeNull()

    const payload = fakePayload()
    for (const bad of [undefined, null, 7, '', '7', '7-', `${token}0`, token.slice(0, -1), `x${token}`]) {
      expect(await findByUnsubscribeToken(payload as never, bad)).toBeNull()
    }
    expect(payload.find).not.toHaveBeenCalled()
  })

  it("don't work for someone new who was given a deleted signup's id", async () => {
    const token = await unsubscribeToken(fan)
    expect(await setOnList(fakePayload({ ...fan, email: 'new@example.com' }) as never, token, false)).toBe(false)
    expect(await setOnList(fakePayload(null) as never, token, false)).toBe(false)
  })

  it("depend on the site's secret, and are never made without one", async () => {
    const token = await unsubscribeToken(fan)
    vi.stubEnv('PAYLOAD_SECRET', 'another-secret')
    expect(await findByUnsubscribeToken(fakePayload() as never, token)).toBeNull()
    vi.stubEnv('PAYLOAD_SECRET', '')
    await expect(unsubscribeToken(fan)).rejects.toThrow('PAYLOAD_SECRET')
  })
})

describe('setOnList', () => {
  it('records when they left, and keeps that date if they press it again', async () => {
    const token = await unsubscribeToken(fan)
    const first = fakePayload()
    expect(await setOnList(first as never, token, false)).toBe(true)
    expect(first.update).toHaveBeenCalledWith(expect.objectContaining({ id: 7, data: { unsubscribedAt: expect.any(String) } }))

    const again = fakePayload({ ...fan, unsubscribedAt: '2027-01-01T00:00:00.000Z' })
    expect(await setOnList(again as never, token, false)).toBe(true)
    expect(again.update).not.toHaveBeenCalled()

    expect(await setOnList(again as never, token, true)).toBe(true)
    expect(again.update).toHaveBeenCalledWith(expect.objectContaining({ id: 7, data: { unsubscribedAt: null } }))
  })
})

describe('UnsubscribeForm', () => {
  const show = (alreadyOff = false) => render(<UnsubscribeForm token="7-abc" email="f•••@example.com" alreadyOff={alreadyOff} />)

  it('asks first, says it is done and moves the focus there, then lets them come back', async () => {
    vi.mocked(unsubscribeAction).mockResolvedValueOnce({ off: true, changed: true }).mockResolvedValueOnce({ off: false, changed: true })
    show()
    expect(unsubscribeAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: "You're unsubscribed" })))
    fireEvent.click(screen.getByRole('button', { name: 'Put me back on the list' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: "You're back on the list" })))
    const sent = vi.mocked(unsubscribeAction).mock.calls.map(([, form]) => [form.get('token'), form.get('list')])
    expect(sent).toEqual([['7-abc', 'leave'], ['7-abc', 'join']])
  })

  it('says so when it fails, and lets them try again', async () => {
    vi.mocked(unsubscribeAction).mockResolvedValueOnce({ off: false, error: 'Something went wrong. Please try again.' })
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    expect(await screen.findByText(/Something went wrong/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Unsubscribe' })).toBeTruthy()
  })

  it('only offers a way back to someone already off the list', () => {
    show(true)
    expect(screen.getByRole('heading', { name: "You're unsubscribed" })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Unsubscribe' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Put me back on the list' })).toBeTruthy()
  })
})

describe('NewsletterExport', () => {
  const shown = async (role: string, enabled: string[]) => {
    render(await NewsletterExport({ payload: { findGlobal: async () => ({ enabled }) } as unknown as Payload, user: { role } }))
    return screen.queryAllByRole('link').map((a) => a.getAttribute('href'))
  }
  it('offers both downloads to admins, only while the feature is on', async () => {
    expect(await shown('admin', [])).toEqual([])
    expect(await shown('door', ['newsletterExport'])).toEqual([])
    expect(await shown('admin', ['newsletterExport'])).toEqual(['/api/newsletter/subscribed.csv', '/api/newsletter/unsubscribed.csv'])
  })
})
