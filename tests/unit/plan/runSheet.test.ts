import { describe, expect, it } from 'vitest'

import {
  catchUp,
  checkSheet,
  crewSheet,
  draftSheet,
  endOf,
  isFor,
  jobsLeft,
  lengthLabel,
  minutesOver,
  moveSet,
  nightState,
  offsetFrom,
  peopleOn,
  readSheet,
  runLate,
  saveItem,
  setsOf,
  startClock,
  timeLabel,
  timeValue,
  type RunItem,
} from '@/lib/plan/runSheet'

const TEN_PM = 22 * 60
const set = (title: string, start: number, length: number, over: Partial<RunItem> = {}): RunItem => ({ id: title, kind: 'set', title, start, length, ...over })
const job = (title: string, start: number, over: Partial<RunItem> = {}): RunItem => ({ id: title, kind: 'job', title, start, length: 0, ...over })
/** "A 0-60" for each set. */
const times = (items: RunItem[]) => setsOf(items).map((s) => `${s.title} ${s.start}-${endOf(s)}`)
const startOf = (items: RunItem[], id: string) => items.find((i) => i.id === id)!.start

const night = [job('Load in', -240), set('A', 0, 60), set('B', 60, 90), set('C', 150, 90), job('Last drinks', 210), job('Lights up', 240)]

describe('clock times', () => {
  it('shows times from the start, across midnight', () => {
    expect([-240, 0, 90, 120, 210].map((o) => timeLabel(o, TEN_PM))).toEqual(['6 PM', '10 PM', '11:30 PM', '12 AM', '1:30 AM'])
    expect(timeLabel(0, 12 * 60)).toBe('12 PM')
    expect(timeValue(210, TEN_PM)).toBe('01:30')
  })

  it('reads a time box as part of the same night', () => {
    expect(offsetFrom('22:00', TEN_PM)).toBe(0)
    expect(offsetFrom('18:00', TEN_PM)).toBe(-240)
    expect(offsetFrom('01:30', TEN_PM)).toBe(210)
    // An event that starts after midnight still loads in the evening before.
    expect(offsetFrom('23:00', 30)).toBe(-90)
    // A day party.
    expect(offsetFrom('23:00', 12 * 60)).toBe(660)
    for (const bad of ['', '25:00', '9:00', 'late']) expect(offsetFrom(bad, TEN_PM)).toBeNull()
  })

  it('gives back every time it was given', () => {
    for (let o = -600; o < 480; o += 5) expect(offsetFrom(timeValue(o, TEN_PM), TEN_PM)).toBe(o)
  })

  it('reads the start in the zone it is told, whatever zone the computer is in', () => {
    expect(startClock('2027-01-19T06:00:00Z', 'Etc/GMT+8')).toBe(TEN_PM)
    expect(startClock('2027-01-19T08:15:00Z', 'Etc/GMT+8')).toBe(15)
  })

  it('writes lengths in words', () => {
    expect([5, 60, 90, 120].map(lengthLabel)).toEqual(['5 min', '1h', '1h 30m', '2h'])
  })
})

