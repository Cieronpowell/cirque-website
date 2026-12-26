'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

type State = 'ready' | 'busy' | 'done' | 'failed'

const MESSAGES: Record<State, string> = {
  ready: '',
  busy: 'This can take a minute. Keep this page open.',
  done: 'Done. The new copy is in the list.',
  failed: "That didn't work. Nothing on the site has changed. Try again in a minute.",
}

/** Saves a copy of everything right away, for just before a big change. */
export function BackUpNow() {
  const router = useRouter()
  const [state, setState] = useState<State>('ready')

  const start = async () => {
    if (state === 'busy') return
    setState('busy')
    const ok = await fetch('/api/backups/now', { method: 'POST' }).then(
      (r) => r.ok,
      () => false,
    )
    setState(ok ? 'done' : 'failed')
    router.refresh()
  }

  return (
    <div className="cirque-backups__now">
      {/* aria-disabled, not disabled, so the keyboard doesn't lose its place. */}
      <button type="button" className="cirque-button" aria-disabled={state === 'busy'} onClick={start}>
        {state === 'busy' ? 'Backing up…' : 'Back up now'}
      </button>
      <p role="status" className={state === 'failed' ? 'cirque-error' : 'cirque-muted'}>
        {MESSAGES[state]}
      </p>
    </div>
  )
}
