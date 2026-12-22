import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReceiptUpload } from '@/components/admin/ReceiptUpload'

const field = { value: null as number | null, setValue: vi.fn(), disabled: false }
vi.mock('@payloadcms/ui', () => ({ useField: () => field }))

const receipt = new File(['x'], 'hire.pdf', { type: 'application/pdf' })
const answer = (status: number, body: unknown = {}) =>
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
const input = () => screen.getByLabelText(/Add a receipt/)
const pick = () => fireEvent.change(input(), { target: { files: [receipt] } })

beforeEach(() => Object.assign(field, { value: null, setValue: vi.fn(), disabled: false }))
afterEach(() => vi.unstubAllGlobals())

describe('ReceiptUpload', () => {
  it('uploads the file as team only and puts it on the entry', async () => {
    answer(201, { doc: { id: 12 } })
    render(<ReceiptUpload />)
    pick()
    await waitFor(() => expect(field.setValue).toHaveBeenCalledWith(12))
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    const form = init!.body as FormData
    expect(url).toBe('/api/media')
    expect((form.get('file') as File).name).toBe('hire.pdf')
    expect(JSON.parse(form.get('_payload') as string)).toEqual({ alt: 'Receipt: hire.pdf', private: true })
  })

  it('takes a file dragged in', async () => {
    answer(201, { doc: { id: 13 } })
    render(<ReceiptUpload />)
    fireEvent.drop(input().closest('label')!, { dataTransfer: { files: [receipt] } })
    await waitFor(() => expect(field.setValue).toHaveBeenCalledWith(13))
  })

  it.each([
    [403, /logged out/],
    [413, /too big/],
    [500, /didn’t upload/],
  ])('says what went wrong on a %i and leaves the entry alone', async (status, message) => {
    answer(status)
    render(<ReceiptUpload />)
    pick()
    expect((await screen.findByRole('alert')).textContent).toMatch(message)
    expect(field.setValue).not.toHaveBeenCalled()
  })

  it('says so when offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    render(<ReceiptUpload />)
    pick()
    expect((await screen.findByRole('alert')).textContent).toMatch(/No connection/)
  })

  it('goes away once there is a receipt', () => {
    field.value = 5
    const { container } = render(<ReceiptUpload />)
    expect(container.innerHTML).toBe('')
  })
})
