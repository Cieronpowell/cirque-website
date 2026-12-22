'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useState } from 'react'

const names = (list: string[]) => (list.length > 5 ? `${list.slice(0, 5).join(', ')} and ${list.length - 5} more` : list.join(', '))
const reloadPage = () => window.location.reload()

/** Type or paste a whole guest list on the event, instead of adding people one form at a time. */
export function AddGuests({ reload = reloadPage }: { reload?: () => void }) {
  const { id } = useDocumentInfo()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [added, setAdded] = useState(false)
  if (!id) return <p className="cirque-muted">Save the event first, then add its guests here.</p>

  async function add() {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch(`/api/guest-list/${id}/add`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ names: text }),
      })
      const data = (await res.json()) as { ok?: boolean; added?: number; skipped?: string[]; error?: string }
      if (!data.ok) return setMessage(data.error ?? 'Something went wrong. Check the list below before adding again.')
      const skipped = data.skipped?.length ? ` Already on the list: ${names(data.skipped)}.` : ''
      setMessage(`Added ${data.added} ${data.added === 1 ? 'guest' : 'guests'}.${skipped}`)
      setText('')
      if (data.added) setAdded(true)
    } catch {
      setMessage('No connection. Check the list below before adding again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cirque-add-guests">
      <label className="cirque-field">
        <span>Add guests</span>
        <textarea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-describedby="add-guests-help"
          placeholder={'Sam Lee\nAlex Roy +2\nJo Park +1, with DJ Nova'}
        />
      </label>
      <p id="add-guests-help" className="cirque-muted">
        One person per line. Add +2 if they can bring two people, and a comma for a note the door will see.
      </p>
      <div className="cirque-row">
        {/* type="button": this sits inside the event's own form, which must not save. */}
        <button type="button" className="cirque-button" disabled={busy || !text.trim()} onClick={() => void add()}>
          {busy ? 'Adding…' : 'Add to guest list'}
        </button>
        {added && (
          <button type="button" className="btn btn--style-secondary" onClick={reload}>
            Refresh the list
          </button>
        )}
      </div>
      <p role="status">{message}</p>
    </div>
  )
}
