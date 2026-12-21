import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TierActiveCell, TierLimitCell, TierPriceCell } from '@/components/admin/TierCells'

describe('ticket tier table cells', () => {
  it('shows the price as money', () => {
    render(<TierPriceCell cellData={20} />)
    expect(screen.getByText('$20.00')).toBeDefined()
  })

  it('shows a free tier as $0.00, not as missing', () => {
    render(<TierPriceCell cellData={0} />)
    expect(screen.getByText('$0.00')).toBeDefined()
  })

  it.each([null, undefined])('says No limit when the limit is %s', (cellData) => {
    render(<TierLimitCell cellData={cellData} />)
    expect(screen.getByText('No limit')).toBeDefined()
  })

  it('shows the limit per person when there is one', () => {
    render(<TierLimitCell cellData={2} />)
    expect(screen.getByText('2')).toBeDefined()
  })

  it('says Active or Hidden instead of true or false', () => {
    const { rerender } = render(<TierActiveCell cellData={true} />)
    expect(screen.getByText('Active')).toBeDefined()
    rerender(<TierActiveCell cellData={false} />)
    expect(screen.getByText('Hidden')).toBeDefined()
  })
})
