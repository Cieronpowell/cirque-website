'use client'

import { useId, useState } from 'react'

import { MAX_SET, offsetFrom, timeValue, type RunItem } from '@/lib/plan/runSheet'

type Props = {
  item: RunItem
  /** The event's start, as minutes past midnight. */
  clock: number
  isNew?: boolean
  onSave: (next: RunItem, ripple: boolean) => void
  onCancel: () => void
  onRemove?: () => void
  onMove?: (by: -1 | 1) => void
}

/** The boxes for one line of the run sheet. Nothing changes until Done. */
export function ItemEditor({ item, clock, isNew, onSave, onCancel, onRemove, onMove }: Props) {
  const isSet = item.kind === 'set'
  const [title, setTitle] = useState(item.title)
  const [length, setLength] = useState(String(item.length))
  const [who, setWho] = useState(item.who ?? '')
  const [note, setNote] = useState(item.note ?? '')
  const [teamOnly, setTeamOnly] = useState(Boolean(item.teamOnly))
  const [ripple, setRipple] = useState(true)
  const [error, setError] = useState('')
  const errorId = useId()
  // Moving a set up or down changes its time while this is open.
  const [typedTime, setTypedTime] = useState<string | null>(null)
  const time = typedTime ?? timeValue(item.start, clock)

  const done = () => {
    const start = offsetFrom(time, clock)
    const minutes = Number(length)
    if (!title.trim()) return setError(isSet ? 'Who is playing?' : 'What needs doing?')
    if (start === null) return setError('Pick a time.')
    if (isSet && (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_SET)) return setError('How long is the set? Use minutes, up to 720.')
    onSave(
      { ...item, title: title.trim(), start, length: isSet ? minutes : 0, who: who.trim() || undefined, note: note.trim() || undefined, teamOnly: teamOnly || undefined },
      ripple,
    )
  }

  return (
    // Not a <form>, so Enter can't reach Payload's own.
    <div
      className="plan-editor"
      role="group"
      aria-label={isNew ? (isSet ? 'New set' : 'New job') : `Edit ${item.title}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') {
          e.preventDefault()
          done()
        }
      }}
    >
      <label className="cirque-field">
        <span>{isSet ? 'Who is playing' : 'What needs doing'}</span>
        <input type="text" value={title} maxLength={100} autoFocus={isNew} aria-describedby={error ? errorId : undefined} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="plan-pair">
        <label className="cirque-field">
          <span>{isSet ? 'Starts' : 'Time'}</span>
          <input type="time" value={time} onChange={(e) => setTypedTime(e.target.value)} />
        </label>
        {isSet && (
          <label className="cirque-field">
            <span>Minutes</span>
            <input type="number" inputMode="numeric" min={1} max={MAX_SET} step={5} value={length} onChange={(e) => setLength(e.target.value)} />
          </label>
        )}
      </div>
      {!isSet && (
        <label className="cirque-field">
          <span>Who does it</span>
          <input type="text" value={who} maxLength={100} onChange={(e) => setWho(e.target.value)} />
        </label>
      )}
      <label className="cirque-field">
        <span>Note</span>
        <input type="text" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      {isSet && !isNew && (
        <label className="plan-check">
          <input type="checkbox" checked={ripple} onChange={(e) => setRipple(e.target.checked)} />
          <span>Move everything after it too</span>
        </label>
      )}
      <label className="plan-check">
        <input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} />
        <span>Team only: keep it off the crew link and the event page</span>
      </label>
      {error && (
        <p id={errorId} role="alert" className="cirque-error">
          {error}
        </p>
      )}
      <div className="plan-buttons">
        <button type="button" className="cirque-button" onClick={done}>
          Done
        </button>
        <button type="button" className="cirque-button cirque-button--ghost" onClick={onCancel}>
          Cancel
        </button>
        {onMove && (
          <>
            <button type="button" className="cirque-button cirque-button--ghost" onClick={() => (setTypedTime(null), onMove(-1))}>
              Play earlier
            </button>
            <button type="button" className="cirque-button cirque-button--ghost" onClick={() => (setTypedTime(null), onMove(1))}>
              Play later
            </button>
          </>
        )}
        {onRemove && (
          <button type="button" className="plan-remove" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
    </div>
  )
}
