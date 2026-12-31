export const MAX_CREW_NAME = 24
export const MAX_MEMBER_NAME = 20

/** Trims typed text to one plain line of at most `max` characters. Empty when there's nothing left. */
export function cleanName(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return ''
  const line = raw.replace(/[\p{C}\s]+/gu, ' ').trim()
  // By character, so an emoji is never cut in half.
  return Array.from(line).slice(0, max).join('').trim()
}

/** Accepts a crew's code, or a whole link to it. */
export function crewCodeFrom(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.trim().replace(/^.*(?:\/crew\/|[?&]crew=)/i, '').replace(/[?#&/].*$/, '').toUpperCase()
  return isCrewCode(code) ? code : null
}

/** Long enough that nobody finds a crew by guessing. */
export const CREW_CODE_LENGTH = 10
export const isCrewCode = (v: unknown): v is string => typeof v === 'string' && /^[A-HJKMNP-Z2-9]{10}$/.test(v)
