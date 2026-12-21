import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Scanner } from '@/components/tickets/Scanner'

vi.mock('jsqr', () => ({ default: vi.fn() }))

const events = [
  { id: '1', label: 'Night one' },
  { id: '2', label: 'Night two' },
]

function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }))
}

async function checkCode(code: string) {
  fireEvent.change(screen.getByLabelText('Ticket code'), { target: { value: code } })
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  return screen.findByTestId('scan-result')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  Reflect.deleteProperty(document, 'visibilityState')
})

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

function stubCamera(getUserMedia: () => Promise<unknown>) {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  const mock = vi.fn(getUserMedia)
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: mock }, configurable: true })
  return mock
}

describe('Scanner', () => {
  it('starts on the given event with no result showing', () => {
    render(<Scanner events={events} defaultEventId="2" />)
    expect(screen.getByLabelText('Event')).toHaveProperty('value', '2')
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

  it.each([
    ['logged out', () => answer(401, { error: 'Log in again.' }), 'log in again'],
    ['a server problem', () => answer(500, { error: 'x' }), 'Something went wrong'],
    ['no connection', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))), 'No connection'],
  ])("never calls a good ticket invalid when it couldn't be checked: %s", async (_, setUp, message) => {
    setUp()
    render(<Scanner events={events} />)
    const box = await checkCode('ABC')
    expect(box.dataset.result).toBe('unknown')
    expect(box.textContent).toContain("Couldn't check")
    expect(box.textContent).toContain(message)
    expect(box.className).not.toMatch(/red|green|amber/)
  })

  it('announces results from a region that is there before the first scan', async () => {
    answer(200, { result: 'ok', message: 'Sam Fan' })
    render(<Scanner events={events} />)
    const region = screen.getByRole('status')
    const box = await checkCode('ABC')
    expect(region.contains(box)).toBe(true)
  })

  it('lets go of the camera in the background and opens it again on return', async () => {
    const stop = vi.fn()
    const open = stubCamera(async () => ({ getTracks: () => [{ stop }] }))
    render(<Scanner events={events} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1))

    setVisibility('hidden')
    expect(stop).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2))
    expect(open).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Stop camera' })).toBeTruthy()
  })

  it('does not leave the camera running when stopped while it was opening', async () => {
    const stop = vi.fn()
    let opened: (stream: unknown) => void = () => {}
    stubCamera(() => new Promise((resolve) => (opened = resolve)))
    render(<Scanner events={events} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }))
    await act(async () => opened({ getTracks: () => [{ stop }] }))
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
