'use client'

import { useState } from 'react'

import type { DoorTicket } from '@/lib/ticketing/doorSearch'

type Outcome = 'ok' | 'already' | 'invalid' | 'unknown'

/** Finds someone who doesn't have their QR code by name or email, and lets them in from the list. */
export function TicketLookup({
  eventId,
  onLetIn,
}: {
  eventId: string
  /** Checks the ticket in, shows the result, and says how it went (undefined if it didn't run). */
  onLetIn: (ticketId: string) => Promise<Outcome | undefined>
}) {
  const [query, setQuery] = useState('')
  const [tickets, setTickets] = useState<DoorTicket[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const search = async () => {
    setBusy(true)
    setTickets([])
    setMessage('Searching…')
    const res = await fetch('/api/door/search', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, eventId }),
    }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as { tickets?: DoorTicket[]; more?: boolean; error?: string } | null
    setBusy(false)
    if (!res) return setMessage('No connection. Try again.')
    if (res.status === 401) return setMessage('You have been logged out. Refresh this page and log in again.')
    if (!res.ok || !data?.tickets) return setMessage(data?.error ?? 'Something went wrong. Try again.')
    setTickets(data.tickets)
    const n = data.tickets.length
    if (!n) setMessage('No tickets found for this event. Check the spelling, or try their email.')
    else if (data.more) setMessage(`Showing the first ${n}. Type more to narrow it down.`)
    else setMessage(`${n} ${n === 1 ? 'ticket' : 'tickets'} found.`)
  }

  const letIn = async (id: string) => {
    const outcome = await onLetIn(id)
    if (outcome === 'ok' || outcome === 'already')
      setTickets((all) => all.map((t) => (t.id === id ? { ...t, status: 'checked-in' } : t)))
  }

  return (
    <section aria-label="Find a ticket" className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy) void search()
        }}
      >
        <label htmlFor="ticket-lookup" className="text-sm font-semibold text-neutral-400">
          No QR code? Find them by name or email
        </label>
        <div className="flex gap-2">
          <input
            id="ticket-lookup"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="min-w-0 flex-1 rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-lg text-white"
          />
          <button type="submit" className="rounded-xl bg-white px-6 text-lg font-bold text-black">
            Find
          </button>
        </div>
      </form>
      <p aria-live="polite" className="text-base text-neutral-300 empty:hidden">
        {message}
      </p>
      {tickets.length > 0 && (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {tickets.map((t) => (
            <li key={t.id} className="flex items-center gap-3 rounded-xl border border-neutral-700 p-4">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <div className="text-lg font-bold text-white">{t.name}</div>
                <div className="text-base text-neutral-300">{t.tier}</div>
                <div className="text-sm text-neutral-400">{t.email}</div>
              </div>
              {t.status === 'valid' ? (
                <button
                  type="button"
                  aria-label={`Let in ${t.name}, ${t.tier}`}
                  className="shrink-0 rounded-xl bg-white px-5 py-4 text-lg font-bold text-black"
                  onClick={() => void letIn(t.id)}
                >
                  Let in
                </button>
              ) : (
                <span className={`shrink-0 text-base font-bold ${t.status === 'void' ? 'text-red-400' : 'text-amber-400'}`}>
                  {t.status === 'void' ? 'Void' : 'Already in'}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
