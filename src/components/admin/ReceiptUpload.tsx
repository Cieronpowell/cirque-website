'use client'

import { useField } from '@payloadcms/ui'
import { useState, type DragEvent } from 'react'

const LOGGED_OUT = 'You’ve been logged out. Log in again in another tab, then try again.'

/**
 * Uploads a receipt as team only from its first moment. Payload's own upload box can't do that: the
 * file could be opened by its web address until the entry was saved. Hidden once there's a receipt.
 */
export function ReceiptUpload({ path = 'receipt' }: { path?: string }) {
  const { value, setValue, disabled } = useField<number | string | null>({ path })
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  if (value) return null
  const off = busy || Boolean(disabled)

  async function upload(file?: File) {
    if (!file || off) return
    setBusy(true)
    setError('')
    const form = new FormData()
    form.append('file', file)
    form.append('_payload', JSON.stringify({ alt: `Receipt: ${file.name}`, private: true }))
    try {
      const res = await fetch('/api/media', { method: 'POST', body: form, credentials: 'same-origin' })
      if (res.ok) setValue(((await res.json()) as { doc: { id: number } }).doc.id)
      else if (res.status === 401 || res.status === 403) setError(LOGGED_OUT)
      else if (res.status === 413) setError('This file is too big.')
      else setError('This file didn’t upload. Try again.')
    } catch {
      setError('No connection. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void upload(e.dataTransfer.files[0])
  }

  return (
    <div className="cirque-receipt">
      <label
        className={`cirque-drop${dragging ? ' cirque-drop--over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <strong role="status">{busy ? 'Uploading…' : 'Add a receipt'}</strong>
        <span className="cirque-muted">Choose a photo or PDF, or drag one in here.</span>
        <input
          type="file"
          accept="image/*,application/pdf"
          disabled={off}
          onChange={(e) => {
            void upload(e.target.files?.[0])
            // So picking the same file again after a failure still counts as a change.
            e.target.value = ''
          }}
        />
      </label>
      {error && (
        <p className="cirque-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
