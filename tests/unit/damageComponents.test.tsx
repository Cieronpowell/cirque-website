import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pieceShape } from '@/components/damage/build'
import { Bill } from '@/components/damage/Bill'
import { Damage } from '@/components/damage/Damage'
import { wrap } from '@/components/damage/textures'
import letters from '@/lib/damage/letters.json'
import type { Damage as Broken } from '@/lib/damage/bill'

const game = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('@/components/damage/stage', () => ({ DamageStage: { create: game.create, isTall: () => true } }))
vi.mock('@/components/damage/billImage', () => ({ billImage: async () => null }))
// The real one loads the game in the browser only; here it can load straight away.
vi.mock('next/dynamic', async () => {
  const { Game } = await import('@/components/damage/Game')
  return { default: () => Game }
})

const broken: Broken = { letters: ['C'], bulbs: 0, panes: 0, bricks: 0, swings: 1, hardest: 0, seconds: 500 }
const events = [{ title: 'Club Night', href: '/events/club', weekday: 'SAT', day: '17', month: 'JAN', place: 'The GLC', image: null }]

const lessMotion = (matches: boolean) =>
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }))

beforeEach(() => {
  lessMotion(false)
  for (const name of ['ResizeObserver', 'IntersectionObserver'])
    vi.stubGlobal(
      name,
      class {
        observe() {}
        disconnect() {}
      },
    )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  game.create.mockReset()
})

describe('Damage', () => {
  const page = (beat: number | null = null) => (
    <Damage events={events} beat={beat}>
      <p>The usual sign</p>
    </Damage>
  )
  const made = () => ({ play: vi.fn(), pause: vi.fn(), dispose: vi.fn(), resize: vi.fn(), swingAtNext: vi.fn(), onBall: () => false, tall: true, calm: false })

  it('shows the usual homepage to anyone who asks for less motion', () => {
    lessMotion(true)
    render(page())
    expect(screen.getByText('The usual sign')).toBeDefined()
    expect(game.create).not.toHaveBeenCalled()
  })

  it('shows the usual homepage when the device can’t draw it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    game.create.mockRejectedValue(new Error('No WebGL'))
    render(page())
    expect(await screen.findByText('The usual sign')).toBeDefined()
  })

  it('goes back to the usual homepage when the device is far too slow', async () => {
    const stage = made()
    let tooSlow = () => {}
    game.create.mockImplementation(async (_c, _e, _s, _change, slow) => {
      tooSlow = slow
      return stage
    })
    render(page())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Swing' })).toHaveProperty('disabled', false))
    act(() => tooSlow())
    expect(screen.getByText('The usual sign')).toBeDefined()
    expect(stage.dispose).toHaveBeenCalledOnce()
  })

  it('can be played with a button, links each opened poster and ends with the bill', async () => {
    const stage = made()
    let change: (s: object) => void = () => {}
    game.create.mockImplementation(async (_c, _e, _s, onChange) => {
      change = onChange
      return stage
    })
    render(page(18000))
    expect(screen.getByRole('heading', { level: 1, name: 'The Cirque' })).toBeDefined()
    expect(screen.getByText('Your friend did $18,000 of damage. Beat it.')).toBeDefined()
    const swing = screen.getByRole('button', { name: 'Swing' })
    await waitFor(() => expect(swing).toHaveProperty('disabled', false))
    fireEvent.click(swing)
    expect(stage.swingAtNext).toHaveBeenCalledOnce()

    const damage = { ...broken, panes: 1 }
    act(() => change({ stage: 'cases', damage, posters: [{ index: 0, left: 1, top: 2, width: 3, height: 4 }], aiming: false }))
    expect(screen.getByRole('link', { name: /Club Night/ }).getAttribute('href')).toBe('/events/club')
    expect(screen.getByTestId('damage-total').textContent).toBe('$2,130')

    vi.useFakeTimers()
    act(() => change({ stage: 'inside', damage, posters: [], aiming: false }))
    act(() => void vi.advanceTimersByTime(4000))
    vi.useRealTimers()
    expect(screen.getByRole('region', { name: 'Your bill' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Go again' }))
    expect(stage.dispose).toHaveBeenCalledOnce()
    expect(game.create).toHaveBeenCalledTimes(2)
  })
})

describe('Bill', () => {
  it('says who won against a friend', () => {
    render(<Bill damage={broken} beat={1000} onAgain={() => {}} />)
    expect(screen.getByTestId('bill-total').textContent).toBe('$1,450')
    expect(screen.getByText(/You win/)).toBeDefined()
    cleanup()
    render(<Bill damage={broken} beat={9000} onAgain={() => {}} />)
    expect(screen.getByText(/Hit it harder/)).toBeDefined()
  })

  it('copies a challenge link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<Bill damage={broken} beat={null} onAgain={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send the bill' }))
    expect(await screen.findByText(/Link copied/)).toBeDefined()
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\$1,450 .*\/\?beat=1450$/))
  })

  it('says nothing when the share sheet is closed without sending', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('', 'AbortError'))
    vi.stubGlobal('navigator', { share })
    render(<Bill damage={broken} beat={null} onAgain={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send the bill' }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(screen.getByRole('status').textContent).toBe('')
  })
})

describe('building the sign', () => {
  it('turns every broken piece into a closed solid that faces outwards', () => {
    for (const [char, { pieces }] of Object.entries(letters)) {
      for (const rings of pieces) {
        const { geometry } = pieceShape(rings, { char: char as keyof typeof letters, x: 0, y: 0, scaleX: 2, scaleY: 3 })
        const p = geometry.attributes.position.array
        // Positive volume means the sides, front and back all face out.
        let volume = 0
        for (let i = 0; i < p.length; i += 9) {
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(i, i + 9)
          volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
        }
        expect(volume).toBeGreaterThan(0)
      }
    }
  })

  it('wraps poster titles without losing words', () => {
    const c = { measureText: (t: string) => ({ width: t.length }) as TextMetrics }
    expect(wrap(c, 'New Year’s Eve at the GLC', 10, 3)).toEqual(['New Year’s', 'Eve at the', 'GLC'])
    expect(wrap(c, 'one two three four', 4, 2).join(' ')).toBe('one two three four')
  })
})
