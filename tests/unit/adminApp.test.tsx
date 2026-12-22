import { existsSync, readFileSync } from 'node:fs'

import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Payload } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminApp } from '@/components/admin/AdminApp'
import { AdminAppSetup, InstallAdminTip } from '@/components/admin/AdminAppSetup'

function define(target: object, key: string, value: unknown) {
  Object.defineProperty(target, key, { value, configurable: true })
}

function setVisibility(state: 'visible' | 'hidden') {
  define(document, 'visibilityState', state)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

const offerInstall = () => {
  const prompt = vi.fn().mockResolvedValue(undefined)
  act(() => void window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt })))
  return prompt
}

beforeEach(() => localStorage.clear())

afterEach(() => {
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
  Reflect.deleteProperty(navigator, 'standalone')
  Reflect.deleteProperty(navigator, 'serviceWorker')
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('AdminApp', () => {
  const payloadWith = (enabled: string[]) => ({ findGlobal: async () => ({ enabled }) }) as unknown as Payload

  it.each([
    ['on', ['adminApp'], 1],
    ['off', [], 0],
  ])('with the feature %s, always shows the page and links the manifest accordingly', async (_, enabled, links) => {
    render(await AdminApp({ payload: payloadWith(enabled), children: <p>Page</p> }))
    expect(screen.getByText('Page')).toBeTruthy()
    expect(document.querySelectorAll('link[rel="manifest"][href="/admin.webmanifest"]')).toHaveLength(links)
    expect(document.querySelectorAll('link[rel="apple-touch-icon"]')).toHaveLength(links)
  })
})

describe('AdminAppSetup', () => {
  it('registers the service worker for /admin only', () => {
    const register = vi.fn().mockResolvedValue({})
    define(navigator, 'serviceWorker', { register })
    render(<AdminAppSetup on />)
    expect(register).toHaveBeenCalledWith('/admin-sw.js', { scope: '/admin' })
  })

  it.each([
    ['/admin', 1],
    ['/', 0],
  ])('when switched off, a service worker for %s is removed %i times', async (scope, times) => {
    const register = vi.fn()
    const unregister = vi.fn().mockResolvedValue(true)
    const getRegistration = vi.fn().mockResolvedValue({ scope: `https://cirque.test${scope}`, unregister })
    define(navigator, 'serviceWorker', { register, getRegistration })
    render(<AdminAppSetup on={false} />)
    await act(async () => {})
    expect(getRegistration).toHaveBeenCalledWith('/admin')
    expect(unregister).toHaveBeenCalledTimes(times)
    expect(register).not.toHaveBeenCalled()
  })

  it('works in a browser without service workers', () => {
    expect(() => render(<AdminAppSetup on />)).not.toThrow()
  })

  it.each([
    ['/admin', true, 30, 1],
    ['/admin', true, 29, 0],
    ['/admin', false, 30, 0],
    // Never on a page that could hold unsaved changes.
    ['/admin/collections/events/1', true, 60, 0],
  ])('on %s (feature on: %s) after %i minutes in the background, reloads %i times', (path, on, minutes, times) => {
    window.history.replaceState(null, '', path)
    vi.useFakeTimers()
    const reload = vi.fn()
    render(<AdminAppSetup on={on} reload={reload} />)
    setVisibility('hidden')
    vi.setSystemTime(Date.now() + minutes * 60_000)
    setVisibility('visible')
    expect(reload).toHaveBeenCalledTimes(times)
  })
})

describe('InstallAdminTip', () => {
  it('tells iPhone users how to add it, until they say not now', () => {
    define(navigator, 'standalone', false)
    const first = render(<InstallAdminTip />)
    expect(screen.getByRole('region', { name: 'Use the admin as an app' }).textContent).toContain('Add to Home Screen')
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(first.container.innerHTML).toBe('')
    first.unmount()
    expect(render(<InstallAdminTip />).container.innerHTML).toBe('')
  })

  it('shows nothing inside the installed app', () => {
    define(navigator, 'standalone', true)
    expect(render(<InstallAdminTip />).container.innerHTML).toBe('')
  })

  it('still offers to install when the browser asked on an earlier page, such as login', () => {
    render(<AdminAppSetup on />)
    const prompt = offerInstall()
    render(<InstallAdminTip />)
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull()
  })

  it('goes away once the app is installed another way', () => {
    render(<InstallAdminTip />)
    offerInstall()
    expect(screen.getByRole('button', { name: 'Install app' })).toBeTruthy()
    act(() => void window.dispatchEvent(new Event('appinstalled')))
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull()
  })
})

describe('admin.webmanifest', () => {
  const read = (name: string) => JSON.parse(readFileSync(`public/${name}.webmanifest`, 'utf8'))
  const admin = read('admin')
  const door = read('door')

  it('opens the admin full screen and stays inside /admin', () => {
    expect(admin).toMatchObject({ start_url: '/admin', scope: '/admin', display: 'standalone' })
  })

  it('can sit next to the door scanner on one phone without being mixed up', () => {
    for (const key of ['id', 'name', 'short_name', 'scope']) expect(admin[key], key).not.toBe(door[key])
    expect(admin.icons[0].src).not.toBe(door.icons[0].src)
  })

  it('has icons that exist at the size they claim', () => {
    expect(admin.icons.length).toBeGreaterThan(0)
    for (const icon of admin.icons) {
      expect(existsSync(`public${icon.src}`), icon.src).toBe(true)
      // PNG width is a 32-bit number at byte 16.
      const width = readFileSync(`public${icon.src}`).readUInt32BE(16)
      expect(`${width}x${width}`).toBe(icon.sizes)
    }
  })
})
