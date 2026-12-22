import { fireEvent, render, screen } from '@testing-library/react'
import type { Access, Payload } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FeatureSwitches } from '@/components/admin/FeatureSwitches'
import { FEATURES, isFeatureKey, isFeatureOn, whenFeatureOn } from '@/lib/featureFlags'

const field = vi.hoisted(() => ({ value: null as string[] | null, setValue: vi.fn(), disabled: false }))
vi.mock('@payloadcms/ui', () => ({ useField: () => field }))

const saved = (enabled?: string[] | null) => ({ findGlobal: async () => ({ enabled }) }) as unknown as Payload

describe('isFeatureOn', () => {
  it('is off until switched on', async () => {
    expect(await isFeatureOn(saved(undefined), 'appleWallet')).toBe(false)
    expect(await isFeatureOn(saved(null), 'appleWallet')).toBe(false)
    expect(await isFeatureOn(saved([]), 'appleWallet')).toBe(false)
    expect(await isFeatureOn(saved(['appleWallet']), 'appleWallet')).toBe(true)
  })

  it('knows only the listed features', () => {
    expect(isFeatureKey('appleWallet')).toBe(true)
    expect(isFeatureKey('retired')).toBe(false)
    expect(isFeatureKey('toString')).toBe(false)
  })
})

describe('whenFeatureOn', () => {
  const ask = (enabled: string[], rule: Access) =>
    whenFeatureOn('appleWallet', rule)({ req: { payload: saved(enabled) } } as unknown as Parameters<Access>[0])

  it('reads the switches once per request, and again for the next one', async () => {
    const payload = saved(['appleWallet'])
    const findGlobal = vi.spyOn(payload, 'findGlobal')
    const rule = whenFeatureOn('appleWallet', () => true)
    const args = () => ({ req: { payload } }) as unknown as Parameters<Access>[0]
    const first = args()
    expect(await Promise.all([rule(first), rule(first), whenFeatureOn('contacts', () => true)(first)])).toEqual([true, true, false])
    expect(findGlobal).toHaveBeenCalledTimes(1)
    await rule(args())
    expect(findGlobal).toHaveBeenCalledTimes(2)
  })

  it('refuses while the feature is off, then follows the normal rule', async () => {
    const mine = { id: { equals: 1 } }
    expect(await ask([], () => true)).toBe(false)
    expect(await ask(['appleWallet'], () => mine)).toEqual(mine)
    expect(await ask(['appleWallet'], () => false)).toBe(false)
  })
})

describe('FeatureSwitches', () => {
  const wallet = () => screen.getByRole('switch', { name: FEATURES.appleWallet.label }) as HTMLInputElement
  beforeEach(() => {
    field.setValue.mockClear()
    field.disabled = false
  })

  it('shows a described switch for every feature, off by default', () => {
    field.value = null
    render(<FeatureSwitches />)
    expect(screen.getAllByRole('switch')).toHaveLength(Object.keys(FEATURES).length)
    expect(wallet().checked).toBe(false)
    expect(screen.getByText(FEATURES.appleWallet.description)).toBeTruthy()
  })

  it('switches a feature on', () => {
    field.value = null
    render(<FeatureSwitches />)
    fireEvent.click(wallet())
    expect(field.setValue).toHaveBeenCalledWith(['appleWallet'])
  })

  it('switches a feature off and forgets retired ones', () => {
    field.value = ['retired', 'appleWallet']
    render(<FeatureSwitches />)
    expect(wallet().checked).toBe(true)
    fireEvent.click(wallet())
    expect(field.setValue).toHaveBeenCalledWith([])
  })
})
