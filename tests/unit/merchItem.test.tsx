import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { MerchItem } from '@/components/MerchItem'
import type { Merch } from '@/payload-types'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img src={props.src as string} alt={props.alt as string} />,
}))

const tee: Merch = {
  id: 1,
  name: 'Smoke Tee',
  price: 40,
  available: true,
  sizes: ['S', 'M', 'L'],
  buyUrl: 'https://shop.example.com/tee',
  updatedAt: '',
  createdAt: '',
}

describe('MerchItem', () => {
  it('shows the name, a price tag, sizes and a Buy link', () => {
    render(<MerchItem item={tee} />)
    expect(screen.getByRole('heading', { name: 'Smoke Tee' })).toBeTruthy()
    expect(screen.getByTestId('price-tag').textContent).toBe('$40.00')
    expect(screen.getByText('S · M · L')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Buy/ }).getAttribute('href')).toBe('https://shop.example.com/tee')
    expect(screen.queryByText('Sold out')).toBeNull()
  })

  it('stamps sold-out items and hides the Buy link', () => {
    render(<MerchItem item={{ ...tee, available: false }} />)
    expect(screen.getByText('Sold out')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('leaves the tag off when there is no price', () => {
    render(<MerchItem item={{ ...tee, price: null }} />)
    expect(screen.queryByTestId('price-tag')).toBeNull()
  })
})
