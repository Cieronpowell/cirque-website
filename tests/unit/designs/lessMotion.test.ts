import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LESS_MOTION_COOKIE, LESS_MOTION_SCRIPT } from '@/designs/lessMotion'

let jar = ''
let refuses = false
let changed = () => {}
const asks = { matches: false, addEventListener: (_: string, f: () => void) => (changed = f) }
const reload = vi.fn()

/** Runs the script as a page load would, in a pretend browser. */
function load(pathname = '/', protocol = 'https:') {
  const document = {
    get cookie() {
      return jar
    },
    set cookie(text: string) {
      if (refuses) return
      expect(text.includes('; secure')).toBe(protocol === 'https:')
      jar = text.includes('max-age=0') ? '' : `other=1; ${text.split(';')[0]}`
    },
  }
  new Function('window', 'document', 'location', LESS_MOTION_SCRIPT)({ matchMedia: () => asks }, document, { reload, pathname, protocol })
}

describe('the less motion script', () => {
  beforeEach(() => {
    jar = ''
    refuses = false
    asks.matches = false
    reload.mockClear()
  })

  it('leaves everyone else alone', () => {
    load()
    expect(jar).toBe('')
    expect(reload).not.toHaveBeenCalled()
  })

  it('tells the server once, then stays put', () => {
    asks.matches = true
    load()
    expect(jar).toContain(`${LESS_MOTION_COOKIE}=1`)
    expect(reload).toHaveBeenCalledTimes(1)
    load()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('works without https, for local development', () => {
    asks.matches = true
    load('/', 'http:')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('goes back to the design when the setting is switched off', () => {
    jar = `${LESS_MOTION_COOKIE}=1`
    load()
    expect(jar).toBe('')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('never loops when cookies are refused', () => {
    refuses = true
    asks.matches = true
    load()
    expect(reload).not.toHaveBeenCalled()
  })

  it('follows a change on the homepage right away, but never reloads a page someone may be filling in', () => {
    load('/merch/cart')
    asks.matches = true
    changed()
    expect(jar).toContain(`${LESS_MOTION_COOKIE}=1`)
    expect(reload).not.toHaveBeenCalled()

    jar = ''
    asks.matches = false
    load('/')
    asks.matches = true
    changed()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
