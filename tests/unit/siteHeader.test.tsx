import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/events/cirque-takeover' }))

import { SiteHeader } from '@/components/SiteHeader'

describe('SiteHeader on desktop', () => {
  it('shows only the section links, with no sign up button', () => {
    render(<SiteHeader />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const label of ['Home', 'Events', 'About', 'DJs', 'Gallery', 'Merch']) {
      expect(within(nav).getByRole('link', { name: label })).toBeTruthy()
    }
    expect(within(nav).queryByRole('link', { name: /sign up/i })).toBeNull()
  })
})

describe('SiteHeader on phones', () => {
  it('keeps a Tickets button in the top bar that goes to the events list', () => {
    render(<SiteHeader />)
    const tickets = screen.getByRole('link', { name: 'Tickets' })
    expect(tickets.getAttribute('href')).toBe('/events')
  })

  it('lists every section in the full-screen menu and marks the current one', () => {
    render(<SiteHeader />)
    const menu = screen.getByRole('navigation', { name: 'Mobile', hidden: true })
    for (const label of ['Events', 'About', 'DJs', 'Gallery', 'Merch', 'Home', 'Sign up for presale']) {
      expect(within(menu).getByRole('link', { name: label, hidden: true })).toBeTruthy()
    }
    expect(within(menu).getByRole('link', { name: 'Events', hidden: true }).getAttribute('aria-current')).toBe('page')
    expect(within(menu).getByRole('link', { name: 'Merch', hidden: true }).getAttribute('aria-current')).toBeNull()
  })

  it('labels the menu toggle in words, not just an icon', () => {
    render(<SiteHeader />)
    expect(screen.getByText('Menu')).toBeTruthy()
  })

  it('closes the menu when a link is tapped, even the current page, and on Escape', () => {
    const { container } = render(<SiteHeader />)
    const details = container.querySelector('details')!
    const menu = screen.getByRole('navigation', { name: 'Mobile', hidden: true })
    details.open = true
    fireEvent.click(within(menu).getByRole('link', { name: 'Events', hidden: true }))
    expect(details.open).toBe(false)
    details.open = true
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(details.open).toBe(false)
  })

  it('holds the page behind the open menu still, and gives focus back on Escape', () => {
    const { container } = render(
      <>
        <SiteHeader />
        <main />
        <footer />
      </>,
    )
    const details = container.querySelector('details')!
    const main = container.querySelector('main')!
    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(main.hasAttribute('inert')).toBe(true)
    expect(document.documentElement.style.overflow).toBe('hidden')

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent(details, new Event('toggle'))
    expect(document.activeElement).toBe(container.querySelector('summary'))
    expect(main.hasAttribute('inert')).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
  })
})
