import type { Night } from './night'

/** What each part of the page is, which decides what the camera does there. */
export type Kind =
  'label' | 'groove' | 'event' | 'hush' | 'drop' | 'names' | 'residents' | 'photos' | 'close'
/** One stop on the page. `words` are pressed into the record there, a line each. */
export type Chapter = { kind: Kind; words: string[]; night?: Night }

const upper = (s: string) => s.toLocaleUpperCase('en')
/** The most names that fit on the record at once. */
export const MOST = 5

/** Splits a name over two even lines: at a space if it has one, or in half when it's short enough to read. */
export function stack(name: string): string[] {
  const words = upper(name).trim().split(/\s+/)
  if (words.length > 1) {
    const splits = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length))
    return splits.reduce((best, next) => (longest(next) < longest(best) ? next : best))
  }
  const [word] = words
  const half = Math.ceil(word.length / 2)
  return word.length > 3 && word.length <= 6 ? [word.slice(0, half), word.slice(half)] : [word]
}

/** The whole page in order. The sections and the camera both come from this one list. */
export function chaptersFor(
  nights: { night: Night; star: boolean }[],
  residents: string[],
): Chapter[] {
  return [
    { kind: 'label', words: [] },
    { kind: 'groove', words: [] },
    ...nights.flatMap(({ night, star }): Chapter[] =>
      star
        ? [
            { kind: 'hush', words: [], night },
            { kind: 'drop', words: stack(night.title), night },
            { kind: 'names', words: night.lineup.slice(0, MOST).map(upper), night },
          ]
        : [{ kind: 'event', words: [night.day, upper(night.month)], night }],
    ),
    ...(residents.length
      ? [{ kind: 'residents' as const, words: residents.slice(0, MOST).map(upper) }]
      : []),
    { kind: 'photos', words: [] },
    { kind: 'close', words: [] },
  ]
}
