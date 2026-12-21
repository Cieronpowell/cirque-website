import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DoorLogin, DoorLogout } from '@/components/tickets/DoorLogin'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

afterEach(() => {
  vi.unstubAllGlobals()
  refresh.mockReset()
})

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'door@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } })
  fireEvent.submit(screen.getByRole('form', { name: 'Door login' }))
}

describe('DoorLogin', () => {
  it('uses plain styling, not the circus theme', () => {
    const { container } = render(<DoorLogin />)
    expect(container.innerHTML).not.toMatch(/circus|cream|tracked/)
  })

  it('refreshes the page after a good login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    render(<DoorLogin />)
    fillAndSubmit()
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('shows an error for a wrong password', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ errors: [{ name: 'AuthenticationError' }] }) }))
    render(<DoorLogin />)
    fillAndSubmit()
    expect(await screen.findByText('Wrong email or password.')).toBeTruthy()
  })
})

describe('DoorLogin after too many tries', () => {
  it('says the login is locked rather than that the password is wrong', async () => {
    const body = { errors: [{ name: 'LockedAuth', message: 'This user is locked due to having too many failed login attempts.' }] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => body }))
    render(<DoorLogin />)
    fillAndSubmit()
    expect(await screen.findByText(/Too many wrong tries/)).toBeTruthy()
  })
})

describe('DoorLogout', () => {
  it('logs out and refreshes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    render(<DoorLogout />)
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/users/logout')
  })
})
