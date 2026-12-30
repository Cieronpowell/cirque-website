'use client'

import { useState } from 'react'

type Props = {
  label: string
  hideLabel?: boolean
  value: number
  min?: number
  max?: number
  whole?: boolean
  /** Wait until they leave the box, for numbers that make no sense half typed. */
  whenDone?: boolean
  onChange: (value: number) => void
}

/** A number typed as text, so it can be empty or half finished without snapping back. */
export function NumberBox({ label, hideLabel, value, min = 0, max = 1_000_000, whole, whenDone, onChange }: Props) {
  // What's in the box while it is being typed in; otherwise it shows the real value.
  const [typed, setTyped] = useState<string | null>(null)
  const send = (text: string) => {
    const n = text.trim() === '' ? 0 : Number(text.replace(/[$,%\s]/g, ''))
    if (!Number.isFinite(n)) return
    const next = Math.min(max, Math.max(min, whole ? Math.round(n) : Math.round(n * 100) / 100))
    if (next !== value) onChange(next)
  }
  return (
    <label className="cirque-field">
      <span className={hideLabel ? 'plan-hidden' : undefined}>{label}</span>
      <input
        type="text"
        inputMode={whole ? 'numeric' : 'decimal'}
        value={typed ?? String(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setTyped(e.target.value)
          if (!whenDone) send(e.target.value)
        }}
        onBlur={() => {
          if (typed !== null) send(typed)
          setTyped(null)
        }}
      />
    </label>
  )
}
