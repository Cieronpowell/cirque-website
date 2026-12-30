import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import jsQR from 'jsqr'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Scanner } from '@/components/tickets/Scanner'

vi.mock('jsqr', () => ({ default: vi.fn() }))
const readQr = vi.mocked(jsQR)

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
  vi.useRealTimers()
  readQr.mockReset()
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
    ['the lookup was switched off', () => answer(404, { error: 'x' }), 'switched off'],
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

  it('clears "Let in" by itself, ready for the next ticket', async () => {
    answer(200, { result: 'ok', message: 'Sam Fan' })
    render(<Scanner events={events} />)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await checkCode('ABC')
    // Let the effect that starts the countdown run first.
    await act(async () => {})
    act(() => void vi.advanceTimersByTime(2000))
    expect(screen.getByTestId('scan-result')).toBeTruthy()
    act(() => void vi.advanceTimersByTime(1100))
    expect(screen.queryByTestId('scan-result')).toBeNull()
  })

  it.each(['already', 'invalid'])('keeps "%s" up until someone taps', async (state) => {
    answer(200, { result: state, message: 'Sam Fan' })
    render(<Scanner events={events} />)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await checkCode('ABC')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(screen.getByTestId('scan-result')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByTestId('scan-result')).toBeNull()
  })

  it('keeps a reward on screen until someone taps, so it is not missed', async () => {
    answer(200, { result: 'ok', message: 'Welcome!', reward: 'Sam Fan has filled a stamp card. They get free coat check.' })
    render(<Scanner events={events} />)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const box = await checkCode('ABC')
    expect(box.dataset.result).toBe('ok')
    expect(screen.getByTestId('scan-reward').textContent).toContain('free coat check')
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(screen.queryByTestId('scan-result')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByTestId('scan-result')).toBeNull()
  })

  it('scans one ticket after another, and never the same one twice while it is held up', async () => {
    // Drive the camera loop by hand: `frame()` is one look through the camera.
    let now = 1_000_000
    let loop: FrameRequestCallback = () => {}
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => ((loop = cb), 1))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const frame = (code: string, after = 200) =>
      act(async () => {
        now += after
        readQr.mockReturnValue({ data: code } as ReturnType<typeof jsQR>)
        loop(now)
      })
    vi.spyOn(HTMLVideoElement.prototype, 'readyState', 'get').mockReturnValue(4)
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
      getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
    } as never)
    stubCamera(async () => ({ getTracks: () => [] }))
    answer(200, { result: 'ok', message: 'Sam Fan' })
    const sent = () => vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(init!.body as string).code)
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Scan next ticket' }))

    render(<Scanner events={events} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalled())

    await frame('ONE')
    await screen.findByTestId('scan-result')
    // Nothing is scanned behind the result.
    await frame('TWO')
    expect(sent()).toEqual(['ONE'])

    // Still holding up the first ticket long after it was scanned.
    now += 20_000
    next()
    await frame('ONE')
    expect(sent()).toEqual(['ONE'])

    await frame('TWO')
    await screen.findByTestId('scan-result')
    expect(sent()).toEqual(['ONE', 'TWO'])

    // Brought back later, the first ticket is checked again.
    next()
    await frame('ONE', 5000)
    expect(sent()).toEqual(['ONE', 'TWO', 'ONE'])
  })

  it('has no name lookup while that feature is off', () => {
    render(<Scanner events={events} />)
    expect(screen.queryByRole('region', { name: 'Find a ticket' })).toBeNull()
    expect(screen.getByText(/An admin can search their name/)).toBeTruthy()
  })

  it('lets someone in from the name lookup', async () => {
    const ticket = { id: '7', name: 'Sam Fan', email: 's•••@example.com', tier: 'GA', status: 'valid' }
    const mock = vi.fn(async (url: string, _init: RequestInit) => {
      const body = url === '/api/door/search' ? { tickets: [ticket], more: false } : { result: 'ok', message: 'Welcome! Sam Fan' }
      return { ok: true, status: 200, json: async () => body }
    })
    vi.stubGlobal('fetch', mock)
    render(<Scanner events={events} defaultEventId="2" lookup />)
    fireEvent.change(screen.getByLabelText(/Find them by name or email/), { target: { value: 'sam' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Let in Sam Fan, GA' }))
    expect((await screen.findByTestId('scan-result')).dataset.result).toBe('ok')
    expect(JSON.parse(mock.mock.calls[1][1].body as string)).toEqual({ ticketId: '7', eventId: '2' })
    // The list shows they're in, so nobody lets them in twice.
    expect(await screen.findByText('Already in')).toBeTruthy()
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
