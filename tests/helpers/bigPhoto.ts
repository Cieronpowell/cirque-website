import sharp from 'sharp'

/** A photo like one straight off a phone: 12 megapixels, on its side, with where it was taken in the file. */
export function bigPhoto() {
  return sharp({ create: { width: 4032, height: 3024, channels: 3, background: '#833', noise: { type: 'gaussian', mean: 120, sigma: 12 } } })
    .jpeg({ quality: 92 })
    .withExif({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitude: '50/1 6/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .toBuffer()
}
