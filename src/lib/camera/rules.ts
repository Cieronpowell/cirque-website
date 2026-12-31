import { GRACE_HOURS } from '../eventQueries'
import { wallTimeToIso } from '../format'

/** Twelve, so people choose what to shoot instead of filming the night. */
export const SHOTS_PER_ROLL = 12
/** Photos are made small in the browser: about 500 KB. Anything much bigger didn't come from our page. */
export const MAX_SHOT_BYTES = 2 * 1024 * 1024
export const SHOT_WIDTH = 1080
export const SHOT_HEIGHT = 1440

const HOUR = 3_600_000
const TZ = 'America/Vancouver'

type Times = { date: string; endDate?: string | null }

/** An hour before the start, for the queue and the walk over. */
export const cameraOpens = (event: Times) => new Date(new Date(event.date).getTime() - HOUR)

/** The end, or a full night after the start when no end was set. */
export const cameraCloses = (event: Times) =>
  event.endDate ? new Date(event.endDate) : new Date(new Date(event.date).getTime() + GRACE_HOURS * HOUR)

/** The first noon in Whistler after the night ends. */
export function developsAt(event: Times): Date {
  const closes = cameraCloses(event)
  const day = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, dateStyle: 'short' }).format(at)
  const noon = (at: Date) => new Date(wallTimeToIso(`${day(at)}T12:00`))
  const same = noon(closes)
  return same > closes ? same : noon(new Date(closes.getTime() + 24 * HOUR))
}

/** How long photos that nobody put on the site are kept after they develop. */
export const KEEP_DAYS = 30
export const deletedAfter = (develops: Date) => new Date(develops.getTime() + KEEP_DAYS * 24 * HOUR)

export type CameraPhase = 'early' | 'open' | 'developing' | 'ready'

export function cameraPhase(event: Times, now = new Date()): CameraPhase {
  if (now < cameraOpens(event)) return 'early'
  if (now < cameraCloses(event)) return 'open'
  return now < developsAt(event) ? 'developing' : 'ready'
}

/** The date burned into the corner of each photo, e.g. "18 1 '27", in Whistler. */
export function dateStamp(at: Date) {
  const part = (type: 'day' | 'month' | 'year') =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, [type]: type === 'year' ? '2-digit' : 'numeric' }).format(at)
  return `${part('day')} ${part('month')} '${part('year')}`
}

/** A JPEG starts and ends the same way every time. */
export const looksLikeJpeg = (data: Uint8Array) =>
  data.length > 100 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff && data[data.length - 2] === 0xff && data[data.length - 1] === 0xd9
