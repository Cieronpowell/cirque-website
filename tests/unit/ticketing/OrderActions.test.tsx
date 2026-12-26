import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OrderActions } from '@/components/admin/OrderActions'

const doc: { id?: number; status: string } = { id: 7, status: 'paid' }
vi.mock('@payloadcms/ui', () => ({
  useDocumentInfo: () => ({ id: doc.id }),
  useFormFields: (pick: (s: unknown[]) => unknown) => pick([{ status: { value: doc.status } }]),
}))

const answer = (body: object) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)))
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const sent = () => vi.mocked(fetch).mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))])

describe('refund and resend buttons on a ticket order', () => {
  const reload = vi.fn()
  beforeEach(() => {
    Object.assign(doc, { id: 7, status: 'paid' })
    reload.mockClear()
    vi.stubGlobal('location', { ...window.location, reload })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('refunds only after a second press, with the reason given', async () => {
    answer({ ok: true })
    render(<OrderActions />)
    await press('Refund order')
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Refund reason'), { target: { value: 'Storm' } })
    await press('Confirm full refund')
    expect(sent()).toEqual([['/api/orders-admin/7/refund', 'POST', { reason: 'Storm' }]])
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('needs a reason, and can be backed out of', async () => {
    answer({ ok: true })
    render(<OrderActions />)
    await press('Refund order')
    fireEvent.change(screen.getByLabelText('Refund reason'), { target: { value: ' ' } })
    expect((screen.getByRole('button', { name: 'Confirm full refund' }) as HTMLButtonElement).disabled).toBe(true)
    await press('Cancel')
    expect(screen.queryByRole('button', { name: 'Confirm full refund' })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('says why a refund failed and stays on the page', async () => {
    answer({ ok: false, error: 'Square refused the refund.' })
    render(<OrderActions />)
    await press('Refund order')
    await press('Confirm full refund')
    expect(screen.getByRole('status').textContent).toBe('Square refused the refund.')
    expect(reload).not.toHaveBeenCalled()
  })

  it('sends the tickets again', async () => {
    answer({ ok: true })
    render(<OrderActions />)
    await press('Resend tickets')
    expect(sent()).toEqual([['/api/orders-admin/7/resend', 'POST', {}]])
    expect(screen.getByRole('status').textContent).toBe('Tickets emailed again.')
  })

  it.each([
    ['comp', ['Resend tickets']],
    ['pending', []],
    ['refunded', []],
  ])('offers the right buttons on a %s order', (status, names) => {
    doc.status = status
    render(<OrderActions />)
    expect(screen.queryAllByRole('button').map((b) => b.textContent)).toEqual(names)
  })
})
