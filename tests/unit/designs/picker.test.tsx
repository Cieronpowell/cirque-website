import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DesignPicker } from '@/components/admin/DesignPicker'
import { DESIGNS } from '@/designs/list'
import { HomepageDesign } from '@/globals/HomepageDesign'
import { GROUPS } from '@/lib/admin/groups'

const field = vi.hoisted(() => ({ value: null as string | null, initialValue: null as string | null, setValue: vi.fn(), disabled: false }))
vi.mock('@payloadcms/ui', () => ({ useField: () => field }))

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement

describe('DesignPicker', () => {
  beforeEach(() => {
    field.setValue.mockClear()
    Object.assign(field, { value: null, initialValue: null, disabled: false })
  })

  it('offers every design, with the basic site picked to start', () => {
    render(<DesignPicker />)
    expect(screen.getAllByRole('radio')).toHaveLength(Object.keys(DESIGNS).length)
    expect(radio('Basic site').checked).toBe(true)
    expect(screen.getByText(DESIGNS['last-light'].description)).toBeTruthy()
  })

  it('picks a design', () => {
    render(<DesignPicker />)
    fireEvent.click(radio('House Lights'))
    expect(field.setValue).toHaveBeenCalledWith('house-lights')
  })

  it('says which one is live until the new pick is saved', () => {
    Object.assign(field, { value: 'house-lights', initialValue: 'last-light' })
    render(<DesignPicker />)
    expect(radio('House Lights').checked).toBe(true)
    expect(screen.getByText('Live now').closest('label')).toBe(radio('Last Light to First Chair').closest('label'))
  })

  it('shows the basic site when the saved design is gone from the code', () => {
    Object.assign(field, { value: 'retired', initialValue: 'retired' })
    render(<DesignPicker />)
    expect(radio('Basic site').checked).toBe(true)
  })

  it("can't be changed while the page is locked", () => {
    field.disabled = true
    render(<DesignPicker />)
    expect(radio('House Lights').disabled).toBe(true)
  })
})

describe('the Homepage design page', () => {
  it('is in the Website section, for super admins only', () => {
    expect(HomepageDesign.admin?.group).toBe(GROUPS.website)
    const hidden = HomepageDesign.admin?.hidden as (args: { user: unknown }) => boolean
    expect(hidden({ user: { role: 'superadmin' } })).toBe(false)
    expect(hidden({ user: { role: 'admin' } })).toBe(true)
    expect(hidden({ user: null })).toBe(true)
  })
})
