'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Log in for door staff (and admins) without going through the admin panel. */
export function DoorLogin() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      aria-label="Door login"
      className="mx-auto grid max-w-sm gap-3"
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
        else setError(res ? 'Wrong email or password.' : 'No connection.')
      }}
    >
      <label className="grid gap-1 text-sm">
        Email
        <input name="email" type="email" required autoComplete="username" className="rounded-sm border-2 border-circus bg-cream px-3 py-2" />
      </label>
      <label className="grid gap-1 text-sm">
        Password
        <input name="password" type="password" required autoComplete="current-password" className="rounded-sm border-2 border-circus bg-cream px-3 py-2" />
      </label>
      <p role="alert" className="min-h-5 text-sm text-circus">
        {error}
      </p>
      <button type="submit" disabled={busy} className="tracked rounded-sm bg-circus px-6 py-3 font-bold text-cream disabled:opacity-60">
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
      className="tracked text-xs underline"
      onClick={async () => {
        await fetch('/api/users/logout', { method: 'POST', credentials: 'include' }).catch(() => null)
        router.refresh()
      }}
    >
      Log out
    </button>
  )
}
