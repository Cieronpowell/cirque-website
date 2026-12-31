import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CrewPanel, RewardLine } from '@/components/crews/CrewPanel'
import { Pyramid } from '@/components/crews/Pyramid'

const action = vi.hoisted(() => vi.fn())
const story = vi.hoisted(() => vi.fn())
vi.mock('@/lib/crews/actions', () => ({ crewAction: action }))
vi.mock('@/components/crews/storyPicture', () => ({ storyPicture: story }))

const props: ComponentProps<typeof CrewPanel> = {
  token: 'T',
  tickets: 2,
  crew: null,
  buyerFirstName: 'Maya',
  event: { title: 'CAMUKG', when: 'MON 18 JAN', where: 'Après Après' },
  reward: { size: 6, text: 'a free ticket' },
}
const crew = { name: 'Chalet 14', link: 'https://cirque.test/crew/ABC', startedIt: true, heads: ['Maya', null, 'Jo'] }

beforeEach(() => {
  action.mockReset().mockResolvedValue({})
  story.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:picture')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.unstubAllGlobals())

const setNavigator = (over: object) => vi.stubGlobal('navigator', Object.assign(Object.create(navigator), over))

describe('starting or joining', () => {
  it('starts a crew with a suggested name, which can be emptied to stay anonymous', async () => {
    render(<CrewPanel {...props} />)
    expect(screen.getByTestId('pyramid').dataset.count).toBe('2')
    expect(screen.getByText(/Get to 6/)).toBeTruthy()
    const mine = screen.getByLabelText(/should call you/) as HTMLInputElement
    expect(mine.value).toBe('Maya')
    fireEvent.change(mine, { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Crew name'), { target: { value: 'Chalet 14' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Your crew' }))
    await waitFor(() => expect(action).toHaveBeenCalled())
    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ token: 'T', how: 'start', name: 'Chalet 14', memberName: '' })
  })

  it('joins with a pasted link, and says why it could not', async () => {
    action.mockResolvedValue({ error: "That crew link doesn't work." })
    render(<CrewPanel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Got a crew link already?' }))
    fireEvent.change(screen.getByLabelText('Crew link'), { target: { value: 'nope' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Your crew' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe("That crew link doesn't work."))
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({ how: 'join', link: 'nope' })
    expect((screen.getByLabelText('Crew link') as HTMLInputElement).value).toBe('nope')
  })
})

describe('sharing', () => {
  it('opens the share sheet, and stays quiet if they close it', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }))
    const writeText = vi.fn()
    setNavigator({ share, clipboard: { writeText } })
    render(<CrewPanel {...props} crew={crew} />)
    expect(screen.getByText('3 in: Maya, Jo and 1 more')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send the crew link' }))
    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: crew.link })))
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('copies the link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator({ share: undefined, clipboard: { writeText } })
    render(<CrewPanel {...props} crew={crew} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send the crew link' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Link copied.'))
    expect(writeText).toHaveBeenCalledWith(crew.link)
  })

  it('makes a picture, then shares it with the link copied for the sticker', async () => {
    const file = new File(['x'], 'our-crew.png', { type: 'image/png' })
    story.mockResolvedValue(file)
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigator({ share, canShare: () => true, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    render(<CrewPanel {...props} crew={crew} />)
    fireEvent.click(screen.getByRole('button', { name: 'Make a story picture' }))
    const link = await screen.findByRole('link', { name: 'Share or save the picture' })
    expect(link.getAttribute('download')).toBe('our-crew.png')
    fireEvent.click(link)
    await waitFor(() => expect(share).toHaveBeenCalledWith({ files: [file] }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/link is copied/))
  })
})

describe('the reward', () => {
  const text = (ui: React.ReactElement) => render(ui).container.textContent
  const reward = { size: 6, text: 'a free ticket' }
  it('counts down, then says who claims it', () => {
    expect(text(<RewardLine reward={reward} count={4} />)).toBe('2 more and your crew gets a free ticket.')
    expect(text(<RewardLine reward={reward} count={6} startedIt />)).toContain('Show this page at the door')
    expect(text(<RewardLine reward={reward} count={7} startedIt={false} />)).toContain('Whoever started the crew')
    expect(text(<RewardLine reward={null} count={7} />)).toBe('')
  })
})

it('describes the pyramid in words', () => {
  render(<Pyramid count={1} />)
  expect(screen.getByRole('img', { name: 'A human pyramid of 1 person' })).toBeTruthy()
})
