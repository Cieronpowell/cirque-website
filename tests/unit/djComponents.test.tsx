import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DJCard } from '@/components/DJCard'
import { DJLinks } from '@/components/DJLinks'
import { DJPhotos } from '@/components/DJPhotos'
import { Lineup } from '@/components/Lineup'
import { isActive, rightLinks } from '@/components/SiteHeader'
import type { Dj } from '@/payload-types'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

const dj: Dj = {
  id: 7,
  name: 'DJ Ringmaster',
  slug: 'dj-ringmaster',
  genres: ['House', 'Disco'],
  shortBio: 'Whistler’s loudest top hat.',
  updatedAt: '',
  createdAt: '',
}

describe('DJCard', () => {
  it('shows name, genres and short bio, and links to the profile', () => {
    render(<DJCard dj={dj} />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/djs/dj-ringmaster')
    expect(screen.getByRole('heading', { name: 'DJ Ringmaster' })).toBeTruthy()
    expect(screen.getByText('House · Disco')).toBeTruthy()
    expect(screen.getByText('Whistler’s loudest top hat.')).toBeTruthy()
    expect(screen.queryByText('Resident')).toBeNull()
  })
  it('uses the photo, falling back to the DJ name for alt text, and badges residents', () => {
    render(
      <DJCard dj={{ ...dj, resident: true, photo: { id: 1, alt: '', url: '/dj.jpg', updatedAt: '', createdAt: '' } }} />,
    )
    expect(screen.getByAltText('DJ Ringmaster').getAttribute('src')).toBe('/dj.jpg')
    expect(screen.getByText('Resident')).toBeTruthy()
  })
})

describe('DJLinks', () => {
  it('renders a labelled link for each filled-in network, opening in a new tab', () => {
    render(<DJLinks name="DJ Ringmaster" links={{ soundcloud: 'https://soundcloud.com/x', mixcloud: 'https://mixcloud.com/x' }} />)
    const sc = screen.getByRole('link', { name: 'DJ Ringmaster on SoundCloud' })
    expect(sc.getAttribute('href')).toBe('https://soundcloud.com/x')
    expect(sc.getAttribute('rel')).toContain('noopener')
    expect(screen.getByRole('link', { name: 'DJ Ringmaster on Mixcloud' })).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })
  it('renders nothing without links', () => {
    const { container } = render(<DJLinks name="x" links={{}} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('Lineup', () => {
  it('links DJs with profiles, then lists other artists by name', () => {
    render(<Lineup djs={[dj]} others={[{ id: 'a', name: 'Guest MC' }]} />)
    expect(screen.getByRole('heading', { name: 'Lineup' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /DJ Ringmaster/ }).getAttribute('href')).toBe('/djs/dj-ringmaster')
    expect(screen.getByText('Guest MC')).toBeTruthy()
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toContain('DJ Ringmaster')
    expect(items[1]).toBe('Guest MC')
  })
  it('skips unpopulated DJs and renders nothing for an empty lineup', () => {
    const { container } = render(<Lineup djs={[3]} others={[]} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('navigation', () => {
  it('has a DJs link that stays active on profile pages', () => {
    expect(rightLinks.map((l) => l.href)).toContain('/djs')
    expect(isActive('/djs/dj-ringmaster', '/djs')).toBe(true)
  })
})

describe('DJPhotos', () => {
  const photo = { id: 1, url: '/a.jpg', alt: '', width: 800, height: 600, caption: 'Peak time', event: { title: 'The Cirque Takeover', slug: 'cirque-takeover' } }
  it('shows thumbnails that open full size, each linked to its event', () => {
    render(<DJPhotos name="DJ Ringmaster" photos={[photo, { ...photo, id: 2, caption: null, event: null }]} />)
    expect(screen.getAllByTestId('dj-photo')).toHaveLength(2)
    expect(screen.getAllByAltText('DJ Ringmaster at the Cirque')).toHaveLength(2)
    const open = screen.getByRole('link', { name: 'Open photo: Peak time' })
    expect(open.getAttribute('href')).toBe('/a.jpg')
    expect(screen.getByText('Peak time').closest('figcaption')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open photo: DJ Ringmaster' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'The Cirque Takeover' }).getAttribute('href')).toBe('/events/cirque-takeover')
    expect(screen.queryByRole('navigation', { name: 'Photo pages' })).toBeNull()
  })
  it('shows a caption on a photo with no event, and no empty caption without either', () => {
    render(<DJPhotos name="x" photos={[{ ...photo, event: null }, { ...photo, id: 2, caption: null, event: null }]} />)
    expect([...document.querySelectorAll('figcaption')].map((c) => c.textContent)).toEqual(['Peak time'])
  })
  it('links to newer and older pages, and only shows the ones that exist', () => {
    const { rerender } = render(<DJPhotos name="x" photos={[photo]} page={1} totalPages={3} pageHref={(p) => `/djs/x?photos=${p}`} />)
    const nav = screen.getByRole('navigation', { name: 'Photo pages' })
    expect(nav.textContent).toContain('Page 1 of 3')
    expect(screen.getByRole('link', { name: 'Older' }).getAttribute('href')).toBe('/djs/x?photos=2')
    expect(screen.queryByRole('link', { name: 'Newer' })).toBeNull()

    rerender(<DJPhotos name="x" photos={[photo]} page={3} totalPages={3} pageHref={(p) => `/djs/x?photos=${p}`} />)
    expect(screen.getByRole('link', { name: 'Newer' }).getAttribute('href')).toBe('/djs/x?photos=2')
    expect(screen.queryByRole('link', { name: 'Older' })).toBeNull()
  })
  it('renders nothing without photos', () => {
    const { container } = render(<DJPhotos name="x" photos={[]} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('DJCard tilt', () => {
  it('tilts prints in a repeating pattern so a grid looks pinned up by hand', () => {
    const { rerender } = render(<DJCard dj={dj} tilt={0} />)
    expect(screen.getByTestId('dj-card').className).toContain('-rotate-1')
    rerender(<DJCard dj={dj} tilt={5} />)
    expect(screen.getByTestId('dj-card').className).toContain(' rotate-1')
  })
})
