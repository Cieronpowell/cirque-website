import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EventCard } from '@/components/EventCard'
import { Socials } from '@/components/Socials'
import type { Event } from '@/payload-types'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img src={props.src as string} alt={props.alt as string} />,
}))

const event: Event = {
  id: 1,
  title: 'Cirque Takeover',
  slug: 'cirque-takeover',
  date: '2027-02-06T22:00:00-08:00',
  venue: { id: 7, name: 'The GLC', slug: 'the-glc', city: 'Whistler, BC', updatedAt: '', createdAt: '' },
  city: 'Whistler, BC',
  category: 'club-nights',
  updatedAt: '',
  createdAt: '',
}

describe('EventCard', () => {
  it('shows the title, date stub and location, and links to the event', () => {
    render(<EventCard event={event} />)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/events/cirque-takeover')
    expect(screen.getByRole('heading', { name: 'Cirque Takeover' })).toBeTruthy()
    expect(screen.getByText('SAT')).toBeTruthy()
    expect(screen.getByText('FEB')).toBeTruthy()
    expect(screen.getByText('06')).toBeTruthy()
    expect(screen.getByText('The GLC • Whistler, BC')).toBeTruthy()
  })

  it('uses the event image when there is one', () => {
    render(
      <EventCard
        event={{
          ...event,
          image: { id: 2, alt: 'Dance floor', url: '/img.jpg', updatedAt: '', createdAt: '' },
        }}
      />,
    )
    expect(screen.getByAltText('Dance floor').getAttribute('src')).toBe('/img.jpg')
  })
})

describe('Socials', () => {
  it('renders only the networks that have links', () => {
    render(<Socials links={{ instagram: 'https://instagram.com/x', spotify: '' }} />)
    expect(screen.getByLabelText('Cirque on Instagram')).toBeTruthy()
    expect(screen.queryByLabelText('Cirque on Spotify')).toBeNull()
  })
  it('renders nothing when no links are set', () => {
    const { container } = render(<Socials links={{}} />)
    expect(container.innerHTML).toBe('')
  })
})
