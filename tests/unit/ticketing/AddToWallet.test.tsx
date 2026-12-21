import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { AddToWallet } from '@/components/tickets/AddToWallet'

it("links to that ticket's pass and says which ticket it is", () => {
  render(<AddToWallet code="AAAAAAAAAAAAAAAAAAAA" label="ticket 2" />)
  const link = screen.getByRole('link', { name: 'Add to Apple Wallet: ticket 2' })
  expect(link.textContent).toBe('Add to Apple Wallet')
  expect(link.getAttribute('href')).toBe('/tickets/wallet/AAAAAAAAAAAAAAAAAAAA')
})
