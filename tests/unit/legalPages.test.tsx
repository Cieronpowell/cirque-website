import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { LegalPage } from '@/components/LegalPage'
import { NewsletterForm } from '@/components/NewsletterForm'
import { LegalPages } from '@/globals/LegalPages'
import { GROUPS } from '@/lib/admin/groups'
import { formatDate } from '@/lib/format'
import { defaultLegalDate, defaultPrivacy, defaultTerms } from '@/lib/legal/defaults'
import { toRichText } from '@/lib/legal/richText'

vi.mock('@/lib/actions', () => ({ subscribeAction: vi.fn() }))

const details = { legalName: 'Big Top Events Ltd.', mailingAddress: 'PO Box 1, Whistler', privacyOfficer: 'Sam Lee', email: 'hi@example.com', updatedOn: defaultLegalDate }

describe('toRichText', () => {
  it('makes headings, paragraphs, lists and links', () => {
    const { children } = toRichText('## Hello\n\nSee [our site](https://example.com) now.\nSame paragraph.\n\n- One\n- Two').root as never as {
      children: Array<{ type: string; tag?: string; children: Array<{ type: string; text?: string; fields?: { url: string } }> }>
    }
    expect(children.map((c) => c.type)).toEqual(['heading', 'paragraph', 'list'])
    expect(children[0].tag).toBe('h2')
    expect(children[1].children.map((c) => c.type)).toEqual(['text', 'link', 'text'])
    expect(children[1].children[1].fields?.url).toBe('https://example.com')
    expect(children[1].children[2].text).toBe(' now. Same paragraph.')
    expect(children[2].children).toHaveLength(2)
  })
})

describe('formatDate', () => {
  it('gives the day in Whistler', () => {
    expect(formatDate('2026-12-23T12:00:00.000Z')).toBe('December 23, 2026')
    expect(formatDate('2026-12-24T05:00:00.000Z')).toBe('December 23, 2026')
  })
})

describe('LegalPage', () => {
  it('shows the starting privacy text, with every heading, list and link drawn', () => {
    const { container } = render(<LegalPage title="Privacy" details={details} content={defaultPrivacy()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeTruthy()
    for (const name of ['What we collect', 'Who sees it', 'Cookies', 'How long we keep it', 'Your choices']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    // Everyone who handles fans' details, and where to complain.
    for (const name of ['Square', 'Cloudflare', 'Resend', 'Information and Privacy Commissioner']) expect(container.textContent).toContain(name)
    // Matches how long backups are really kept.
    expect(container.textContent).toContain('stay in a backup for up to seven years')
    for (const a of screen.getAllByRole('link')) expect(a.getAttribute('href')).toMatch(/^(https:\/\/|mailto:)/)
    expect(container.textContent).not.toMatch(/##|\]\(/)
    expect(screen.getByText('Last updated December 23, 2026')).toBeTruthy()
    expect(screen.getByText('Sam Lee')).toBeTruthy()
  })

  it('adds the refund and returns policies to the terms', () => {
    render(<LegalPage title="Terms" details={details} content={defaultTerms()} extra={[{ heading: 'Ticket refunds', text: 'No refunds, sorry.' }]} />)
    const heading = screen.getByRole('heading', { level: 2, name: 'Ticket refunds' })
    expect(within(heading.parentElement!).getByText('No refunds, sorry.')).toBeTruthy()
  })

  it('leaves out details that are blank', () => {
    const { rerender } = render(<LegalPage title="Terms" details={{ ...details, legalName: ' ', mailingAddress: null, privacyOfficer: '' }} content={null} />)
    expect(screen.queryByText('Business name')).toBeNull()
    expect(screen.queryByText('Mailing address')).toBeNull()
    expect(screen.queryByText('Privacy officer')).toBeNull()
    expect(screen.getByRole('link', { name: 'hi@example.com' }).getAttribute('href')).toBe('mailto:hi@example.com')
    rerender(<LegalPage title="Terms" details={{}} content={null} />)
    expect(screen.queryByText('Contact us')).toBeNull()
    expect(screen.queryByText(/Last updated/)).toBeNull()
  })
})

describe('links to the pages', () => {
  it('shows by the mailing list form only when asked to', () => {
    const { rerender } = render(<NewsletterForm />)
    expect(screen.queryByRole('link')).toBeNull()
    rerender(<NewsletterForm privacyLink />)
    expect(screen.getByRole('link', { name: 'privacy page' }).getAttribute('href')).toBe('/privacy')
  })

  it('has its settings in the Website section of the admin', () => {
    expect(LegalPages.admin?.group).toBe(GROUPS.website)
  })
})
