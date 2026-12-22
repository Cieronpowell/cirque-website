'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'

import type { DjOption } from '@/lib/admin/newEventOptions'
import { fileKey, MAX_PHOTOS_PER_REQUEST, PHOTO_TYPES, photoProblem, runPool, uniqueName } from '@/lib/admin/photoUpload'
import type { GalleryOption } from '@/lib/admin/photoUploadOptions'

type Item = {
  key: string
  file: File
  /** What it's saved as: the file's own name, unless another photo in the batch has it too. */
  name: string
  preview: string
  alt: string
  status: 'ready' | 'uploading' | 'done' | 'failed'
  id?: number
  error?: string
}

/** Two at a time: quick, but light enough for the server, which holds each photo in memory. */
const AT_ONCE = 2

const LOGGED_OUT = 'You’ve been logged out. Log in again in another tab, then try again.'
const photos = (n: number) => `${n} photo${n === 1 ? '' : 's'}`

/** Drop in many photos, describe and tag them together, and upload them all, into a gallery if wanted. */
export function PhotoUploader({
  galleries,
  djs,
  initialGalleryId = null,
}: {
  galleries: GalleryOption[]
  djs: DjOption[]
  initialGalleryId?: number | null
}) {
  const [items, setItems] = useState<Item[]>([])
  const [leftOut, setLeftOut] = useState<string[]>([])
  const [galleryId, setGalleryId] = useState<number | null>(initialGalleryId)
  const [alt, setAlt] = useState('')
  const [tagged, setTagged] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [altError, setAltError] = useState('')
  const [finished, setFinished] = useState(false)
  const names = useRef(new Set<string>())
  const previews = useRef(new Set<string>())
  const altInput = useRef<HTMLInputElement>(null)
  const result = useRef<HTMLElement>(null)

  const gallery = galleries.find((g) => g.id === galleryId) ?? null
  const done = items.filter((i) => i.status === 'done').length
  const failed = items.filter((i) => i.status === 'failed').length
  const left = items.length - done

  useEffect(() => {
    const urls = previews.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // Closing the tab part way would lose the rest.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  useEffect(() => {
    if (finished) result.current?.focus()
  }, [finished])

  const patch = (key: string, change: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)))

  function add(files: File[]) {
    const problems: string[] = []
    const have = new Set(items.map((i) => i.key))
    const fresh: Item[] = []
    for (const file of files) {
      const key = fileKey(file)
      if (have.has(key)) continue
      have.add(key)
      const problem = photoProblem(file)
      if (problem) {
        problems.push(`${file.name}: ${problem}`)
        continue
      }
      const preview = URL.createObjectURL(file)
      previews.current.add(preview)
      fresh.push({ key, file, name: uniqueName(file.name, names.current), preview, alt: '', status: 'ready' })
    }
    setItems([...items, ...fresh])
    setLeftOut(problems)
    setError('')
  }

  function forget(gone: Item[]) {
    for (const item of gone) {
      URL.revokeObjectURL(item.preview)
      previews.current.delete(item.preview)
    }
  }

  function remove(item: Item) {
    forget([item])
    setItems((all) => all.filter((i) => i.key !== item.key))
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!busy) add([...e.dataTransfer.files])
  }

  /** Uploads one photo. Returns its id, or the reason it failed. */
  async function send(item: Item): Promise<{ id: number } | { error: string; loggedOut?: boolean }> {
    const form = new FormData()
    form.append('file', item.file, item.name)
    form.append('_payload', JSON.stringify({ alt: item.alt.trim() || alt.trim() || gallery?.title, djs: tagged }))
    try {
      const res = await fetch('/api/media', { method: 'POST', body: form, credentials: 'same-origin' })
      if (res.status === 401 || res.status === 403) return { error: LOGGED_OUT, loggedOut: true }
      if (res.status === 413) return { error: 'This one is too big.' }
      if (res.status >= 500) return { error: 'The site had a problem. Try again.' }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { errors?: Array<{ message?: string }> }
        return { error: body.errors?.[0]?.message ?? 'This one didn’t upload.' }
      }
      return { id: ((await res.json()) as { doc: { id: number } }).doc.id }
    } catch {
      return { error: 'No connection.' }
    }
  }

  async function addToGallery(ids: number[]): Promise<string | null> {
    for (let i = 0; i < ids.length; i += MAX_PHOTOS_PER_REQUEST) {
      try {
        const res = await fetch('/api/admin/gallery-photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ gallery: galleryId, photos: ids.slice(i, i + MAX_PHOTOS_PER_REQUEST) }),
        })
        if (res.status === 401 || res.status === 403) return LOGGED_OUT
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string }
          return body.error ?? 'Try again.'
        }
      } catch {
        return 'Check your internet and try again.'
      }
    }
    return null
  }

  async function upload(e: FormEvent) {
    e.preventDefault()
    if (busy || !items.length) return
    if (!alt.trim() && !gallery && items.some((i) => i.status !== 'done' && !i.alt.trim())) {
      setAltError('Say what these photos show, or pick a gallery.')
      altInput.current?.focus()
      return
    }
    setAltError('')
    setError('')
    setLeftOut([])
    setBusy(true)
    const ids = new Map(items.filter((i) => i.id).map((i) => [i.key, i.id!]))
    let failures = 0
    let loggedOut = false
    await runPool(
      items.filter((i) => i.status !== 'done'),
      AT_ONCE,
      async (item) => {
        if (loggedOut) {
          failures++
          return patch(item.key, { status: 'failed', error: undefined })
        }
        patch(item.key, { status: 'uploading', error: undefined })
        const res = await send(item)
        if ('id' in res) {
          ids.set(item.key, res.id)
          return patch(item.key, { status: 'done', id: res.id })
        }
        failures++
        if (res.loggedOut) {
          loggedOut = true
          setError(LOGGED_OUT)
        }
        patch(item.key, { status: 'failed', error: res.loggedOut ? undefined : res.error })
      },
    )
    // In the order shown, whichever finished first. Ones already in the gallery are skipped there.
    const uploaded = items.flatMap((i) => ids.get(i.key) ?? [])
    const problem = gallery && uploaded.length && !loggedOut ? await addToGallery(uploaded) : null
    if (problem) setError(`The photos are uploaded, but they’re not in the gallery yet. ${problem}`)
    setBusy(false)
    setFinished(!failures && !problem)
  }

  function startAgain() {
    forget(items)
    names.current.clear()
    setItems([])
    setFinished(false)
  }

  if (finished) {
    return (
      <section className="cirque-card" ref={result} tabIndex={-1} aria-label="Finished">
        <p>
          <strong>
            {gallery ? `${photos(done)} added to ${gallery.title}.` : `${photos(done)} uploaded.`}
          </strong>
        </p>
        <div className="cirque-pills">
          <Link className="cirque-button" href={gallery ? `/admin/collections/galleries/${gallery.id}` : '/admin/collections/media'}>
            {gallery ? 'Open the gallery' : 'See all photos'}
          </Link>
          <button type="button" className="cirque-pill" onClick={startAgain}>
            Add more photos
          </button>
        </div>
      </section>
    )
  }

  return (
    <form className="cirque-wizard" onSubmit={upload} noValidate aria-label="Add photos">
      <label
        className={`cirque-drop${dragging ? ' cirque-drop--over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <strong>{items.length ? 'Add more photos' : 'Choose photos'}</strong>
        <span className="cirque-muted">or drag them in here, as many as you like. JPEG, PNG, WebP, AVIF or GIF, up to 20 MB each.</span>
        <input
          type="file"
          multiple
          accept={PHOTO_TYPES.join(',')}
          disabled={busy}
          onChange={(e) => {
            add([...(e.target.files ?? [])])
            // So picking the same photo again after removing it still counts as a change.
            e.target.value = ''
          }}
        />
      </label>

      {leftOut.length > 0 && (
        <div className="cirque-card" role="alert">
          <strong>{leftOut.length === 1 ? '1 file was left out' : `${leftOut.length} files were left out`}</strong>
          <ul className="cirque-left-out">
            {leftOut.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="cirque-row">
        <label className="cirque-field">
          Which gallery? (optional)
          <select className="cirque-select" value={galleryId ?? ''} disabled={busy} onChange={(e) => setGalleryId(Number(e.target.value) || null)}>
            <option value="">No gallery, just upload</option>
            {galleries.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.photoCount ? photos(g.photoCount) : 'empty'}
              </option>
            ))}
          </select>
          <span className="cirque-muted">Each night gets its gallery once it has ended.</span>
        </label>
        <label className="cirque-field">
          What do they show?{gallery ? ' (optional)' : ''}
          <input
            ref={altInput}
            value={alt}
            disabled={busy}
            placeholder={gallery ? gallery.title : 'Crowd at the Halloween party'}
            onChange={(e) => setAlt(e.target.value)}
            {...(altError ? { 'aria-invalid': true, 'aria-describedby': 'err-alt' } : {})}
          />
          <span className="cirque-muted">Read out to people who can’t see the photo. You can change it for any photo below.</span>
          {altError && (
            <span className="cirque-error" id="err-alt" role="alert">
              {altError}
            </span>
          )}
        </label>
        <div className="cirque-field">
          <label className="cirque-field">
            Tag a DJ in all of them (optional)
            <select
              className="cirque-select"
              value=""
              disabled={busy}
              onChange={(e) => e.target.value && setTagged([...tagged, Number(e.target.value)])}
            >
              <option value="">Pick a DJ…</option>
              {djs
                .filter((d) => !tagged.includes(d.id))
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          {tagged.length > 0 && (
            <div className="cirque-pills">
              {djs
                .filter((d) => tagged.includes(d.id))
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="cirque-pill"
                    disabled={busy}
                    aria-label={`Remove ${d.name}`}
                    onClick={() => setTagged(tagged.filter((id) => id !== d.id))}
                  >
                    {d.name} ✕
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <ul className="cirque-photo-grid" aria-label="Photos to add">
          {items.map((item) => (
            <li key={item.key} data-status={item.status}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a site image */}
              <img src={item.preview} alt="" loading="lazy" decoding="async" />
              <span className="cirque-photo-grid__name" title={item.file.name}>
                {item.file.name}
              </span>
              <input
                aria-label={`What ${item.file.name} shows`}
                placeholder={alt.trim() || gallery?.title || 'What it shows'}
                value={item.alt}
                disabled={busy || item.status === 'done'}
                onChange={(e) => patch(item.key, { alt: e.target.value })}
              />
              <span className="cirque-photo-grid__foot">
                <span className={item.status === 'failed' ? 'cirque-error' : item.status === 'done' ? 'cirque-done' : 'cirque-muted'}>
                  {item.status === 'ready' && (busy ? 'Waiting' : 'Ready')}
                  {item.status === 'uploading' && 'Uploading…'}
                  {item.status === 'done' && 'Uploaded'}
                  {item.status === 'failed' && (item.error ?? 'Not uploaded')}
                </span>
                {!busy && item.status !== 'done' && (
                  <button type="button" className="cirque-icon-button" aria-label={`Remove ${item.file.name}`} onClick={() => remove(item)}>
                    ✕
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="cirque-error" role="alert">
          {error}
        </p>
      )}

      <footer className="cirque-wizard__footer cirque-upload-bar">
        <div className="cirque-upload-bar__progress">
          {(busy || done > 0) && (
            <span className="cirque-bar" aria-hidden="true">
              <span style={{ width: `${items.length ? Math.round((done / items.length) * 100) : 0}%` }} />
            </span>
          )}
          <span role="status">
            {busy
              ? `${done} of ${photos(items.length)} uploaded. Keep this page open.`
              : failed
                ? `${done} uploaded, ${failed} didn’t make it.`
                : items.length
                  ? `${photos(items.length)} ready`
                  : ''}
          </span>
        </div>
        <button type="submit" className="cirque-button" disabled={busy || !items.length}>
          {busy
            ? 'Uploading…'
            : failed
              ? `Try ${photos(failed)} again`
              : left === 0 && items.length > 0
                ? 'Finish'
                : items.length
                  ? `Upload ${photos(left)}`
                  : 'Upload photos'}
        </button>
      </footer>
    </form>
  )
}
