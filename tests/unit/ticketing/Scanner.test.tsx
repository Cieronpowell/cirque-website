import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Scanner } from '@/components/tickets/Scanner'

vi.mock('jsqr', () => ({ default: vi.fn() }))

const events = [
  { id: '1', label: 'Night one' },
  { id: '2', label: 'Night two' },
]

function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, json: async () => body }))
}

async function checkCode(code: string) {
  fireEvent.change(screen.getByLabelText('Ticket code'), { target: { value: code } })
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  return screen.findByTestId('scan-result')
}

afterEach(() => vi.unstubAllGlobals())

describe('Scanner', () => {
  it('starts on the given event with no result showing', () => {
    render(<Scanner events={events} defaultEventId="2" />)
    expect((screen.getByLabelText('Event') as HTMLSelectElement).value).toBe('2')
    expect(screen.queryByTestId('scan-result')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeTruthy()
  })

  it('uses plain styling, not the circus theme', () => {
    const { container } = render(<Scanner events={events} />)
    expect(container.innerHTML).not.toMatch(/circus|cream|tracked/)
  })

  it.each([
    ['ok', 'Let in', '✓', 'bg-green-600'],
    ['already', 'Already scanned', '!', 'bg-amber-400'],
    ['invalid', 'Not valid', '✕', 'bg-red-600'],
  ] as const)('shows a big %s state with a symbol and solid colour', async (state, title, symbol, colour) => {
    answer(200, { result: state, message: 'Sam Fan · GA' })
    render(<Scanner events={events} />)
    const box = await checkCode('ABC')
    expect(box.dataset.result).toBe(state)
    expect(box.className).toContain(colour)
    expect(box.textContent).toContain(title)
    expect(box.textContent).toContain(symbol)
    expect(box.textContent).toContain('Sam Fan · GA')
  })

  it('sends the code and event to the check-in endpoint', async () => {
    answer(200, { result: 'ok', message: 'ok' })
    render(<Scanner events={events} defaultEventId="1" />)
    await checkCode('  XYZ  ')
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('/api/door/check-in')
    expect(JSON.parse(init!.body as string)).toEqual({ code: 'XYZ', eventId: '1' })
  })

  it('shows the error as not valid when the server refuses', async () => {
    answer(401, { error: 'Log in again.' })
    render(<Scanner events={events} />)
    const box = await checkCode('ABC')
    expect(box.dataset.result).toBe('invalid')
    expect(box.textContent).toContain('Log in again.')
  })

  it('says so when there is no connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<Scanner events={events} />)
    const box = await checkCode('ABC')
    expect(box.dataset.result).toBe('invalid')
    expect(box.textContent).toContain('No connection. Try again.')
  })
})
