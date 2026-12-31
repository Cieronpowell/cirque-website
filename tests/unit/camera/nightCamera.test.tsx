import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NightCamera } from '@/components/camera/NightCamera'

const takeShot = vi.hoisted(() => vi.fn())
vi.mock('@/lib/camera/film', () => ({ takeShot }))

const send = vi.fn()
const track = { stop: vi.fn(), getCapabilities: () => ({}), applyConstraints: vi.fn() }
const reply = (body: object, status = 200) => ({ ok: status < 400, status, json: async () => body })
const props = { sendTo: '/shots', taken: 0, readyWhen: 'Tuesday at noon' }

function stubCamera(getUserMedia: () => Promise<unknown>) {
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getUserMedia }, vibrate: vi.fn() }))
}

beforeEach(() => {
  takeShot.mockReset().mockResolvedValue(new Blob(['photo'], { type: 'image/jpeg' }))
  send.mockReset().mockResolvedValue(reply({ taken: 1 }))
  vi.stubGlobal('fetch', send)
  stubCamera(async () => ({ getVideoTracks: () => [track] }))
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined)
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 640 })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 480 })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const left = () => screen.getByTestId('shots-left').textContent
const wind = () => fireEvent.click(screen.getByRole('button', { name: /Wind on/ }))
const shutter = () => screen.getByRole('button', { name: 'Take a photo' })
const shoot = async () => act(async () => void fireEvent.click(shutter()))
async function open(taken = 0) {
  render(<NightCamera {...props} taken={taken} />)
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Open the camera' })))
}

describe('NightCamera', () => {
  it('has to be wound before every shot, and never shows the photo', async () => {
    await open()
    await shoot()
    expect(takeShot).not.toHaveBeenCalled()
    wind()
    await shoot()
    expect(takeShot).toHaveBeenCalledTimes(1)
    expect(left()).toContain('11')
    await shoot()
    expect(takeShot).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('img', { name: /photo/i })).toBeNull()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Got it. No peeking.'))
    expect(send).toHaveBeenCalledWith('/shots', expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ 'content-type': 'image/jpeg' }) }))
  })

  it('prints the date the photo was taken, not when the page was opened', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-07-18T06:50:00Z') })
    await open()
    wind()
    await shoot()
    vi.setSystemTime(new Date('2027-07-18T07:10:00Z'))
    wind()
    await shoot()
    expect(takeShot.mock.calls.map((c) => c[3])).toEqual(["17 7 '27", "18 7 '27"])
  })

  it('winds by dragging, part way at a time', async () => {
    await open()
    const wheel = screen.getByRole('button', { name: /Wind on/ })
    const drag = (from: number, to: number) => {
      fireEvent.pointerDown(wheel, { clientX: from })
      fireEvent.pointerMove(wheel, { clientX: to })
      fireEvent.pointerUp(wheel)
      fireEvent.click(wheel)
    }
    drag(0, 90)
    expect(shutter().getAttribute('aria-disabled')).toBe('true')
    drag(0, 90)
    expect(shutter().getAttribute('aria-disabled')).toBe('false')
  })

  it('keeps a photo and sends the same one again when the signal drops or the site is struggling', async () => {
    vi.useFakeTimers()
    send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply({}, 503))
    await open()
    wind()
    await shoot()
    expect(screen.getByRole('status').textContent).toContain('Sending 1 photo')
    await act(async () => void (await vi.advanceTimersByTimeAsync(4100)))
    await act(async () => void (await vi.advanceTimersByTimeAsync(4100)))
    expect(send).toHaveBeenCalledTimes(3)
    expect(new Set(send.mock.calls.map(([, init]) => init.headers['x-shot'])).size).toBe(1)
    expect(screen.getByRole('status').textContent).toBe('Got it. No peeking.')
  })

  it('stops when a friend used the last shot on another phone', async () => {
    send.mockResolvedValue(reply({ error: "That's the whole roll." }, 409))
    await open(9)
    wind()
    await shoot()
    await waitFor(() => expect(left()).toContain('0'))
    expect(screen.getByRole('status').textContent).toBe("That's the whole roll.")
  })

  it("uses the phone's own camera when the page can't", async () => {
    stubCamera(() => Promise.reject(new Error('refused')))
    vi.stubGlobal('createImageBitmap', async () => ({ width: 300, height: 400, close: vi.fn() }))
    await open()
    const input = screen.getByLabelText('Take a photo') as HTMLInputElement
    expect(input.disabled).toBe(true)
    wind()
    expect(input.disabled).toBe(false)
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'a.jpg')] } }))
    await waitFor(() => expect(left()).toContain('11'))
  })

  it('does not open with a full roll', () => {
    render(<NightCamera {...props} taken={12} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Tuesday at noon')).toBeTruthy()
  })

  it('lets go of the camera when the page closes', async () => {
    track.stop.mockClear()
    const { unmount } = render(<NightCamera {...props} />)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Open the camera' })))
    unmount()
    expect(track.stop).toHaveBeenCalled()
  })
})
