import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'

import { ListCell, MoneyCell, PromoAmountCell, PromoUsesCell, YesNoCell } from '@/components/admin/PlainCells'

const text = (cell: ReactElement) => render(cell).container.textContent

describe('plain-word list cells', () => {
  it('shows money with a dollar sign and cents, and tells $0 from nothing', () => {
    expect(text(<MoneyCell cellData={21.5} />)).toBe('$21.50')
    expect(text(<MoneyCell cellData={0} />)).toBe('$0.00')
    expect(text(<MoneyCell cellData={null} />)).toBe('–')
  })

  it('says Yes or No', () => {
    expect(text(<YesNoCell cellData={true} />)).toBe('Yes')
    expect(text(<YesNoCell cellData={false} />)).toBe('No')
    expect(text(<YesNoCell cellData={undefined} />)).toBe('No')
  })

  it('lists words with commas', () => {
    expect(text(<ListCell cellData={['House', 'Drum & Bass']} />)).toBe('House, Drum & Bass')
    expect(text(<ListCell cellData={[]} />)).toBe('–')
    expect(text(<ListCell cellData={null} />)).toBe('–')
  })

  it('shows a promo amount as a percent or as dollars', () => {
    expect(text(<PromoAmountCell cellData={10} rowData={{ id: 1, discountType: 'percent' }} />)).toBe('10%')
    expect(text(<PromoAmountCell cellData={5} rowData={{ id: 1, discountType: 'fixed' }} />)).toBe('$5.00')
    expect(text(<PromoAmountCell cellData={undefined} rowData={{ id: 1 }} />)).toBe('–')
  })

  it('says Unlimited when a promo code has no limit', () => {
    expect(text(<PromoUsesCell cellData={0} />)).toBe('Unlimited')
    expect(text(<PromoUsesCell cellData={null} />)).toBe('Unlimited')
    expect(text(<PromoUsesCell cellData={50} />)).toBe('50')
  })
})
