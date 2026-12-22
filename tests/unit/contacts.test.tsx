import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ContactActions } from '@/components/admin/ContactActions'
import { EmailCell, PhoneCell } from '@/components/admin/ContactCells'
import { ContactKinds } from '@/components/admin/ContactKinds'
import { ContactsCard } from '@/components/admin/ContactsCard'
import { RelatedPages } from '@/components/admin/RelatedPages'
import { kindFromLinks, linkFromQuery, linkedIds, newContactHref, telHref } from '@/lib/admin/contactDetails'
import type { Contact } from '@/payload-types'

let search = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }))

const contact = (over: Partial<Contact> = {}): Contact => ({ id: 1, name: 'Sam', updatedAt: '', createdAt: '', ...over })

describe('telHref', () => {
  it.each([
    ['604-555-0100', 'tel:6045550100'],
    ['+1 (604) 555 0100', 'tel:+16045550100'],
    ['604 555 0100 ext. 12', 'tel:6045550100;ext=12'],
    ['604-555-0100x7', 'tel:6045550100;ext=7'],
  ])('dials %s', (phone, href) => expect(telHref(phone)).toBe(href))

  it.each(['', null, undefined, 'ask Sam', '12'])('has no link for %s', (phone) => expect(telHref(phone)).toBeNull())
})

describe('contact links', () => {
  it('works out the type from what a contact is linked to', () => {
    expect(kindFromLinks({ venues: [3] })).toBe('venue')
    expect(kindFromLinks({ djs: [3] })).toBe('dj')
    expect(kindFromLinks({ venues: [], teamMembers: [{ id: 1 }] })).toBe('team')
    expect(kindFromLinks({})).toBe('other')
  })

  it('reads ids whether or not the records were loaded', () => {
    expect(linkedIds([1, { id: 2 }, '3', null, 'x'])).toEqual([1, 2, 3])
    expect(linkedIds(undefined)).toEqual([])
  })

  it('opens a new contact already linked, and only takes a real id from the address bar', () => {
    expect(newContactHref('venues', 4)).toBe('/admin/collections/contacts/create?venue=4')
    expect(newContactHref('team-members', 4)).toBe('/admin/collections/contacts/create?team=4')
    expect(linkFromQuery({ venue: '4' }, 'venue')).toEqual([4])
    expect(linkFromQuery({ venue: '4' }, 'dj')).toEqual([])
    for (const venue of ['abc', '-1', '1.5', '', ['4', '5'], undefined]) expect(linkFromQuery({ venue }, 'venue')).toEqual([])
    expect(linkFromQuery(undefined, 'venue')).toEqual([])
  })
})

describe('contacts table', () => {
  it('makes phone numbers and emails tappable', () => {
    render(
      <>
        <PhoneCell cellData="604-555-0100" />
        <EmailCell cellData="sam@example.com" />
      </>,
    )
    expect(screen.getByRole('link', { name: '604-555-0100' }).getAttribute('href')).toBe('tel:6045550100')
    expect(screen.getByRole('link', { name: 'sam@example.com' }).getAttribute('href')).toBe('mailto:sam@example.com')
  })

  it('shows a dash for missing details, and plain text for a phone that is not a number', () => {
    render(
      <>
        <PhoneCell cellData={null} />
        <EmailCell cellData={undefined} />
        <PhoneCell cellData="ask at the bar" />
      </>,
    )
    expect(screen.getAllByText('–')).toHaveLength(2)
    expect(screen.getByText('ask at the bar')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('links to each related page', () => {
    render(<RelatedPages pages={[{ key: 'venues-4', name: 'The GLC', kind: 'Venue', href: '/admin/collections/venues/4/overview' }]} />)
    expect(screen.getByRole('link', { name: 'The GLC' }).getAttribute('href')).toBe('/admin/collections/venues/4/overview')
    expect(screen.getByText('Venue')).toBeTruthy()
  })
})

describe('ContactKinds', () => {
  beforeEach(() => {
    search = ''
  })

  it('filters by type, including people who have no page of their own', () => {
    render(<ContactKinds />)
    const nav = screen.getByRole('navigation', { name: 'Contact types' })
    expect(within(nav).getByRole('link', { name: 'All' }).getAttribute('aria-current')).toBe('true')
    const suppliers = within(nav).getByRole('link', { name: 'Suppliers' })
    expect(decodeURIComponent(suppliers.getAttribute('href')!)).toBe(
      '/admin/collections/contacts?where[or][0][and][0][kind][equals]=supplier',
    )
    expect(within(nav).getByRole('link', { name: 'Production' })).toBeTruthy()
  })

  it('marks the type being shown', () => {
    search = 'where[or][0][and][0][kind][equals]=supplier'
    render(<ContactKinds />)
    expect(screen.getByRole('link', { name: 'Suppliers' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('link', { name: 'All' }).getAttribute('aria-current')).toBeNull()
  })
})

describe('ContactActions', () => {
  it('offers only what the contact has, and never an unsafe link', () => {
    const { rerender, container } = render(<ContactActions contact={{ phone: '604-555-0100', email: 'sam@example.com', website: 'https://example.com' }} />)
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['tel:6045550100', 'mailto:sam@example.com', 'https://example.com'])
    rerender(<ContactActions contact={{ website: 'javascript:alert(1)' }} />)
    expect(container.textContent).toBe('')
  })
})

describe('ContactsCard', () => {
  it('lists who to call and links to each contact', () => {
    render(<ContactsCard collection="venues" id={4} contacts={[contact({ role: 'Bar manager', company: 'GLC', phone: '604-555-0100', email: 'sam@example.com' })]} />)
    expect(screen.getByRole('link', { name: 'Sam' }).getAttribute('href')).toBe('/admin/collections/contacts/1')
    expect(screen.getByText('Bar manager, GLC')).toBeTruthy()
    expect(screen.getByRole('link', { name: '604-555-0100' }).getAttribute('href')).toBe('tel:6045550100')
    expect(screen.getByRole('link', { name: '+ Add a contact' }).getAttribute('href')).toBe('/admin/collections/contacts/create?venue=4')
  })

  it('says so when there is nobody yet', () => {
    render(<ContactsCard collection="djs" id={2} contacts={[]} />)
    expect(screen.getByText('Nobody yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: '+ Add a contact' }).getAttribute('href')).toBe('/admin/collections/contacts/create?dj=2')
  })
})
