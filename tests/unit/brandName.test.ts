import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/** Places in `text` that say "Cirque" without "the" before it (line breaks and comment marks allowed). */
function bareNames(text: string) {
  const named = /\b[Tt]he(?:<\/span>)?[\s*/]+$/
  return [...text.matchAll(/\bCirque\b/g)]
    .filter((m) => !named.test(text.slice(0, m.index)))
    .map((m) => text.slice(Math.max(0, m.index - 30), m.index + 30).trim())
}

describe('brand name', () => {
  it('spots a missing "the"', () => {
    expect(bareNames('Tickets from Cirque')).toEqual(['Tickets from Cirque'])
    expect(bareNames('The Cirque Whistler, a night with the\n * Cirque')).toEqual([])
  })

  it('is always "the Cirque" on the site, in the admin and in emails', () => {
    const files = execFileSync('git', ['ls-files', 'src', 'public', 'scripts'], { encoding: 'utf8' })
      .split('\n')
      // Old migrations are history and must not change.
      .filter((f) => /\.(tsx?|mjs|js|s?css|html|svg|webmanifest)$/.test(f) && !f.startsWith('src/migrations/'))
    expect(files.length).toBeGreaterThan(50)
    const found = files.flatMap((f) => bareNames(readFileSync(f, 'utf8')).map((where) => `${f}: ${where}`))
    expect(found).toEqual([])
  })
  it('is "the Cirque" in the docs too', () => {
    // AGENTS.md is left out: it quotes the wrong name to explain the rule.
    const files = execFileSync('git', ['ls-files', 'docs/*.md', 'README.md', 'CONTRIBUTING.md'], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
    expect(files.length).toBeGreaterThan(4)
    expect(files.flatMap((f) => bareNames(readFileSync(f, 'utf8')).map((where) => `${f}: ${where}`))).toEqual([])
  })
})
