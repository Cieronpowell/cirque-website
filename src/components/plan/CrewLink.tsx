'use client'

import { useState } from 'react'

type Props = { eventId: number; title: string; siteUrl: string; firstKey: string | null; /** Whether the sheet has been saved, so there is something to share. */ ready: boolean }

/** Makes, shares and takes away the link DJs and crew open without a login. */
export function CrewLink({ eventId, title, siteUrl, firstKey, ready }: Props) {
  const [key, setKey] = useState(firstKey)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const url = key ? `${siteUrl}/run/${key}` : ''

  async function set(on: boolean) {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch(`/api/run-sheet/${eventId}/link`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ on }),
      })
      const data = (await res.json()) as { key?: string | null; error?: string }
      if (!res.ok) return setMessage(data.error ?? 'That didn’t work. Try again.')
      setKey(data.key ?? null)
      setMessage(on ? 'Link ready.' : 'The link no longer works.')
    } catch {
      setMessage('No connection. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    // The phone's own share sheet where there is one, else copy.
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title: `${title}: run sheet`, url })
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Copied. Paste it into your group chat.')
    } catch {
      setMessage('Press and hold the link above to copy it.')
    }
  }

  return (
    <section className="cirque-card" aria-labelledby="plan-link">
      <h2 id="plan-link">Crew link</h2>
      <p>DJs and crew see the set times and jobs on their phone with no login. It keeps itself up to date when you change the plan.</p>
      <p>Anyone with the link can read the names and notes on it. Tick “Team only” on a line to keep that line off.</p>
      {key ? (
        <>
          <a className="plan-url" href={url} target="_blank" rel="noreferrer">
            {url}
          </a>
          <div className="plan-buttons">
            <button type="button" className="cirque-button" onClick={() => void share()}>
              Share the link
            </button>
            <button type="button" className="cirque-button cirque-button--ghost" disabled={busy} onClick={() => void set(false)}>
              Turn it off
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="cirque-button" disabled={busy || !ready} onClick={() => void set(true)}>
          {busy ? 'Making it…' : 'Make a crew link'}
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  )
}
