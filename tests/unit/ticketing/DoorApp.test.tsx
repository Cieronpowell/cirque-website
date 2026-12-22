import { existsSync, readFileSync } from 'node:fs'

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DoorApp, InstallTip } from '@/components/tickets/DoorApp'

function define(target: object, key: string, value: unknown) {
  Object.defineProperty(target, key, { value, configurable: true })
}

function setVisibility(state: 'visible' | 'hidden') {
  define(document, 'visibilityState', state)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(navigator, 'standalone')
  Reflect.deleteProperty(navigator, 'serviceWorker')
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('DoorApp', () => {
  it('registers the service worker for /door only', () => {
    const register = vi.fn().mockResolvedValue({})
    define(navigator, 'serviceWorker', { register })
    render(<DoorApp />)
    expect(register).toHaveBeenCalledWith('/door-sw.js', { scope: '/door' })
  })

  it('works in a browser without service workers', () => {
    expect(() => render(<DoorApp />)).not.toThrow()
  })

  it.each([
    [29, 0],
    [30, 1],
  ])('after %i minutes in the background, reloads %i times', (minutes, times) => {
    vi.useFakeTimers()
    const reload = vi.fn()
    render(<DoorApp reload={reload} />)
    setVisibility('hidden')
    vi.setSystemTime(Date.now() + minutes * 60_000)
    setVisibility('visible')
    expect(reload).toHaveBeenCalledTimes(times)
  })
})

describe('InstallTip', () => {
  it('tells iPhone users how to add it to the home screen', () => {
    define(navigator, 'standalone', false)
    render(<InstallTip />)
    expect(screen.getByRole('region', { name: 'Install the app' }).textContent).toContain('Add to Home Screen')
  })

  it('shows nothing inside the installed app', () => {
    define(navigator, 'standalone', true)
    const { container } = render(<InstallTip />)
    expect(container.innerHTML).toBe('')
  })

  it('offers an install button where the browser supports it, once', () => {
    const { container } = render(<InstallTip />)
    expect(container.innerHTML).toBe('')
    const prompt = vi.fn().mockResolvedValue(undefined)
    act(() => void window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt })))
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledOnce()
    expect(container.innerHTML).toBe('')
  })
})

describe('"No connection" page', () => {
  it('keeps trying once the phone says it is online, as the first try can still fail', () => {
    vi.useFakeTimers()
    const script = /<script>(.*)<\/script>/s.exec(readFileSync('public/door-sw.js', 'utf8'))![1]
    const phone = { onLine: false }
    const reload = vi.fn()
    const listeners: Record<string, () => void> = {}
    new Function('addEventListener', 'navigator', 'location', script)(
      (type: string, fn: () => void) => (listeners[type] = fn),
      phone,
      { reload },
    )
    vi.advanceTimersByTime(10_000)
    expect(reload).not.toHaveBeenCalled()

    // The page came back after a failed try: online already, so no "online" event is coming.
    phone.onLine = true
    vi.advanceTimersByTime(2_000)
    expect(reload).toHaveBeenCalledOnce()
    // A slow reload isn't cut short by another one.
    listeners.online()
    vi.advanceTimersByTime(10_000)
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('door.webmanifest', () => {
  const manifest = JSON.parse(readFileSync('public/door.webmanifest', 'utf8'))

  it('uses the brand name, short enough to fit under the home screen icon', () => {
    expect(manifest.name).toBe('The Cirque Door')
    expect(manifest.short_name).toBe('The Cirque')
  })

  it('opens the scanner full screen and stays inside /door', () => {
    expect(manifest).toMatchObject({ start_url: '/door', scope: '/door', display: 'standalone' })
  })

  it('has icons that exist at the size they claim', () => {
    expect(manifest.icons.length).toBeGreaterThan(0)
    for (const icon of manifest.icons) {
      expect(existsSync(`public${icon.src}`), icon.src).toBe(true)
      // PNG width is a 32-bit number at byte 16.
      const width = readFileSync(`public${icon.src}`).readUInt32BE(16)
      expect(`${width}x${width}`).toBe(icon.sizes)
    }
  })
})
