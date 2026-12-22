import { describe, expect, it } from 'vitest'

import { addressLine, checkAddress } from '@/lib/merch/address'
import { addLine, matchCart, merchTotals, parseCart, setQuantity, type CartLine, type ShopProduct } from '@/lib/merch/cart'
import { validateStock } from '@/lib/validators'

const tee: CartLine = { productId: '1', size: 'M', quantity: 2 }
const products: ShopProduct[] = [{ id: '1', name: 'Tee', price: 4000, sizes: [{ size: 'M', left: 3 }, { size: 'L', left: 0 }] }]

describe('the cart', () => {
  it('reads a saved cart and drops anything that is not a proper line', () => {
    expect(parseCart(JSON.stringify([tee]))).toEqual([tee])
    expect(parseCart([{ ...tee, price: 1 }])).toEqual([tee])
    for (const bad of ['{oops', '{}', null, [null], [{ ...tee, size: 'Huge' }], [{ ...tee, quantity: 0 }], [{ ...tee, quantity: 1.5 }], [{ ...tee, productId: "1' OR 1" }]])
      expect(parseCart(bad)).toEqual([])
  })

  it('adds repeats together, up to 10 of one thing', () => {
    expect(parseCart([tee, tee])).toEqual([{ ...tee, quantity: 4 }])
    expect(parseCart([{ ...tee, quantity: 999 }])).toEqual([{ ...tee, quantity: 10 }])
  })

  it('never adds more than are left, and keeps sizes apart', () => {
    expect(addLine([tee], { ...tee, quantity: 5 }, 3)).toEqual([{ ...tee, quantity: 3 }])
    expect(addLine([tee], { ...tee, size: 'L', quantity: 1 })).toHaveLength(2)
    expect(addLine([], tee, 0)).toEqual([])
  })

  it('takes a line out at 0', () => {
    expect(setQuantity([tee], '1', 'M', 0)).toEqual([])
    expect(setQuantity([tee], '1', 'L', 5)).toEqual([tee])
  })

  it('cuts the cart to what is left and says so', () => {
    expect(matchCart([tee], products)).toMatchObject({ changed: false, lines: [{ quantity: 2, left: 3 }] })
    expect(matchCart([{ ...tee, quantity: 5 }], products)).toMatchObject({ changed: true, lines: [{ quantity: 3 }] })
    expect(matchCart([{ ...tee, size: 'L' }, { ...tee, productId: '9' }], products)).toEqual({ changed: true, lines: [] })
  })

  it('adds up items, shipping and GST', () => {
    const lines = [{ price: 4000, quantity: 2 }]
    expect(merchTotals(lines, { shipping: 0, gstEnabled: false, gstRate: 5 })).toEqual({ subtotal: 8000, shipping: 0, gst: 0, total: 8000 })
    expect(merchTotals(lines, { shipping: 1500, gstEnabled: true, gstRate: 5 })).toEqual({ subtotal: 8000, shipping: 1500, gst: 475, total: 9975 })
  })
})

describe('delivery address', () => {
  const good = { line1: '1 Village Stroll', line2: '4', postalCode: 'v8e0a1' }
  it('tidies a good one', () => {
    const res = checkAddress(good)
    expect(res).toMatchObject({ ok: true, address: { postalCode: 'V8E 0A1' } })
    if (res.ok) expect(addressLine(res.address)).toBe('4, 1 Village Stroll, Whistler, BC V8E 0A1')
    expect(checkAddress({ ...good, postalCode: 'V0N-1B4' })).toMatchObject({ ok: true })
    expect(addressLine(null)).toBe('')
  })
  it('says which part is wrong', () => {
    expect(checkAddress({ ...good, line1: ' ' })).toMatchObject({ ok: false, field: 'line1' })
    expect(checkAddress({ ...good, postalCode: '90210' })).toMatchObject({ ok: false, field: 'postalCode' })
    expect(checkAddress(undefined)).toMatchObject({ ok: false })
  })
  it('only delivers in Whistler', () => {
    for (const postalCode of ['V6B 1A1', 'V8B 0A1', 'V0N 2L0'])
      expect(checkAddress({ ...good, postalCode })).toMatchObject({ ok: false, field: 'postalCode', error: 'Sorry, we only deliver in Whistler.' })
  })
})

describe('validateStock', () => {
  it('wants whole numbers and each size once', () => {
    expect(validateStock(undefined)).toBe(true)
    expect(validateStock([{ size: 'S', quantity: 0 }, { size: 'M', quantity: 5 }])).toBe(true)
    expect(validateStock([{ size: 'S', quantity: 1 }, { size: 'S', quantity: 2 }])).toMatch(/only be listed once/)
    expect(validateStock([{ size: 'S', quantity: 1.5 }])).toMatch(/whole number/)
    expect(validateStock([{ size: 'S', quantity: -1 }])).toMatch(/whole number/)
  })
})
