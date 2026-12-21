import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { StayLoggedIn } from '@/components/tickets/StayLoggedIn'

const router = { refresh: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const MINUTE = 60_000
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

function answer(status: number) {
  const mock = vi.fn().mockResolvedValue({ ok: status < 400, status })
  vi.stubGlobal('fetch', mock)
  return mock
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  router.refresh.mockReset()
})

describe('StayLoggedIn', () => {
  it('renews the login when the scanner opens and every 30 minutes', async () => {
    const fetch = answer(200)
    render(<StayLoggedIn />)
    await wait(0)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('/api/users/refresh-token', { method: 'POST', credentials: 'include' })
    await wait(29 * MINUTE)
    expect(fetch).toHaveBeenCalledTimes(1)
    await wait(2 * MINUTE)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('renews on return from the background, where timers stop', async () => {
    const fetch = answer(200)
    render(<StayLoggedIn />)
    await wait(0)
    vi.setSystemTime(Date.now() + 45 * MINUTE)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await wait(0)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('tries again a minute later without signal, and stays on the scanner', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('offline'))
    vi.stubGlobal('fetch', fetch)
    render(<StayLoggedIn />)
    await wait(0)
    await wait(MINUTE)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('shows the login form when the login has already run out', async () => {
    answer(403)
    render(<StayLoggedIn />)
    await wait(0)
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })

  it('stops once the scanner closes', async () => {
    const fetch = answer(200)
    const { unmount } = render(<StayLoggedIn />)
    await wait(0)
    unmount()
    await wait(60 * MINUTE)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
