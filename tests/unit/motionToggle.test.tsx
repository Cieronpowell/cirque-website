import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'

import { MotionToggle } from '@/components/MotionToggle'

beforeEach(() => localStorage.clear())

describe('MotionToggle', () => {
  it('pauses everything that moves, remembers it, and can start it again', () => {
    const { unmount } = render(<MotionToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Pause motion' }))
    expect(document.documentElement.dataset.motion).toBe('paused')
    unmount()

    render(<MotionToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Play motion' }))
    expect(document.documentElement.dataset.motion).toBe('on')
  })

  it('covers every animation the site has', () => {
    const css = readFileSync('src/app/(frontend)/globals.css', 'utf8')
    const animations = [...css.matchAll(/@utility (animate-[\w-]+)/g)].map((m) => m[1])
    const paused = css.slice(css.indexOf("html[data-motion='paused']"))
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'), css.indexOf("html[data-motion='paused']"))
    expect(animations.length).toBeGreaterThan(5)
    for (const name of animations) {
      expect(paused, name).toContain(`.${name}`)
      expect(reduced, name).toContain(`.${name}`)
    }
  })
})
