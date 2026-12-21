import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EventBuyBar } from '@/components/EventBuyBar'

describe('EventBuyBar', () => {
  it('shows the tier on sale and jumps to the ticket picker', () => {
    render(<EventBuyBar tier={{ name: 'Early bird', price: 25 }} />)
    expect(screen.getByTestId('buy-bar').textContent).toContain('Early bird · $25.00')
    expect(screen.getByRole('link', { name: /Buy tickets/ }).getAttribute('href')).toBe('#tickets')
  })

  it('says when the night is sold out, with nothing to tap', () => {
    render(<EventBuyBar tier="sold-out" />)
    expect(screen.getByTestId('buy-bar').textContent).toContain('Sold out')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('opens the external ticket link when the site does not sell the event', () => {
    render(<EventBuyBar tier={null} ticketUrl="https://ra.co/events/1" />)
    const link = screen.getByRole('link', { name: /Get tickets/ })
    expect(link.getAttribute('href')).toBe('https://ra.co/events/1')
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('renders nothing when there is nothing to buy', () => {
    const { container } = render(<EventBuyBar tier={null} ticketUrl={null} />)
    expect(container.innerHTML).toBe('')
  })
})
