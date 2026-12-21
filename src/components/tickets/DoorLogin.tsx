'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Five wrong passwords lock a login for ten minutes; say so, or the right password looks wrong too. */
async function loginError(res: Response) {
  const body = (await res.json().catch(() => null)) as { errors?: Array<{ name?: string; message?: string }> } | null
  const locked = body?.errors?.some((e) => e.name === 'LockedAuth' || /locked/i.test(e.message ?? ''))
  return locked ? 'Too many wrong tries. Wait 10 minutes, then try again.' : 'Wrong email or password.'
}

/** Log in for door staff (and admins) without going through the admin panel. */
export function DoorLogin() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      aria-label="Door login"
      className="grid grid-cols-[minmax(0,1fr)] gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        setBusy(true)
        setError('')
        const res = await fetch('/api/users/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: data.get('email'), password: data.get('password') }),
        }).catch(() => null)
        setBusy(false)
        if (res?.ok) router.refresh()
        else setError(res ? await loginError(res) : 'No connection.')
      }}
    >
      <label className="grid min-w-0 gap-1 text-sm font-semibold text-neutral-300">
        Email
        <input name="email" type="email" required autoComplete="username" className="w-full min-w-0 rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-lg text-white" />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold text-neutral-300">
        Password
        <input name="password" type="password" required autoComplete="current-password" className="w-full min-w-0 rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-lg text-white" />
      </label>
      <p role="alert" className="min-h-6 text-base font-semibold text-red-400">
        {error}
      </p>
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-white px-6 py-5 text-xl font-bold text-black disabled:opacity-60">
        Log in
      </button>
    </form>
  )
}

export function DoorLogout() {
  const router = useRouter()
  return (
    <button
      type="button"
      className="shrink-0 rounded-lg border border-neutral-600 px-3 py-2 text-sm font-semibold text-white"
      onClick={async () => {
        await fetch('/api/users/logout', { method: 'POST', credentials: 'include' }).catch(() => null)
        router.refresh()
      }}
    >
      Log out
    </button>
  )
}
