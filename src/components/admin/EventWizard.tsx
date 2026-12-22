'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'

import { EVENT_CATEGORIES } from '@/collections/Events'
import type { DjOption, VenueOption } from '@/lib/admin/newEventOptions'
import {
  errorsForStep,
  firstStepWithError,
  STEPS,
  ticketSummary,
  validateNewEvent,
  type Errors,
  type NewEventInput,
  type TicketsInput,
} from '@/lib/admin/newEvent'
import { formatEventDateTime, wallTimeToIso } from '@/lib/format'

type Act = { key: string; id?: number; name: string; meta?: string; link?: string }
type TierDraft = { name: string; price: string; capacity: string; limit: string }

const CATEGORY_LABEL: Record<string, string> = {
  'club-nights': 'Underground',
  festival: 'Summer Series',
  promotions: 'Guest DJ',
  events: 'Pop-up',
}

/** The form's times are Whistler times, whatever zone the browser is in. */
const toIso = (local: string) => wallTimeToIso(local)

/** The guided "Add an event" flow: when and where, lineup, tickets, then check and publish. */
export function EventWizard({
  djs,
  venues,
  initialVenueId = null,
  onDone,
}: {
  djs: DjOption[]
  venues: VenueOption[]
  /** A venue to start with, e.g. from a venue's "Add an event here". */
  initialVenueId?: number | null
  /** Where to go once saved; defaults to the new event's Overview tab. */
  onDone?: (id: number) => void
}) {
  const router = useRouter()
  const done = onDone ?? ((id: number) => router.push(`/admin/collections/events/${id}/overview`))
  const [step, setStep] = useState(0)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [category, setCategory] = useState<NewEventInput['category']>('club-nights')
  const [venueId, setVenueId] = useState<number | null>(initialVenueId)
  const [newVenue, setNewVenue] = useState<{ name: string; address: string; capacity: string } | null>(null)
  const [summary, setSummary] = useState('')
  const [image, setImage] = useState<{ id: number; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [lineup, setLineup] = useState<Act[]>([])
  const [query, setQuery] = useState('')
  const [newDj, setNewDj] = useState<{ name: string; link: string } | null>(null)
  const [mode, setMode] = useState<TicketsInput['mode']>('tiers')
  const [tiers, setTiers] = useState<TierDraft[]>([{ name: 'Early bird', price: '', capacity: '', limit: '' }])
  const [ticketUrl, setTicketUrl] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const tickets: TicketsInput =
    mode === 'tiers'
      ? { mode, tiers: tiers.map((t) => ({ name: t.name, price: Number(t.price === '' ? NaN : t.price), capacity: Number(t.capacity === '' ? NaN : t.capacity), maxPerBuyer: t.limit.trim() === '' ? null : Number(t.limit) })) }
      : mode === 'link'
        ? { mode, url: ticketUrl }
        : { mode }

  const input = (publish: boolean): NewEventInput => ({
    title,
    date: toIso(date),
    endDate: endDate ? toIso(endDate) : null,
    category,
    venue: newVenue
      ? { newVenue: { name: newVenue.name, address: newVenue.address || null, capacity: newVenue.capacity ? Number(newVenue.capacity) : null } }
      : venueId
        ? { id: venueId }
        : null,
    summary,
    image: image?.id ?? null,
    lineup: [...lineup, ...pendingAct()].map((a) => (a.id ? { id: a.id } : { newDj: { name: a.name, link: a.link || null } })),
    // A draft can be saved before prices are known: untouched ticket rows just mean "not yet".
    tickets: !publish && mode === 'tiers' && tiers.every((t) => t.price === '' && t.capacity === '' && t.limit === '') ? { mode: 'none' } : tickets,
    publish,
  })

  /** The lineup, plus a new DJ typed in but not added yet, so moving on never loses them. */
  const pendingAct = (): Act[] =>
    newDj?.name.trim()
      ? [{ key: 'new', name: newDj.name.trim(), meta: 'New profile, finish later', link: newDj.link.trim() }]
      : []
  const [added, setAdded] = useState(0)
  const addNewDj = () => {
    if (!newDj?.name.trim()) return
    setAdded(added + 1)
    setLineup([...lineup, ...pendingAct().map((a) => ({ ...a, key: `new-${added}` }))])
    setNewDj(null)
  }

  const inLineup = new Set(lineup.map((a) => a.id).filter(Boolean))
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return djs.filter((d) => !q || d.name.toLowerCase().includes(q)).slice(0, 8)
  }, [djs, query])

  const shown = errorsForStep(errors, step)
  const err = (k: string) =>
    shown[k] ? (
      <span className="cirque-error" id={`err-${k}`} role="alert">
        {shown[k]}
      </span>
    ) : null

  const invalid = (k: string) => (shown[k] ? { 'aria-invalid': true, 'aria-describedby': `err-${k}` } : {})

  // Each step replaces the last, so move focus to it (or to the first field with a problem);
  // otherwise keyboard and screen reader users are left at the bottom of a page that changed.
  const form = useRef<HTMLFormElement>(null)
  const started = useRef(false)
  useEffect(() => {
    if (!started.current) {
      started.current = true
      return
    }
    const target = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.current?.querySelector<HTMLElement>('.cirque-wizard__step')
    target?.focus()
  }, [step, errors])

  /** Enter in the lineup step's fields would otherwise jump to the next step. */
  const onEnter = (action?: () => void) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    action?.()
  }

  const next = () => {
    const found = errorsForStep(validateNewEvent(input(true)), step)
    addNewDj()
    setErrors(found)
    if (Object.keys(found).length === 0) setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const move = (i: number, by: number) =>
    setLineup((l) => {
      const j = i + by
      if (j < 0 || j >= l.length) return l
      const copy = [...l]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return copy
    })

  async function upload(file: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('_payload', JSON.stringify({ alt: title.trim() ? `${title.trim()} poster` : 'Event poster' }))
      const res = await fetch('/api/media', { method: 'POST', body: form, credentials: 'same-origin' })
      if (!res.ok) throw new Error(String(res.status))
      const { doc } = (await res.json()) as { doc: { id: number } }
      setImage({ id: doc.id, name: file.name })
    } catch {
      setErrors({ image: 'The poster could not be uploaded. Try again, or add it later.' })
    } finally {
      setUploading(false)
    }
  }

  async function save(publish: boolean) {
    const all = validateNewEvent(input(publish))
    addNewDj()
    setErrors(all)
    const bad = firstStepWithError(all)
    if (bad !== null) {
      setStep(bad)
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/new-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(input(publish)),
      })
      const body = (await res.json().catch(() => ({}))) as { id?: number; errors?: Errors }
      if (res.ok && body.id) return done(body.id)
      const errs = body.errors ?? { form: 'The event could not be saved. Try again.' }
      setErrors(errs)
      const s = firstStepWithError(Object.fromEntries(Object.entries(errs).filter(([k]) => k !== 'form')))
      if (s !== null) setStep(s)
    } catch {
      setErrors({ form: 'No connection. Check your internet and try again.' })
    } finally {
      setSaving(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (step < STEPS.length - 1) next()
    else void save(true)
  }

  return (
    <form ref={form} className="cirque-wizard" onSubmit={onSubmit} noValidate aria-label="Add an event">
      <ol className="cirque-steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              className={i <= step ? 'is-done' : undefined}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
            >
              <span>Step {i + 1}</span>
              <strong>{label}</strong>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section tabIndex={-1} className="cirque-wizard__step" aria-label={STEPS[0]}>
          <label className="cirque-field">
            What&apos;s it called?
            <input value={title} onChange={(e) => setTitle(e.target.value)} {...invalid('title')} />
            {err('title')}
          </label>
          <div className="cirque-row">
            <label className="cirque-field">
              Doors open
              <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} {...invalid('date')} />
              {err('date')}
            </label>
            <label className="cirque-field">
              Finishes (optional)
              <input type="datetime-local" value={endDate} onChange={(e) => setEndDate(e.target.value)} {...invalid('endDate')} />
              {err('endDate')}
            </label>
          </div>
          <fieldset className="cirque-field">
            <legend>What kind of night?</legend>
            <div className="cirque-pills">
              {EVENT_CATEGORIES.map((c) => (
                <button key={c.value} type="button" className="cirque-pill" aria-pressed={category === c.value} onClick={() => setCategory(c.value)}>
                  {CATEGORY_LABEL[c.value] ?? c.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="cirque-field">
            <legend>Where? Pick a venue you&apos;ve used, or add a new one</legend>
            <div className="cirque-pills">
              {venues.slice(0, 8).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="cirque-pill"
                  aria-pressed={!newVenue && venueId === v.id}
                  title={v.meta || undefined}
                  onClick={() => {
                    setVenueId(venueId === v.id ? null : v.id)
                    setNewVenue(null)
                  }}
                >
                  {v.name}
                </button>
              ))}
              <button
                type="button"
                className="cirque-pill cirque-pill--dashed"
                aria-pressed={!!newVenue}
                onClick={() => setNewVenue(newVenue ? null : { name: '', address: '', capacity: '' })}
              >
                + New venue
              </button>
            </div>
            {venues.length > 8 && (
              <select
                aria-label="Other venues"
                className="cirque-select"
                value={!newVenue && venueId && !venues.slice(0, 8).some((v) => v.id === venueId) ? venueId : ''}
                onChange={(e) => {
                  setVenueId(e.target.value ? Number(e.target.value) : null)
                  setNewVenue(null)
                }}
              >
                <option value="">Other venues…</option>
                {venues.slice(8).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
            {newVenue && (
              <div className="cirque-row cirque-card">
                <label className="cirque-field">
                  Venue name
                  <input value={newVenue.name} onChange={(e) => setNewVenue({ ...newVenue, name: e.target.value })} {...invalid('venue')} />
                </label>
                <label className="cirque-field">
                  Address (optional)
                  <input value={newVenue.address} onChange={(e) => setNewVenue({ ...newVenue, address: e.target.value })} />
                </label>
                <label className="cirque-field">
                  Capacity (optional)
                  <input inputMode="numeric" value={newVenue.capacity} onChange={(e) => setNewVenue({ ...newVenue, capacity: e.target.value })} />
                </label>
              </div>
            )}
            {err('venue')}
          </fieldset>
          <div className="cirque-row">
            <label className="cirque-field">
              Poster (optional)
              <input type="file" accept="image/*" disabled={uploading} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <span className="cirque-muted">{uploading ? 'Uploading…' : image ? `Added: ${image.name}` : 'You can add it later too.'}</span>
              {err('image')}
            </label>
            <label className="cirque-field">
              One line for the event card (optional)
              <input value={summary} maxLength={240} onChange={(e) => setSummary(e.target.value)} />
            </label>
          </div>
        </section>
      )}

      {step === 1 && (
        <section tabIndex={-1} className="cirque-wizard__step cirque-row cirque-row--top" aria-label={STEPS[1]}>
          <div className="cirque-col">
            <label className="cirque-field">
              Find a DJ
              <input placeholder="Start typing a name" onKeyDown={onEnter()} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <ul className="cirque-picker" aria-label="DJs">
              {results.map((d) => (
                <li key={d.id}>
                  <span>
                    <strong>{d.name}</strong>
                    {d.meta && <span className="cirque-muted">{d.meta}</span>}
                  </span>
                  <button
                    type="button"
                    className="cirque-pill"
                    disabled={inLineup.has(d.id)}
                    aria-label={inLineup.has(d.id) ? `${d.name} added` : `Add ${d.name}`}
                    onClick={() => setLineup((l) => [...l, { key: `dj-${d.id}`, id: d.id, name: d.name, meta: d.meta }])}
                  >
                    {inLineup.has(d.id) ? 'Added' : 'Add'}
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="cirque-muted">No DJ called that yet.</li>}
            </ul>
            {newDj ? (
              <div className="cirque-card">
                <p className="cirque-muted">Just the basics now. You can finish their profile later.</p>
                <label className="cirque-field">
                  DJ name
                  <input value={newDj.name} onKeyDown={onEnter(addNewDj)} onChange={(e) => setNewDj({ ...newDj, name: e.target.value })} />
                </label>
                <label className="cirque-field">
                  Instagram or SoundCloud link (optional)
                  <input placeholder="https://" value={newDj.link} onKeyDown={onEnter(addNewDj)} onChange={(e) => setNewDj({ ...newDj, link: e.target.value })} />
                </label>
                <div className="cirque-pills">
                  <button
                    type="button"
                    className="cirque-button"
                    disabled={!newDj.name.trim()}
                    onClick={addNewDj}
                  >
                    Add to lineup
                  </button>
                  <button type="button" className="cirque-pill" onClick={() => setNewDj(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="cirque-pill cirque-pill--dashed" onClick={() => setNewDj({ name: query.trim(), link: '' })}>
                + They&apos;re new: add a DJ
              </button>
            )}
          </div>
          <div className="cirque-col">
            <h2 className="cirque-label">The lineup · running order</h2>
            {lineup.length === 0 ? (
              <p className="cirque-empty">No one yet. Pick from the list or add someone new. You can also leave it for later.</p>
            ) : (
              <ol className="cirque-lineup" aria-label="Lineup">
                {lineup.map((a, i) => (
                  <li key={a.key}>
                    <span className="cirque-muted">{i + 1}</span>
                    <span>
                      <strong>{a.name}</strong>
                      <span className="cirque-muted">{a.id ? a.meta || 'Has a profile' : 'New profile, finish later'}</span>
                      {err(`lineup.${i}`)}
                    </span>
                    <span className="cirque-pills">
                      <button type="button" className="cirque-icon-button" aria-label={`Move ${a.name} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                        ↑
                      </button>
                      <button type="button" className="cirque-icon-button" aria-label={`Move ${a.name} later`} disabled={i === lineup.length - 1} onClick={() => move(i, 1)}>
                        ↓
                      </button>
                      <button type="button" className="cirque-icon-button" aria-label={`Remove ${a.name}`} onClick={() => setLineup((l) => l.filter((x) => x.key !== a.key))}>
                        ✕
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      )}

      {step === 2 && (
        <section tabIndex={-1} className="cirque-wizard__step" aria-label={STEPS[2]}>
          <div className="cirque-choices" role="radiogroup" aria-label="How are tickets sold?">
            {(
              [
                ['tiers', 'Sell on our site', 'Ticket types, prices and how many. Paid through Square.'],
                ['link', 'Sold somewhere else', 'Paste the link.'],
                ['none', 'Not on sale yet', 'Add tickets later.'],
              ] as const
            ).map(([value, label, help], i, all) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                // One stop for Tab, arrow keys between the choices, like any radio buttons.
                tabIndex={mode === value ? 0 : -1}
                className="cirque-choice"
                onClick={() => setMode(value)}
                onKeyDown={(e) => {
                  const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
                  if (!by) return
                  e.preventDefault()
                  const to = (i + by + all.length) % all.length
                  setMode(all[to][0])
                  ;(e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus()
                }}
              >
                <strong>{label}</strong>
                <span className="cirque-muted">{help}</span>
              </button>
            ))}
          </div>
          {err('tickets')}
          {mode === 'tiers' && (
            <div className="cirque-tier-editor">
              {tiers.map((t, i) => (
                <div key={i} className="cirque-tier-editor__row">
                  <label className="cirque-field">
                    Ticket
                    <input {...invalid(`tiers.${i}.name`)} value={t.name} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    {err(`tiers.${i}.name`)}
                  </label>
                  <label className="cirque-field">
                    Price (CAD)
                    <input {...invalid(`tiers.${i}.price`)} inputMode="decimal" value={t.price} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
                    {err(`tiers.${i}.price`)}
                  </label>
                  <label className="cirque-field">
                    How many
                    <input {...invalid(`tiers.${i}.capacity`)} inputMode="numeric" value={t.capacity} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)))} />
                    {err(`tiers.${i}.capacity`)}
                  </label>
                  <label className="cirque-field">
                    Limit per person (optional)
                    <input {...invalid(`tiers.${i}.maxPerBuyer`)} inputMode="numeric" placeholder="No limit" value={t.limit} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, limit: e.target.value } : x)))} />
                    {err(`tiers.${i}.maxPerBuyer`)}
                  </label>
                  <button type="button" className="cirque-icon-button" aria-label={`Remove ${t.name || 'this ticket'}`} disabled={tiers.length === 1} onClick={() => setTiers((ts) => ts.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="cirque-pill cirque-pill--dashed" onClick={() => setTiers((ts) => [...ts, { name: `Tier ${ts.length}`, price: '', capacity: '', limit: '' }])}>
                + Another ticket type
              </button>
              <p className="cirque-muted">When one sells out, the next one opens. If a ticket has a limit per person, the next one opens alongside it, so people can add tickets for friends.</p>
            </div>
          )}
          {mode === 'link' && (
            <label className="cirque-field">
              Ticket link
              <input {...invalid('tickets')} placeholder="https://" value={ticketUrl} onChange={(e) => setTicketUrl(e.target.value)} />
            </label>
          )}
        </section>
      )}

      {step === 3 && (
        <section tabIndex={-1} className="cirque-wizard__step" aria-label={STEPS[3]}>
          <dl className="cirque-review">
            <dt>Event</dt>
            <dd>{title}</dd>
            <dt>When</dt>
            <dd>
              {date && toIso(date) ? formatEventDateTime(toIso(date)) : ''}
              {endDate && toIso(endDate) ? ` to ${formatEventDateTime(toIso(endDate))}` : ''}
            </dd>
            <dt>Where</dt>
            <dd>{newVenue ? `${newVenue.name} (new)` : venues.find((v) => v.id === venueId)?.name || 'Not set yet'}</dd>
            <dt>Kind of night</dt>
            <dd>{CATEGORY_LABEL[category]}</dd>
            <dt>Lineup</dt>
            <dd>{lineup.map((a) => a.name).join(', ') || 'Not set yet'}</dd>
            <dt>Tickets</dt>
            <dd>{ticketSummary(tickets)}</dd>
            <dt>Poster</dt>
            <dd>{image ? 'Added' : 'Not yet'}</dd>
          </dl>
          <p className="cirque-muted">After saving you&apos;ll land on the event&apos;s overview, where you can add a description and more.</p>
        </section>
      )}

      {errors.form && (
        <p className="cirque-error" role="alert">
          {errors.form}
        </p>
      )}

      <footer className="cirque-wizard__footer">
        <button type="button" className="cirque-pill" onClick={() => (step === 0 ? router.push('/admin') : setStep(step - 1))}>
          {step === 0 ? 'Cancel' : 'Back'}
        </button>
        <span className="cirque-pills">
          <button type="button" className="cirque-pill" disabled={saving || uploading} onClick={() => save(false)}>
            Save as draft
          </button>
          {step < STEPS.length - 1 ? (
            <button type="submit" className="cirque-button">
              Next: {STEPS[step + 1]}
            </button>
          ) : (
            <button type="submit" className="cirque-button" disabled={saving || uploading}>
              {saving ? 'Saving…' : 'Put it on the website'}
            </button>
          )}
        </span>
      </footer>
    </form>
  )
}
