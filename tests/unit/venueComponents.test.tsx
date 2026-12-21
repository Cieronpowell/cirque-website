import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { VenueDetails } from '@/components/VenueDetails'
import type { Venue } from '@/payload-types'

const venue: Venue = {
  id: 3,
  name: 'The GLC',
  slug: 'the-glc',
  address: '4290 Mountain Square',
  city: 'Whistler, BC',
  teamNotes: { contact: 'Secret manager number' },
  updatedAt: '',
  createdAt: '',
}

describe('VenueDetails', () => {
  it('links the venue name to its page and shows the address and directions', () => {
    render(<VenueDetails venue={venue} />)
    expect(screen.getByRole('link', { name: 'The GLC' }).getAttribute('href')).toBe('/venues/the-glc')
    expect(screen.getByText('4290 Mountain Square')).toBeTruthy()
    expect(screen.getByText('Whistler, BC')).toBeTruthy()
    const directions = screen.getByRole('link', { name: /Get directions/ })
    expect(directions.getAttribute('href')).toContain('google.com/maps')
    expect(directions.getAttribute('target')).toBe('_blank')
  })

  it("doesn't link the name on the venue's own page", () => {
    render(<VenueDetails venue={venue} linkName={false} />)
    expect(screen.queryByRole('link', { name: 'The GLC' })).toBeNull()
    expect(screen.getByText('The GLC')).toBeTruthy()
  })

  it('never shows team notes', () => {
    const { container } = render(<VenueDetails venue={venue} />)
    expect(container.textContent).not.toContain('Secret manager number')
  })
})
