'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

/** Refund and resend buttons on an order. */
export function OrderActions() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([fields]) => fields.status?.value as string | undefined)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [refunding, setRefunding] = useState(false)
  const [reason, setReason] = useState('Event cancelled')
  if (!id) return null

  async function post(path: string, body?: object) {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch(`/api/orders-admin/${id}/${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      return data.ok ? null : (data.error ?? 'Something went wrong.')
    } catch {
      return 'No connection.'
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 24 }}>
      {(status === 'paid' || status === 'comp') && (
        <button
          type="button"
          className="cirque-button cirque-button--ghost"
          disabled={busy}
          onClick={async () => {
            const err = await post('resend')
            setMessage(err ?? 'Tickets emailed again.')
          }}
        >
          Resend tickets
        </button>
      )}
      {status === 'paid' && !refunding && (
        <button type="button" className="cirque-button cirque-button--ghost" disabled={busy} onClick={() => setRefunding(true)}>
          Refund order
        </button>
      )}
      {status === 'paid' && refunding && (
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="cirque-field">
            Reason
            <input value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Refund reason" />
          </label>
          <button
            type="button"
            className="cirque-button"
            disabled={busy || !reason.trim()}
            onClick={async () => {
              const err = await post('refund', { reason })
              if (err) setMessage(err)
              else window.location.reload()
            }}
          >
            Confirm full refund
          </button>
          <button type="button" className="cirque-button cirque-button--ghost" onClick={() => setRefunding(false)}>
            Cancel
          </button>
          <span>Refunds the whole order through Square and voids its tickets.</span>
        </span>
      )}
      {message && <span role="status">{message}</span>}
    </div>
  )
}
