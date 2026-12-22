'use client'

import { useState } from 'react'

import type { DoorTicket } from '@/lib/ticketing/doorSearch'
import type { DoorGuest } from '@/lib/ticketing/guestList'

type Outcome = { result: 'ok' | 'already' | 'invalid' | 'unknown'; arrived?: number }

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const letInButton = 'shrink-0 rounded-xl bg-white px-5 py-4 text-lg font-bold text-black'

/** Finds someone on the guest list, or without their QR code, by name or email, and lets them in from the list. */
export function TicketLookup({
  eventId,
  onLetIn,
  onLetInGuest,
  lookup = true,
  guestList = false,
}: {
  eventId: string
  /** Whether the search covers tickets (the `doorLookup` feature). */
  lookup?: boolean
  /** Whether it covers the guest list (the `guestList` feature). */
  guestList?: boolean
  /** Checks the ticket in, shows the result, and says how it went (undefined if it didn't run). */
  onLetIn: (ticketId: string) => Promise<Outcome | undefined>
  /** The same for `count` people from one guest list entry. */
  onLetInGuest: (guestId: string, count: number) => Promise<Outcome | undefined>
}) {
  const [query, setQuery] = useState('')
  const [tickets, setTickets] = useState<DoorTicket[]>([])
  const [guests, setGuests] = useState<DoorGuest[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const search = async () => {
    setBusy(true)
    setTickets([])
    setGuests([])
    setMessage('Searching…')
    const res = await fetch('/api/door/search', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, eventId }),
    }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as { tickets?: DoorTicket[]; guests?: DoorGuest[]; more?: boolean; error?: string } | null
    setBusy(false)
    if (!res) return setMessage('No connection. Try again.')
    if (res.status === 401) return setMessage('You have been logged out. Refresh this page and log in again.')
    if (!res.ok || !data?.tickets) return setMessage(data?.error ?? 'Something went wrong. Try again.')
    setTickets(data.tickets)
    const onList = data.guests ?? []
    setGuests(onList)
    const found = [
      onList.length ? count(onList.length, 'guest') : '',
      data.tickets.length ? count(data.tickets.length, 'ticket') : '',
    ].filter(Boolean)
    if (!found.length) {
      const kinds = [lookup && 'tickets', guestList && 'guests'].filter(Boolean).join(' or ')
      setMessage(`No ${kinds} found for this event. Check the spelling${lookup ? ', or try their email' : ''}.`)
    }
    else if (data.more) setMessage(`Showing the first ${found.join(' and ')}. Type more to narrow it down.`)
    else setMessage(`${found.join(' and ')} found.`)
  }

  const letIn = async (id: string) => {
    const outcome = await onLetIn(id)
    if (outcome?.result === 'ok' || outcome?.result === 'already')
      setTickets((all) => all.map((t) => (t.id === id ? { ...t, status: 'checked-in' } : t)))
  }

  const letInGuest = async (id: string, people: number) => {
    const arrived = (await onLetInGuest(id, people))?.arrived
    if (arrived !== undefined) setGuests((all) => all.map((g) => (g.id === id ? { ...g, arrived } : g)))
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
          {lookup
            ? `${guestList ? 'Guest list, or no QR code?' : 'No QR code?'} Find them by name or email`
            : 'On the guest list? Find them by name'}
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
      {guests.length > 0 && (
        <ul aria-label="Guest list" className="grid gap-2">
          {guests.map((g) => {
            const left = g.size - g.arrived
            return (
              <li key={g.id} className="grid gap-3 rounded-xl border border-neutral-700 p-4">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1 break-words">
                    <div className="text-lg font-bold text-white">{g.name}</div>
                    <div className="text-base text-neutral-300">
                      Guest list{g.size > 1 && ` · ${g.arrived} of ${g.size} in`}
                    </div>
                    {g.note && <div className="text-sm text-neutral-400">{g.note}</div>}
                  </div>
                  {left <= 0 && <span className="shrink-0 text-base font-bold text-amber-400">Already in</span>}
                  {left === 1 && (
                    <button type="button" aria-label={`Let in ${g.name}, guest list`} className={letInButton} onClick={() => void letInGuest(g.id, 1)}>
                      Let in
                    </button>
                  )}
                </div>
                {/* A group doesn't always arrive together. */}
                {left > 1 && (
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" aria-label={`Let in 1 for ${g.name}`} className={letInButton} onClick={() => void letInGuest(g.id, 1)}>
                      Let in 1
                    </button>
                    <button type="button" aria-label={`Let in all ${left} for ${g.name}`} className={letInButton} onClick={() => void letInGuest(g.id, left)}>
                      Let in all {left}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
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
                  className={letInButton}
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
