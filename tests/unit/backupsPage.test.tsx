import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BackupsBody } from '@/components/admin/BackupsBody'
import type { BackupsOverview, DatabaseCopy } from '@/lib/backups/overview'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const copy = (n: number): DatabaseCopy => {
  const made = new Date(Date.UTC(2027, 5, 30 - n, 12, 5))
  return { name: made.toISOString().slice(0, 10), made: made.toISOString(), bytes: 3_200_000, keptUntil: '2027-09-28T12:05:00Z', asked: false }
}
const overview: BackupsOverview = {
  problem: null,
  daily: [{ ...copy(0), name: '2027-06-30-1645', asked: true }, ...Array.from({ length: 16 }, (_, i) => copy(i))],
  monthly: [{ ...copy(29), name: '2027-06' }],
  photos: { files: 1234, bytes: 1_400_000_000, checked: '2027-06-30T18:00:00Z' },
}

describe('Backups page', () => {
  it('says all is well, and lists the copies newest first with the older ones tucked away', () => {
    render(<BackupsBody overview={overview} />)
    expect(screen.getByText('All backed up')).toBeTruthy()
    expect(screen.getByText('1,234')).toBeTruthy()
    const rows = within(screen.getByRole('table', { name: 'Nightly copies' })).getAllByRole('row')
    expect(rows).toHaveLength(15)
    expect(rows[1].textContent).toMatch(/2027-06-30-1645Made with Back up now/)
    expect(rows[2].textContent).toMatch(/3\.2 MB.*Sep.* 28, 2027/)
    expect(screen.getByText('Show 3 older')).toBeTruthy()
    expect(within(screen.getByRole('table', { name: 'Monthly copies' })).getAllByRole('row')).toHaveLength(2)
  })

  it('shows what is wrong, and copes with nothing saved yet', () => {
    render(
      <BackupsBody
        overview={{ problem: 'No backup has been made yet.', daily: [], monthly: [], photos: { files: 0, bytes: 0, checked: null } }}
      />,
    )
    expect(screen.getByRole('region', { name: 'Needs a look' }).textContent).toContain('No backup has been made yet.')
    expect(screen.queryByText('All backed up')).toBeNull()
    expect(screen.getAllByText('None yet.')).toHaveLength(2)
  })

  it('says so when the backups cannot be read', () => {
    render(<BackupsBody overview={null} />)
    expect(screen.getByText(/couldn't be checked/)).toBeTruthy()
  })
})

describe('Back up now', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    refresh.mockClear()
  })
  const press = () => fireEvent.click(screen.getByRole('button'))

  it('asks once however often it is pressed, then shows the new copy', async () => {
    let finish = (_: Response) => {}
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)))
    vi.stubGlobal('fetch', fetch)
    render(<BackupsBody overview={overview} />)
    press()
    press()
    expect(screen.getByRole('button', { name: 'Backing up…' })).toBeTruthy()
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/backups/now', { method: 'POST' })
    finish(new Response('{}'))
    expect(await screen.findByText(/^Done/)).toBeTruthy()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    ['the server says no', () => Promise.resolve(new Response('{}', { status: 500 }))],
    ['the connection drops', () => Promise.reject(new Error('offline'))],
  ])('says it did not work when %s', async (_, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    render(<BackupsBody overview={overview} />)
    press()
    expect(await screen.findByText(/didn't work/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeTruthy()
  })
})
