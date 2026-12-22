import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { Socials } from '@/components/Socials'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img src={props.src as string} alt={props.alt as string} />,
}))

describe('Socials', () => {
  it('renders only the networks that have links', () => {
    render(<Socials links={{ instagram: 'https://instagram.com/x', spotify: '' }} />)
    expect(screen.getByLabelText('The Cirque on Instagram')).toBeTruthy()
    expect(screen.queryByLabelText('The Cirque on Spotify')).toBeNull()
  })
  it('renders nothing when no links are set', () => {
    const { container } = render(<Socials links={{}} />)
    expect(container.innerHTML).toBe('')
  })
})
