'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

import { MERCH_SIZES } from '../../lib/merch/sizes'

/** Hand over, resend, swap size and refund buttons on a merch order. */
export function MerchOrderActions() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([fields]) => fields.status?.value as string | undefined)
  const handover = useFormFields(([fields]) => fields.handover?.value as string | undefined)
  // As text, so the form only redraws this when the items change.
  const itemsJson = useFormFields(([fields]) => {
    const value = (i: number, key: string) => fields[`items.${i}.${key}`]?.value as string | undefined
    const out = []
    for (let i = 0; value(i, 'id'); i++) out.push({ id: value(i, 'id')!, name: value(i, 'name') ?? '', size: value(i, 'size') ?? '' })
    return JSON.stringify(out.filter((item) => item.size && item.size !== 'One size'))
  })
  const items = JSON.parse(itemsJson) as Array<{ id: string; name: string; size: string }>
  const [swapping, setSwapping] = useState(false)
  const [itemId, setItemId] = useState('')
  const [size, setSize] = useState('')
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

  const item = items.find((i) => i.id === itemId) ?? items[0]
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
      {items.length > 0 && !swapping && (
        <button type="button" className="btn btn--size-medium btn--style-secondary" disabled={busy} onClick={() => setSwapping(true)}>
          Swap a size
        </button>
      )}
      {swapping && item && (
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label>
            Swap{' '}
            <select value={item.id} onChange={(e) => setItemId(e.target.value)} aria-label="Item to swap">
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.size})
                </option>
              ))}
            </select>
          </label>
          <label>
            for{' '}
            <select value={size} onChange={(e) => setSize(e.target.value)} aria-label="New size">
              <option value="">Pick a size</option>
              {MERCH_SIZES.filter((s) => s !== 'One size' && s !== item.size).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn--size-medium btn--style-primary"
            disabled={busy || !size || size === item.size}
            onClick={() => post('size', { item: item.id, size })}
          >
            Confirm swap
          </button>
          <button type="button" className="btn btn--size-medium btn--style-secondary" onClick={() => setSwapping(false)}>
            Cancel
          </button>
        </span>
      )}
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
