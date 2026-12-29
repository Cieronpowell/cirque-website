import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { DEFAULT_DESIGN, designPreview, DESIGNS, isDesignKey } from '@/designs/list'

const ROOT = 'src/designs'
const keys = Object.keys(DESIGNS)
const foldersIn = (dir: string) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? [f.name] : []))

/** The design folder an import reaches into, if any. The list, types and index beside the folders are shared. */
function designOf(file: string, target: string) {
  const full = target.startsWith('@/') ? path.join('src', target.slice(2)) : target.startsWith('.') ? path.join(path.dirname(file), target) : ''
  const [first] = path.relative(ROOT, full).split(path.sep)
  return keys.includes(first) ? first : null
}

/** Every import, however it is written, that breaks a boundary. */
function strays(file: string, code: string) {
  const own = file.startsWith(`${ROOT}/`) ? file.split('/')[2] : null
  return [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map((m) => ({ target: m[1], design: designOf(file, m[1]) }))
    .filter(({ design }) => design && design !== own && !(own && keys.includes(own) && design === DEFAULT_DESIGN))
    .map(({ target }) => `${file}: ${target}`)
}

describe('design folders', () => {
  it('match the list, both in the code and in public', () => {
    expect(foldersIn(ROOT).sort()).toEqual([...keys].sort())
    expect(foldersIn('public/designs').sort()).toEqual([...keys].sort())
  })

  it.each(keys.filter((k) => k !== DEFAULT_DESIGN))('%s has notes and tests', (key) => {
    expect(existsSync(`${ROOT}/${key}/README.md`)).toBe(true)
    expect(existsSync(`tests/unit/designs/${key}.test.ts`) || existsSync(`tests/unit/designs/${key}.test.tsx`)).toBe(true)
    expect(existsSync(`tests/e2e/designs/${key}.e2e.spec.ts`)).toBe(true)
  })

  it.each(keys)('%s has a picture for the picker', (key) => {
    expect(isDesignKey(key) && existsSync(`public${designPreview(key)}`)).toBe(true)
  })

  it('spots an import that crosses a boundary', () => {
    expect(strays('src/lib/a.ts', "import { x } from '@/designs/last-light/timeline'")).toHaveLength(1)
    expect(strays('src/components/a.ts', "const x = await import('../designs/last-light')")).toHaveLength(1)
    expect(strays('src/designs/house-lights/a.ts', "import '../last-light/night.css'")).toHaveLength(1)
    expect(strays('src/designs/house-lights/engine/a.ts', "import { a } from '../../basic'\nimport { b } from './b'")).toEqual([])
    expect(strays('src/lib/a.ts', "import { DESIGNS } from '@/designs/list'")).toEqual([])
  })

  it('keep to themselves', () => {
    const files = execFileSync('git', ['ls-files', 'src'], { encoding: 'utf8' })
      .split('\n')
      // index.ts is the one place that loads them.
      .filter((f) => /\.tsx?$/.test(f) && f !== `${ROOT}/index.ts` && existsSync(f))
    expect(files.length).toBeGreaterThan(100)
    expect(files.flatMap((f) => strays(f, readFileSync(f, 'utf8')))).toEqual([])
  })
})
