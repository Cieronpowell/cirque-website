import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PageHero } from '@/components/PageHero'

describe('PageHero', () => {
  it('shows the title as the page heading with the kicker and intro', () => {
    render(<PageHero title="Events" kicker="Whistler, BC" intro="Club nights and more." />)
    expect(screen.getByRole('heading', { level: 1, name: 'Events' })).toBeTruthy()
    expect(screen.getByText('Whistler, BC')).toBeTruthy()
    expect(screen.getByText('Club nights and more.')).toBeTruthy()
  })

  it('leaves out the kicker and intro when they are not given', () => {
    const { container } = render(<PageHero title="DJs" intro={null} />)
    expect(container.querySelectorAll('p')).toHaveLength(0)
  })

  it('keeps every decoration out of the accessibility tree', () => {
    const { container } = render(<PageHero title="Gallery" />)
    for (const el of container.querySelectorAll('section > div:not(.relative), svg')) {
      expect(el.getAttribute('aria-hidden')).toBe('true')
    }
  })
})