describe('making a sheet', () => {
  it('splits the night between the lineup, in order, and finishes on time', () => {
    const items = draftSheet({ names: ['Ruffneck', 'Suski', 'CAMUKG'], end: 250 })
    expect(times(items)).toEqual(['Ruffneck 0-80', 'Suski 80-160', 'CAMUKG 160-250'])
    expect(checkSheet(items, { names: ['Ruffneck', 'Suski', 'CAMUKG'], end: 250, clock: TEN_PM })).toEqual([])
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
    expect(readSheet(items)).toEqual({ items })
  })

  it('still makes the jobs with no lineup and no end time', () => {
    const items = draftSheet({ names: [], end: null })
    expect(setsOf(items)).toEqual([])
    expect(items.find((i) => i.title === 'Lights up')?.start).toBe(240)
    expect(items.find((i) => i.title === 'Pay the DJs')?.teamOnly).toBe(true)
  })

  it('moves what comes after a longer set, but not closing time', () => {
    const items = saveItem(night, set('A', 0, 75), { ripple: true, end: 240 })
    expect(times(items)).toEqual(['A 0-75', 'B 75-165', 'C 165-255'])
    expect(startOf(items, 'Last drinks')).toBe(225)
    expect(startOf(items, 'Lights up')).toBe(240)
    expect(startOf(items, 'Load in')).toBe(-240)
    expect(times(saveItem(night, set('A', 0, 75), { ripple: false, end: 240 }))).toEqual(['A 0-75', 'B 60-150', 'C 150-240'])
  })

  it('swaps two sets of different lengths without a gap or overlap', () => {
    expect(times(moveSet(night, 'A', 1))).toEqual(['B 0-90', 'A 90-150', 'C 150-240'])
    expect(times(moveSet(night, 'C', -1))).toEqual(['A 0-60', 'C 60-150', 'B 150-240'])
    expect(moveSet(night, 'A', -1)).toBe(night)
    expect(moveSet(night, 'C', 1)).toBe(night)
  })
})

describe('checking a sheet', () => {
  const check = (items: RunItem[], names: string[] = [], end: number | null = 240) => checkSheet(items, { names, end, clock: TEN_PM })

  it('finds nothing wrong with a good one', () => expect(check(night, ['A', 'B', 'C'])).toEqual([]))

  it('finds a missing DJ, but not one sharing a set', () => {
    expect(check(night, ['Suski'])).toEqual(['Suski is on the lineup but has no set.'])
    expect(check([set('SUSKI b2b Ruffneck', 0, 240)], ['Suski', 'Ruffneck'])).toEqual([])
  })

  it('finds gaps, overlaps, a late start and a late or early finish', () => {
    expect(check([set('A', 30, 60), set('B', 80, 60), set('C', 150, 100)])).toEqual([
      'No music from doors at 10 PM until 10:30 PM.',
      'A and B overlap by 10 min.',
      '10 min with no music between B and C.',
      'C finishes 10 min after the event ends at 2 AM.',
    ])
    expect(check([set('A', 0, 180)])).toEqual(['No music for the last 1h, after A.'])
  })

  it('compares with whoever finishes last, not whoever started last', () => {
    expect(check([set('Long', 0, 240), set('Short', 30, 30)])).toEqual(['Long and Short overlap by 3h 30m.'])
  })

  it('asks for an end time when there is none', () => expect(check(night, [], null)).toEqual([expect.stringContaining('no end time')]))
})

