import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TeamSection } from '@/components/TeamSection'
import { initials } from '@/lib/team'
import type { TeamMember } from '@/payload-types'


const member = (over: Partial<TeamMember>): TeamMember => ({ id: 1, name: 'Ada Trapeze', updatedAt: '', createdAt: '', ...over })

describe('initials', () => {
  it.each([
    ['Ada Trapeze', 'AT'],
    ['Sam de la Cruz', 'SC'],
    ['  bo  ', 'B'],
    ['Élodie', 'É'],
    ['', ''],
  ])('%j -> %j', (name, expected) => expect(initials(name)).toBe(expected))
})

describe('TeamSection', () => {
  it('shows people in the order given, with role, bio and Instagram', () => {
    render(
      <TeamSection
        members={[
          member({ id: 2, name: 'Bo Juggler' }),
          member({ role: 'Founder', bio: 'Started it all.', instagram: 'https://www.instagram.com/ada/' }),
        ]}
      />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'The team' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Bo Juggler', 'Ada Trapeze'])
    const ada = within(screen.getAllByRole('listitem')[1])
    expect(ada.getByText('Founder')).toBeTruthy()
    expect(ada.getByText('Started it all.')).toBeTruthy()
    const link = ada.getByRole('link', { name: 'Ada Trapeze on Instagram' })
    expect(link.getAttribute('href')).toBe('https://www.instagram.com/ada/')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('uses the photo, with the name as fallback alt text, or initials without one', () => {
    render(
      <TeamSection
        members={[
          member({ photo: { id: 1, alt: '', url: '/ada.jpg', updatedAt: '', createdAt: '' } }),
          member({ id: 2, name: 'Bo Juggler' }),
        ]}
      />,
    )
    expect(screen.getByAltText('Ada Trapeze').getAttribute('src')).toBe('/ada.jpg')
    expect(screen.getByText('BJ')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('renders nothing when nobody has been added', () => {
    const { container } = render(<TeamSection members={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
