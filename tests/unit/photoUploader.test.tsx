import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PhotoUploader } from '@/components/admin/PhotoUploader'

const galleries = [{ id: 5, title: 'Sawdust Session', name: 'Sawdust Session (Dec 20, 2026)', photoCount: 0 }]
const djs = [
  { id: 3, name: 'Ringmaster Rae', meta: '' },
  { id: 4, name: 'Big Top Collective', meta: '' },
]
const photo = (name: string, type = 'image/jpeg') => new File([name], name, { type, lastModified: 1 })

type Sent = { name: string; alt: string; djs: number[] }
let sent: Sent[]
let added: Array<{ gallery: number; photos: number[] }>
let mediaStatus: (name: string) => number
let galleryStatus: number

beforeEach(() => {
  sent = []
  added = []
  mediaStatus = () => 201
  galleryStatus = 200
  URL.createObjectURL = vi.fn((f: Blob) => `blob:${(f as File).name}`)
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (url === '/api/admin/gallery-photos') {
        added.push(JSON.parse(init.body as string))
        return Response.json(galleryStatus === 200 ? { ok: true } : { error: 'That gallery has been removed.' }, { status: galleryStatus })
      }
      const form = init.body as FormData
      const name = (form.get('file') as File).name
      const status = mediaStatus(name)
      if (status === 0) throw new TypeError('offline')
      if (status === 201) sent.push({ name, ...JSON.parse(form.get('_payload') as string) })
      return Response.json(status === 400 ? { errors: [{ message: 'Invalid file type' }] } : { doc: { id: 100 + sent.length } }, { status })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const pick = (...files: File[]) => fireEvent.change(screen.getByLabelText(/Choose photos|Add more photos/), { target: { files } })
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const cards = () => within(screen.getByRole('list', { name: 'Photos to add' })).getAllByRole('listitem')

describe('PhotoUploader', () => {
  it('uploads every photo, tagged and described, into the gallery in order', async () => {
    render(<PhotoUploader galleries={galleries} djs={djs} initialGalleryId={5} />)
    pick(photo('a.jpg'), photo('b.jpg'), photo('c.jpg'))
    fireEvent.change(screen.getByLabelText(/Tag a DJ/), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('What b.jpg shows'), { target: { value: 'Rae on the decks' } })
    click('Upload 3 photos')
    expect(await screen.findByText('3 photos added to Sawdust Session.')).toBeTruthy()
    expect(sent).toEqual([
      { name: 'a.jpg', alt: 'Sawdust Session', djs: [3] },
      { name: 'b.jpg', alt: 'Rae on the decks', djs: [3] },
      { name: 'c.jpg', alt: 'Sawdust Session', djs: [3] },
    ])
    expect(added).toEqual([{ gallery: 5, photos: [101, 102, 103] }])
    expect(screen.getByRole('link', { name: 'Open the gallery' }).getAttribute('href')).toBe('/admin/collections/galleries/5')
  })

  it('takes photos dropped onto it', () => {
    render(<PhotoUploader galleries={galleries} djs={djs} />)
    fireEvent.drop(screen.getByText('Choose photos').closest('label')!, { dataTransfer: { files: [photo('a.jpg'), photo('b.jpg')] } })
    expect(cards()).toHaveLength(2)
  })

  it('asks what the photos show when there is no gallery to name them after', async () => {
    render(<PhotoUploader galleries={galleries} djs={djs} />)
    pick(photo('a.jpg'))
    click('Upload 1 photo')
    expect(screen.getByRole('alert').textContent).toMatch(/Say what these photos show/)
    expect(sent).toEqual([])
    fireEvent.change(screen.getByLabelText(/What do they show/), { target: { value: 'Crowd' } })
    click('Upload 1 photo')
    expect(await screen.findByText('1 photo uploaded.')).toBeTruthy()
    expect(sent[0].alt).toBe('Crowd')
    expect(added).toEqual([])
  })

  it('leaves out files it can’t use and repeats, and says which', () => {
    render(<PhotoUploader galleries={galleries} djs={djs} />)
    pick(photo('a.jpg'), photo('a.jpg'), photo('list.pdf', 'application/pdf'))
    expect(cards()).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toMatch(/1 file was left out.*list\.pdf/)
    click('Remove a.jpg')
    expect(screen.queryByRole('list', { name: 'Photos to add' })).toBeNull()
  })

  it('keeps what worked and tries only the failed ones again', async () => {
    mediaStatus = (name) => (name === 'b.jpg' ? 0 : 201)
    render(<PhotoUploader galleries={galleries} djs={djs} initialGalleryId={5} />)
    pick(photo('a.jpg'), photo('b.jpg'), photo('c.jpg'))
    click('Upload 3 photos')
    await screen.findByText('2 uploaded, 1 didn’t make it.')
    expect(cards()[1].textContent).toContain('No connection.')
    expect(added).toEqual([{ gallery: 5, photos: [101, 102] }])
    mediaStatus = () => 201
    click('Try 1 photo again')
    expect(await screen.findByText('3 photos added to Sawdust Session.')).toBeTruthy()
    expect(sent.map((s) => s.name)).toEqual(['a.jpg', 'c.jpg', 'b.jpg'])
    expect(added.at(-1)).toEqual({ gallery: 5, photos: [101, 103, 102] })
  })

  it('says why a photo failed', async () => {
    const status: Record<string, number> = { 'a.jpg': 413, 'b.jpg': 500, 'c.jpg': 400 }
    mediaStatus = (name) => status[name]
    render(<PhotoUploader galleries={galleries} djs={djs} initialGalleryId={5} />)
    pick(photo('a.jpg'), photo('b.jpg'), photo('c.jpg'))
    click('Upload 3 photos')
    await screen.findByRole('button', { name: 'Try 3 photos again' })
    expect(cards()[0].textContent).toContain('too big')
    expect(cards()[1].textContent).toContain('The site had a problem')
    expect(cards()[2].textContent).toContain('Invalid file type')
  })

  it('stops when logged out instead of failing every photo in turn', async () => {
    mediaStatus = () => 403
    render(<PhotoUploader galleries={galleries} djs={djs} initialGalleryId={5} />)
    pick(...['a', 'b', 'c', 'd', 'e'].map((n) => photo(`${n}.jpg`)))
    click('Upload 5 photos')
    expect((await screen.findByRole('alert')).textContent).toMatch(/logged out/)
    await screen.findByRole('button', { name: 'Try 5 photos again' })
    expect(vi.mocked(fetch).mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('can add to the gallery again without uploading again', async () => {
    galleryStatus = 404
    render(<PhotoUploader galleries={galleries} djs={djs} initialGalleryId={5} />)
    pick(photo('a.jpg'))
    click('Upload 1 photo')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/not in the gallery yet. That gallery has been removed/))
    galleryStatus = 200
    click('Finish')
    expect(await screen.findByText('1 photo added to Sawdust Session.')).toBeTruthy()
    expect(sent).toHaveLength(1)
  })
})