describe('on the night', () => {
  it('knows what is on, what is next and how long is left', () => {
    expect(nightState(night, -10)).toMatchObject({ stage: 'before', now: null, next: { id: 'A' }, until: 10 })
    expect(nightState(night, 45)).toMatchObject({ stage: 'playing', now: { id: 'A' }, next: { id: 'B' }, left: 15, percent: 75, until: 15 })
    // On the dot, the next set has started.
    expect(nightState(night, 60).now?.id).toBe('B')
    expect(nightState([set('A', 0, 30), set('B', 60, 30)], 40)).toMatchObject({ stage: 'gap', now: null, next: { id: 'B' } })
    expect(nightState(night, 240)).toMatchObject({ stage: 'over', now: null, next: null })
  })

  it('running late stretches the set that is on and moves the rest, but not closing time', () => {
    const items = runLate(night, 45, 10, 240)
    expect(times(items)).toEqual(['A 0-70', 'B 70-160', 'C 160-250'])
    expect(startOf(items, 'Last drinks')).toBe(220)
    expect(startOf(items, 'Lights up')).toBe(240)
    expect(startOf(items, 'Load in')).toBe(-240)
    expect(minutesOver(items, 240)).toBe(10)
  })

  it('leaves jobs already ticked off where they are', () => {
    expect(startOf(runLate([...night, job('Early', 100, { done: true })], 45, 10, 240), 'Early')).toBe(100)
  })

  it('catches up by trimming the longest sets still to come', () => {
    const late = runLate(night, 45, 15, 240)
    const fixed = catchUp(late, 45, 240)
    expect(times(fixed)).toEqual(['A 0-75', 'B 75-155', 'C 155-240'])
    expect(minutesOver(fixed, 240)).toBe(0)
    expect(checkSheet(fixed, { names: [], end: 240, clock: TEN_PM })).toEqual([])
  })

  it('never trims a set below 15 minutes, and does what it can', () => {
    const items = [set('A', 0, 60), set('B', 60, 20), set('C', 80, 20)]
    const fixed = catchUp(items, 10, 60)
    expect(times(fixed)).toEqual(['A 0-60', 'B 60-75', 'C 75-90'])
    expect(minutesOver(fixed, 60)).toBe(30)
  })

  it('moves a set planned after closing too', () => {
    const fixed = catchUp([set('A', 0, 60), set('B', 60, 60), set('C', 120, 60)], 10, 110)
    expect(checkSheet(fixed, { names: [], end: null, clock: TEN_PM }).filter((p) => /overlap|no music/.test(p))).toEqual([])
  })

  it('cuts the last set short when nothing else is left to trim', () => {
    const fixed = catchUp([set('A', 0, 60), set('B', 60, 90)], 100, 120)
    expect(times(fixed)).toEqual(['A 0-60', 'B 60-120'])
    // Already past closing: it can only stop now.
    expect(times(catchUp([set('B', 60, 90)], 130.5, 120))).toEqual(['B 60-131'])
  })

  it('lists jobs still to do, soonest first', () => {
    expect(jobsLeft([job('Z', 5), job('Y', -5), job('X', 0, { done: true })]).map((j) => j.id)).toEqual(['Y', 'Z'])
  })
})

describe('sharing a sheet', () => {
  const items = [job('Pay the DJs', 250, { teamOnly: true }), job('Sound check', -60, { who: 'Sam, Alex & Jo', done: true }), set('Suski', 0, 60, { note: 'Vinyl' })]

  it('keeps team-only lines, and what is ticked off, away from the crew link', () => {
    const shared = crewSheet(items)
    expect(shared.map((i) => i.title)).toEqual(['Sound check', 'Suski'])
    expect(JSON.stringify(shared)).not.toMatch(/Pay|done|teamOnly/)
  })

  it('lists everyone once, and finds their lines', () => {
    expect(peopleOn(items)).toEqual(['Sam', 'Alex', 'Jo', 'Suski'])
    expect(items.filter((i) => isFor(i, 'alex')).map((i) => i.title)).toEqual(['Sound check'])
    expect(items.filter((i) => isFor(i, 'Suski')).map((i) => i.title)).toEqual(['Suski'])
  })
})

describe('reading a sheet from a browser', () => {
  it('tidies text and drops anything it does not know', () => {
    const res = readSheet([{ ...set(' A ', 0, 60), who: ' ', note: ' hi ', hack: 1, done: 'yes' }])
    expect(res).toEqual({ items: [{ id: 'A', kind: 'set', title: 'A', start: 0, length: 60, note: 'hi' }] })
  })

  it.each([
    ['not a list', {}],
    ['no name', [set('', 0, 60)]],
    ['two lines with one id', [set('A', 0, 60), set('A', 60, 60)]],
    ['an unknown kind', [{ ...set('A', 0, 60), kind: 'x' }]],
    ['no length', [set('A', 0, 0)]],
    ['a time days away', [job('A', 5000)]],
    ['half a minute', [job('A', 0.5)]],
    ['too many lines', Array.from({ length: 81 }, (_, i) => job(String(i), 0))],
    ['nothing in a line', [null]],
  ])('refuses %s', (_, value) => expect(readSheet(value)).toHaveProperty('error'))
})
