/**
 * The run sheet: who plays when, and what has to happen around it. Pure logic, no database, so the
 * admin, the crew's page and the tests all share it.
 *
 * Every time is kept as minutes from the event's start (doors), so moving the event moves the whole
 * night with it. Load-in at 6 PM for a 10 PM start is -240.
 */

export type RunItem = {
  id: string
  /** A set is music with a length. A job is one thing to do at one time. */
  kind: 'set' | 'job'
  title: string
  /** Minutes from the event's start; negative is before doors. */
  start: number
  /** Minutes. Always 0 for a job. */
  length: number
  who?: string
  note?: string
  /** Kept off the crew link, e.g. "Pay the DJs". */
  teamOnly?: boolean
  done?: boolean
}

export const MAX_ITEMS = 80
export const MAX_SET = 12 * 60
/** A day either side of doors covers any load-in or pack-down. */
const FARTHEST = 24 * 60
const DAY = 24 * 60
/** The day "turns over" at 6 AM: 2 AM belongs to the night before. */
const MORNING = 6 * 60
/** The shortest a set can be squeezed to when catching up. */
export const SHORTEST_SET = 15

export const endOf = (i: Pick<RunItem, 'start' | 'length'>) => i.start + i.length
const isSet = (i: RunItem) => i.kind === 'set'
const mod = (n: number, m: number) => ((n % m) + m) % m
/** Lights up and pack-down go by closing time, not by when the last DJ started. */
const atClosing = (i: RunItem, end: number | null) => !isSet(i) && end != null && i.start >= end

/** Earliest first. At the same minute, jobs come before the set they are for. */
export const inOrder = (items: RunItem[]) =>
  [...items].sort((a, b) => a.start - b.start || Number(isSet(a)) - Number(isSet(b)))

export const setsOf = (items: RunItem[]) => inOrder(items.filter(isSet))

// ---------------------------------------------------------------- clock times

/** The event's start as minutes past midnight in Whistler. 10 PM is 1320. */
export function startClock(iso: string, timeZone = 'America/Vancouver') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso))
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return n('hour') * 60 + n('minute')
}

/** "10 PM" or "1:30 AM". */
export function timeLabel(offset: number, clock: number) {
  const at = mod(clock + Math.round(offset), DAY)
  const h = Math.floor(at / 60)
  const m = at % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

/** For a time box: "22:00". */
export function timeValue(offset: number, clock: number) {
  const at = mod(clock + offset, DAY)
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}

/** Reads a time box. 1:30 AM on a 10 PM night means later that night, not that morning. */
export function offsetFrom(value: string, clock: number): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value)
  if (!m) return null
  const nightOf = (at: number) => mod(at - MORNING, DAY)
  return nightOf(Number(m[1]) * 60 + Number(m[2])) - nightOf(clock)
}

/** "1h 30m", "45 min". */
export function lengthLabel(minutes: number) {
  const n = Math.max(0, Math.round(minutes))
  if (n < 60) return `${n} min`
  return n % 60 ? `${Math.floor(n / 60)}h ${n % 60}m` : `${n / 60}h`
}

// ---------------------------------------------------------------- making a sheet

