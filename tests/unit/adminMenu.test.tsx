import { render, screen } from '@testing-library/react'
import type { Payload } from 'payload'
import { describe, expect, it } from 'vitest'

import { collections } from '@/collections'
import { AdminIcon, AdminLogo } from '@/components/admin/Brand'
import { hasNoThemeChoice } from '@/lib/admin/theme'
import { QUICK_NAV, QuickNav } from '@/components/admin/QuickNav'
import { FeatureFlags } from '@/globals/FeatureFlags'
import { GettingHome } from '@/globals/GettingHome'
import { HomepageDesign } from '@/globals/HomepageDesign'
import { LegalPages } from '@/globals/LegalPages'
import { SiteSettings } from '@/globals/SiteSettings'
import { TicketingSettings } from '@/globals/TicketingSettings'
import { GROUPS } from '@/lib/admin/groups'

// Managed from the record they belong to, so they have no menu entry of their own.
const OFF_MENU = ['ticket-tiers', 'run-sheets', 'money-plans']
const inMenu = collections.filter((c) => !OFF_MENU.includes(c.slug))

const groupOf = (c: { admin?: { group?: unknown } }) => c.admin?.group

describe('admin menu', () => {
  it('puts every other collection and setting in a named section', () => {
    const known = Object.values(GROUPS) as unknown[]
    for (const c of [...inMenu, SiteSettings, HomepageDesign, TicketingSettings, FeatureFlags, LegalPages, GettingHome]) {
      expect(known, `${c.slug} has no menu section`).toContain(groupOf(c))
    }
  })

  it('shows the sections in job order, with Events & DJs first', () => {
    const order = [...new Set(inMenu.map(groupOf))]
    expect(order).toEqual([GROUPS.events, GROUPS.tickets, GROUPS.money, GROUPS.website, GROUPS.people])
  })

  it('leaves ticket tiers out of the menu but keeps their pages, which the event Tickets tab opens', () => {
    const tiers = collections.find((c) => c.slug === 'ticket-tiers')
    expect(tiers?.admin?.group).toBe(false)
    expect(tiers?.admin?.hidden).toBeFalsy()
  })

  it('keeps related things together', () => {
    const slugsIn = (g: string) => collections.filter((c) => groupOf(c) === g).map((c) => c.slug)
    expect(slugsIn(GROUPS.events)).toEqual(['events', 'djs', 'venues', 'galleries', 'shots'])
    expect(slugsIn(GROUPS.tickets)).toEqual(['promo-codes', 'orders', 'tickets', 'merch-orders', 'guests', 'waitlist', 'ticket-offers', 'crews'])
    expect(slugsIn(GROUPS.money)).toEqual(['ledger-entries'])
  })

  it('shows Features to super admins only', () => {
    const hidden = FeatureFlags.admin?.hidden as (args: { user: unknown }) => boolean
    expect(hidden({ user: { role: 'superadmin' } })).toBe(false)
    expect(hidden({ user: { role: 'admin' } })).toBe(true)
    expect(hidden({ user: null })).toBe(true)
  })

  it('uses plain names for photos and logins', () => {
    const label = (slug: string) => collections.find((c) => c.slug === slug)?.labels?.plural
    expect(label('media')).toBe('Photos & files')
    expect(label('users')).toBe('Team logins')
  })
})

describe('QuickNav', () => {
  const site = (enabled: string[]) => ({ findGlobal: async () => ({ enabled }) }) as unknown as Payload
  const show = async (role: string, enabled: string[] = []) => render(await QuickNav({ payload: site(enabled), user: { role } }))

  it('leads with Add an event and links the door scanner, accounts and website', async () => {
    await show('admin')
    const links = screen.getAllByRole('link')
    expect(links[0].textContent).toBe('+ Add an event')
    expect(links[0].getAttribute('href')).toBe('/admin/new-event')
    for (const { href, label } of QUICK_NAV) {
      expect(screen.getByRole('link', { name: label }).getAttribute('href')).toBe(href)
    }
    expect(QUICK_NAV.map((i) => i.href)).toEqual(expect.arrayContaining(['/door', '/admin/accounting', '/']))
  })

  it.each([
    ['superadmin', ['backups'], 1],
    ['superadmin', [], 0],
    ['admin', ['backups'], 0],
  ])('links Backups for super admins only, while it is on (%s, %j)', async (role, enabled, count) => {
    await show(role, enabled)
    expect(screen.queryAllByRole('link', { name: 'Backups' })).toHaveLength(count)
  })
})

describe('Brand', () => {
  it('shows the Cirque name on the login screen and menu', () => {
    render(
      <>
        <AdminLogo />
        <AdminIcon />
      </>,
    )
    expect(screen.getByRole('img', { name: 'The Cirque Whistler' }).textContent).toContain('The Cirque')
    expect(screen.getByRole('img', { name: 'The Cirque' }).textContent).toBe('C')
  })
})

describe('default dark theme', () => {
  it('goes dark only when the person has not picked Light or Dark', () => {
    expect(hasNoThemeChoice('')).toBe(true)
    expect(hasNoThemeChoice('payload-token=abc; other=1')).toBe(true)
    expect(hasNoThemeChoice('payload-theme=light')).toBe(false)
    expect(hasNoThemeChoice('a=1; payload-theme=dark')).toBe(false)
  })
})
