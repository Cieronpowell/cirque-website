import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Atmosphere, GRAIN_TILE } from '@/components/Atmosphere'

describe('Atmosphere', () => {
  it('defines the #rough filter used by the rough utility', () => {
    const { container } = render(<Atmosphere />)
    expect(container.querySelector('filter#rough feDisplacementMap')).toBeTruthy()
  })

  it('adds a grain layer that is hidden from screen readers and never catches clicks', () => {
    const { getByTestId } = render(<Atmosphere />)
    const grain = getByTestId('atmosphere')
    expect(grain.getAttribute('aria-hidden')).toBe('true')
    expect(grain.className).toContain('pointer-events-none')
    expect(grain.className).toContain('fixed')
    // Blend modes on a fixed full-screen layer re-composite every scroll frame on phones.
    expect(grain.className).not.toContain('mix-blend')
  })

  it('uses a self-contained SVG tile, so the grain needs no network request', () => {
    expect(GRAIN_TILE.startsWith('url("data:image/svg+xml,')).toBe(true)
    expect(GRAIN_TILE).toContain('feTurbulence')
  })
})
