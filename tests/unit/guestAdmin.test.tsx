import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AddGuests } from '@/components/admin/AddGuests'
import { GuestArrivedCell, GuestNoteCell, GuestPlusCell } from '@/components/admin/GuestCells'

const doc = vi.hoisted(() => ({ id: 5 as number | undefined }))
vi.mock('@payloadcms/ui', () => ({ useDocumentInfo: () => doc }))

const answer = (body: unknown) => vi.fn().mockResolvedValue({ json: async () => body })
const box = () => screen.getByLabelText<HTMLTextAreaElement>('Add guests')
const submit = (text: string) => {
  fireEvent.change(box(), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Add to guest list' }))
}

describe('AddGuests', () => {
  beforeEach(() => {
    doc.id = 5
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('asks for the event to be saved first', () => {
    doc.id = undefined
    render(<AddGuests />)
    expect(screen.getByText(/Save the event first/)).toBeTruthy()
  })

  it('sends the pasted list, says what happened and offers a refresh', async () => {
    const fetch = answer({ ok: true, added: 2, skipped: ['Sam'] })
    vi.stubGlobal('fetch', fetch)
    const reload = vi.fn()
    render(<AddGuests reload={reload} />)
    submit('A\nB +1\nSam')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Added 2 guests. Already on the list: Sam.'))
    expect(fetch.mock.calls[0][0]).toBe('/api/guest-list/5/add')
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ names: 'A\nB +1\nSam' })
    expect(box().value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh the list' }))
    expect(reload).toHaveBeenCalled()
  })

  it('keeps what was typed when a line is refused', async () => {
    vi.stubGlobal('fetch', answer({ ok: false, error: '"+2" has no name.' }))
    render(<AddGuests />)
    submit('+2')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('"+2" has no name.'))
    expect(box().value).toBe('+2')
  })
})

describe('guest table cells', () => {
  afterEach(cleanup)
  it('uses plain words', () => {
    const { container, rerender } = render(<GuestPlusCell cellData={0} />)
    const shows = (ui: React.ReactElement, text: string) => {
      rerender(ui)
      expect(container.textContent).toBe(text)
    }
    expect(container.textContent).toBe('Just them')
    shows(<GuestPlusCell cellData={2} />, '+2')
    shows(<GuestArrivedCell cellData={0} rowData={{ plusOnes: 2 }} />, 'Not yet')
    shows(<GuestArrivedCell cellData={2} rowData={{ plusOnes: 2 }} />, '2 of 3 in')
    shows(<GuestArrivedCell cellData={1} rowData={{ plusOnes: 0 }} />, 'In')
    shows(<GuestNoteCell cellData="photographer" />, 'photographer')
    shows(<GuestNoteCell cellData={null} />, '')
  })
})
