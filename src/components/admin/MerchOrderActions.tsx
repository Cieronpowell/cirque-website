'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

/** Hand over, resend and refund buttons on a merch order. */
export function MerchOrderActions() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([fields]) => fields.status?.value as string | undefined)
  const handover = useFormFields(([fields]) => fields.handover?.value as string | undefined)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [refunding, setRefunding] = useState(false)
  const [reason, setReason] = useState('')
  if (!id || status !== 'paid') return null

  /** Runs an action. With no `done` message the page reloads to show the change. */
  async function post(path: string, body: object = {}, done?: string) {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch(`/api/merch-orders-admin/${id}/${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!data.ok) setMessage(data.error ?? 'Something went wrong.')
      else if (done) setMessage(done)
      else window.location.reload()
    } catch {
      setMessage('No connection. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const waiting = handover !== 'done'
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 24 }}>
      <button
        type="button"
        className={`btn btn--size-medium ${waiting ? 'btn--style-primary' : 'btn--style-secondary'}`}
        disabled={busy}
        onClick={() => post('handover', { done: waiting })}
      >
        {waiting ? 'Mark as handed over' : 'Undo handed over'}
      </button>
      <button type="button" className="btn btn--size-medium btn--style-secondary" disabled={busy} onClick={() => post('resend', {}, 'Confirmation emailed again.')}>
        Resend confirmation
      </button>
      {!refunding ? (
        <button type="button" className="btn btn--size-medium btn--style-secondary" disabled={busy} onClick={() => setRefunding(true)}>
          Refund order
        </button>
      ) : (
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label>
            Reason <input value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Refund reason" />
          </label>
          <button type="button" className="btn btn--size-medium btn--style-primary" disabled={busy || !reason.trim()} onClick={() => post('refund', { reason })}>
            Confirm full refund
          </button>
          <button type="button" className="btn btn--size-medium btn--style-secondary" onClick={() => setRefunding(false)}>
            Cancel
          </button>
          <span>Refunds the whole order through Square and puts the items back in stock.</span>
        </span>
      )}
      {message && <span role="status">{message}</span>}
    </div>
  )
}
