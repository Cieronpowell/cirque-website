import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const DIR = '.github/workflows'
const files = readdirSync(DIR).filter((f) => f.endsWith('.yml'))
const read = (file: string) => readFileSync(`${DIR}/${file}`, 'utf8')

describe('GitHub workflows', () => {
  it.each(files)('%s says what its token may do, and that is never everything', (file) => {
    const text = read(file)
    expect(text).toMatch(/^ *permissions:\n/m)
    expect(text).not.toMatch(/write-all/)
    expect(text).not.toMatch(/^ *contents: write/m)
  })

  // A tag can be moved to different code. GitHub's own actions and the reviewer are the exceptions.
  it('pin actions made by others to an exact commit', () => {
    const uses = files.flatMap((f) => [...read(f).matchAll(/uses: (\S+)/g)].map((m) => m[1]))
    const others = uses.filter((u) => !/^(\.\/|actions\/|anthropics\/)/.test(u))
    expect(others.length).toBeGreaterThan(0)
    for (const u of others) expect(u).toMatch(/@[0-9a-f]{40}$/)
  })

  it('never run a stranger’s pull request with the site’s secrets', () => {
    for (const f of files) expect(read(f), f).not.toContain('pull_request_target')
  })
})
