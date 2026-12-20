/**
 * Which event the door scanner starts on: the latest one that has already started (doors are
 * open), or if none has, the next one. Back-to-back Friday and Saturday nights pick Saturday on
 * Saturday.
 */
export function pickDoorEvent<T extends { id: number | string; date: string }>(events: T[], now = new Date()): T | null {
  const started = events.filter((e) => new Date(e.date) <= new Date(now.getTime() + 3 * 3600_000))
  if (started.length) return started.reduce((a, b) => (new Date(a.date) > new Date(b.date) ? a : b))
  return events.reduce<T | null>((a, b) => (!a || new Date(b.date) < new Date(a.date) ? b : a), null)
}
