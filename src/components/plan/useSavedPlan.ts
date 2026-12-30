'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'clash' | 'refused'

type Options<T> = {
  url: string
  initial: T
  /** The version `initial` is, 0 when nothing has been saved. */
  rev: number
  /** Check for changes made on other phones this often, in ms. Off when missing. */
  refreshMs?: number
}

/** How long to wait after the last change before saving, and before trying again with no signal. */
const SETTLE_MS = 600
const RETRY_MS = 5000

/**
 * Keeps a plan on screen and saves it by itself. If someone else saved first, their version is
 * shown instead of being overwritten; with no signal it keeps the change and keeps trying.
 */
export function useSavedPlan<T>({ url, initial, rev: firstRev, refreshMs }: Options<T>) {
  const [value, setValue] = useState(initial)
  const [state, setState] = useState<SaveState>('idle')
  const [error, setError] = useState('')
  const [rev, setRevState] = useState(firstRev)

  const latest = useRef(initial)
  const revRef = useRef(firstRev)
  const unsaved = useRef(false)
  const busy = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const gone = useRef(false)

  const show = useCallback((next: T, nextRev: number) => {
    latest.current = next
    revRef.current = nextRev
    setValue(next)
    setRevState(nextRev)
  }, [])

  const save = useCallback(async function send(): Promise<void> {
    if (busy.current || !unsaved.current) return
    busy.current = true
    unsaved.current = false
    setState('saving')
    let wait = 0
    try {
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ value: latest.current, rev: revRef.current }),
      })
      if (res.status >= 500) throw new Error('try again')
      const data = (await res.json()) as { rev?: number; value?: T; error?: string }
      if (res.ok) {
        revRef.current = data.rev!
        setRevState(data.rev!)
        setError('')
        setState('saved')
      } else if (res.status === 409) {
        unsaved.current = false
        show(data.value as T, data.rev!)
        setState('clash')
      } else {
        // Trying again won't help: the login ran out, or something typed isn't allowed.
        setError(data.error ?? 'This could not be saved.')
        setState('refused')
      }
    } catch {
      unsaved.current = true
      setState('offline')
      wait = RETRY_MS
    }
    busy.current = false
    if (unsaved.current && !gone.current) timer.current = setTimeout(() => void send(), wait)
  }, [url, show])

  const change = useCallback(
    (next: T) => {
      latest.current = next
      unsaved.current = true
      setValue(next)
      // Never "Saved" while there is something that isn't.
      setState('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void save(), SETTLE_MS)
    },
    [save],
  )

  // Leaving the tab straight after a change still saves it; closing the page asks first.
  useEffect(() => {
    gone.current = false
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved.current || busy.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      gone.current = true
      window.removeEventListener('beforeunload', warn)
      clearTimeout(timer.current)
      void save()
    }
  }, [save])

  useEffect(() => {
    if (!refreshMs) return
    const check = async () => {
      if (document.visibilityState !== 'visible' || unsaved.current || busy.current) return
      try {
        const res = await fetch(url, { credentials: 'include' })
        const data = (await res.json()) as { rev: number; value: T }
        // Something may have been changed here while that was on its way.
        if (res.ok && data.rev > revRef.current && !unsaved.current && !busy.current) show(data.value, data.rev)
      } catch {
        // No signal: the next check may get through.
      }
    }
    const id = setInterval(() => void check(), refreshMs)
    const onShow = () => void check()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [url, refreshMs, show])

  return { value, rev, change, state, error }
}

export const SAVE_TEXT: Record<SaveState, string> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Saved',
  offline: 'No connection. Your change is kept here and will save when it’s back.',
  clash: 'Someone else changed this a moment ago, so you’re now seeing their version. Make your change again if it’s missing.',
  refused: '',
}