let made = 0
export const newId = () => `${Date.now().toString(36)}${(made++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** With no end time on the event, plan for a four-hour night. */
export const USUAL_NIGHT = 4 * 60

/** A first draft from the lineup: equal sets from doors to close, and the jobs every night has. */
export function draftSheet({ names, end }: { names: string[]; end: number | null }): RunItem[] {
  const close = end && end > 0 ? end : USUAL_NIGHT
  const job = (title: string, start: number, over: Partial<RunItem> = {}): RunItem => ({ id: newId(), kind: 'job', title, start, length: 0, ...over })
  const each = names.length ? Math.max(5, Math.floor(close / names.length / 5) * 5) : 0
  const sets = names.map(
    (title, i): RunItem => ({
      id: newId(),
      kind: 'set',
      title,
      start: i * each,
      // The last set takes what rounding left over.
      length: i === names.length - 1 ? Math.max(5, close - i * each) : each,
    }),
  )
  return inOrder([
    job('Load in', -240),
    job('Sound check', -120),
    job('Door team briefing', -30),
    job('Doors open', 0),
    ...sets,
    job('Last drinks', close - 30),
    job('Lights up', close),
    job('Pay the DJs', close + 15, { teamOnly: true }),
    job('Pack down and lock up', close + 30),
  ])
}

/** Where a new set goes: straight after the last one, or at doors. */
export const nextSetStart = (items: RunItem[]) => setsOf(items).reduce((latest, s) => Math.max(latest, endOf(s)), 0)

/**
 * Saves an edit. When a set moves or changes length, `ripple` moves everything after it by the same
 * amount, except the jobs at closing time (`end`).
 */
export function saveItem(items: RunItem[], next: RunItem, { ripple, end }: { ripple: boolean; end: number | null }): RunItem[] {
  const before = items.find((i) => i.id === next.id)
  if (!before) return inOrder([...items, next])
  const shift = isSet(before) && isSet(next) && ripple ? endOf(next) - endOf(before) : 0
  return inOrder(
    items.map((i) => {
      if (i.id === next.id) return next
      const after = i.start >= endOf(before) && !atClosing(i, end)
      return shift && after ? { ...i, start: i.start + shift } : i
    }),
  )
}

/** Swaps a set with the one before (-1) or after (1). Each keeps its own length and the gap between stays. */
export function moveSet(items: RunItem[], id: string, by: -1 | 1): RunItem[] {
  const sets = setsOf(items)
  const at = sets.findIndex((s) => s.id === id)
  const first = sets[Math.min(at, at + by)]
  const second = sets[Math.max(at, at + by)]
  if (at < 0 || !first || !second) return items
  const gap = second.start - endOf(first)
  const starts = new Map([
    [second.id, first.start],
    [first.id, first.start + second.length + gap],
  ])
  return inOrder(items.map((i) => ({ ...i, start: starts.get(i.id) ?? i.start })))
}

// ---------------------------------------------------------------- checking it

const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()

/** Anything that would go wrong on the night, in plain words. */
export function checkSheet(items: RunItem[], { names, end, clock }: { names: string[]; end: number | null; clock: number }): string[] {
  const sets = setsOf(items)
  const at = (offset: number) => timeLabel(offset, clock)
  const found: string[] = []
  // "Suski b2b Ruffneck" covers both.
  for (const name of names) if (!sets.some((s) => key(s.title).includes(key(name)))) found.push(`${name} is on the lineup but has no set.`)
  if (sets[0] && sets[0].start > 0) found.push(`No music from doors at ${at(0)} until ${at(sets[0].start)}.`)
  let playing = sets[0]
  for (const s of sets.slice(1)) {
    const gap = s.start - endOf(playing)
    if (gap < 0) found.push(`${playing.title} and ${s.title} overlap by ${lengthLabel(-gap)}.`)
    if (gap > 0) found.push(`${lengthLabel(gap)} with no music between ${playing.title} and ${s.title}.`)
    if (endOf(s) > endOf(playing)) playing = s
  }
  if (end == null) found.push('The event has no end time. Add one so this can check the last set finishes on time.')
  else if (playing) {
    const over = endOf(playing) - end
    if (over > 0) found.push(`${playing.title} finishes ${lengthLabel(over)} after the event ends at ${at(end)}.`)
    if (over < 0) found.push(`No music for the last ${lengthLabel(-over)}, after ${playing.title}.`)
  }
  return found
}

// ---------------------------------------------------------------- on the night

export type NightState = {
  stage: 'before' | 'playing' | 'gap' | 'over'
  now: RunItem | null
  next: RunItem | null
  /** Minutes left in the set that is playing. */
  left: number
  /** 0 to 100 through the set that is playing. */
  percent: number
  /** Minutes until the next set. */
  until: number
}

/** What is playing and what is next, `at` minutes from the event's start. */
export function nightState(items: RunItem[], at: number): NightState {
  const sets = setsOf(items)
  // If two overlap, the one that started last has the decks.
  const now = sets.filter((s) => s.start <= at && at < endOf(s)).at(-1) ?? null
  const next = sets.find((s) => s.start > at) ?? null
  const started = sets.some((s) => s.start <= at)
  return {
    stage: now ? 'playing' : !next && started ? 'over' : started ? 'gap' : 'before',
    now,
    next,
    left: now ? endOf(now) - at : 0,
    percent: now ? Math.min(100, ((at - now.start) / now.length) * 100) : 0,
    until: next ? next.start - at : 0,
  }
}

/** Jobs not ticked off yet: late ones and what's coming, soonest first. */
export const jobsLeft = (items: RunItem[]) => inOrder(items.filter((i) => i.kind === 'job' && !i.done))

/** Running late: the set that is on gets longer, and everything still to come before closing moves back. */
export function runLate(items: RunItem[], at: number, by: number, end: number | null): RunItem[] {
  const { now } = nightState(items, at)
  return inOrder(
    items.map((i) => {
      if (i.id === now?.id) return { ...i, length: Math.min(MAX_SET, i.length + by) }
      return i.start > at && !i.done && !atClosing(i, end) ? { ...i, start: i.start + by } : i
    }),
  )
}

/** Minutes the music would run past closing. */
export const minutesOver = (items: RunItem[], end: number | null) =>
  end == null ? 0 : Math.max(0, setsOf(items).reduce((latest, s) => Math.max(latest, endOf(s)), end) - end)

/**
 * Gets back to finishing on time by trimming the sets still to come, the longest first, five
 * minutes at a time, and never below SHORTEST_SET. With none to come, it trims the one that is on.
 */
export function catchUp(items: RunItem[], at: number, end: number | null): RunItem[] {
  let over = minutesOver(items, end)
  if (!over) return items
  const coming = setsOf(items).filter((s) => s.start > at)
  if (!coming.length) {
    const { now } = nightState(items, at)
    return items.map((i) => (i.id === now?.id ? { ...i, length: Math.max(1, Math.ceil(at) - i.start, end! - i.start) } : i))
  }
  const cut = new Map(coming.map((s) => [s.id, 0]))
  const lengthNow = (s: RunItem) => s.length - cut.get(s.id)!
  while (over > 0) {
    const longest = coming.reduce((a, b) => (lengthNow(b) > lengthNow(a) ? b : a))
    const take = Math.min(5, over, lengthNow(longest) - SHORTEST_SET)
    if (take <= 0) break
    cut.set(longest.id, cut.get(longest.id)! + take)
    over -= take
  }
  // Everything after a trimmed set moves up by what was trimmed before it.
  return inOrder(
    items.map((i) => {
      if (i.start <= at || i.done || atClosing(i, end)) return i
      const earlier = coming.filter((s) => s.id !== i.id && endOf(s) <= i.start).reduce((n, s) => n + cut.get(s.id)!, 0)
      return { ...i, start: i.start - earlier, length: isSet(i) ? lengthNow(i) : 0 }
    }),
  )
}

// ---------------------------------------------------------------- saving and sharing

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Checks a sheet sent by a browser. Returns the clean items, or what's wrong with them. */
export function readSheet(value: unknown): { items: RunItem[] } | { error: string } {
  if (!Array.isArray(value)) return { error: 'Something went wrong sending the run sheet. Try again.' }
  if (value.length > MAX_ITEMS) return { error: `A run sheet can have up to ${MAX_ITEMS} lines.` }
  const items: RunItem[] = []
  const ids = new Set<string>()
  for (const raw of value) {
    const i = (raw ?? {}) as Record<string, unknown>
    const id = text(i.id, 40)
    const title = text(i.title, 100)
    const start = Number(i.start)
    const length = i.kind === 'set' ? Number(i.length) : 0
    if (!title) return { error: 'Every line needs a name.' }
    if (!id || ids.has(id) || (i.kind !== 'set' && i.kind !== 'job')) return { error: 'Something went wrong sending the run sheet. Try again.' }
    if (!Number.isInteger(start) || Math.abs(start) > FARTHEST) return { error: `${title} needs a time within a day of the event.` }
    if (i.kind === 'set' && (!Number.isInteger(length) || length < 1 || length > MAX_SET)) return { error: `${title} needs a length between 1 minute and 12 hours.` }
    ids.add(id)
    const who = text(i.who, 100)
    const note = text(i.note, 300)
    items.push({ id, kind: i.kind, title, start, length, ...(who && { who }), ...(note && { note }), ...(i.teamOnly === true && { teamOnly: true }), ...(i.done === true && { done: true }) })
  }
  return { items: inOrder(items) }
}

/** What the crew link shows: nothing marked team only, and not which jobs are ticked off. */
export const crewSheet = (items: RunItem[]): RunItem[] => inOrder(items.filter((i) => !i.teamOnly)).map(({ done: _done, teamOnly: _teamOnly, ...rest }) => rest)

/** Everyone named on a sheet, so a DJ or crew member can pick themselves out. */
export function peopleOn(items: RunItem[]): string[] {
  const names = new Map<string, string>()
  for (const i of inOrder(items)) {
    const from = isSet(i) ? [i.title] : (i.who ?? '').split(/,|&/)
    for (const n of from) if (n.trim() && !names.has(key(n))) names.set(key(n), n.trim())
  }
  return [...names.values()]
}

export const isFor = (i: RunItem, person: string) => key(isSet(i) ? `${i.title} ${i.who ?? ''}` : (i.who ?? '')).includes(key(person))
