# Photos

Photos are shrunk as they are uploaded, by **Cloudflare Images** (the `IMAGES` binding in
`wrangler.jsonc`). The code is in `src/lib/images`.
It is behind the **Smaller, faster photos** switch (`shrinkPhotos`, see [feature-flags.md](feature-flags.md)).
While that is off, new photos are stored as uploaded; ones already shrunk stay shrunk.

- The stored file becomes a WebP of at most 2560 pixels on its longest side. **The original is not
  kept**, so keep your own copy of anything you might print.
- Smaller copies 480, 960 and 1600 pixels wide are stored next to it. `src/components/Photo.tsx`
  offers them to the browser, which downloads the one that fits its screen.
- File names get a few random characters on the end, so a replaced photo shows up right away.
- Camera details, including where the photo was taken, are removed.
- Browsers keep a photo for a day, so moving between pages doesn't download it again.
- GIFs, animated WebPs, SVGs, PDFs and videos are stored exactly as uploaded. So is any photo over
  20 MB, or one that can't be read: an upload never fails because of this.
- Photos uploaded before this existed still work. Like photos uploaded while the switch is
  off, they have no smaller copies, so visitors download them full size. Upload them again to shrink them.

## Cost

Cloudflare allows 5,000 transformations a month free. A photo uses up to four, once, when it is
uploaded; people looking at it use none. That is about 1,250 new photos a month. Past that, on the
free Images plan, photos are stored as uploaded until the next month and nothing is charged.

## Tests

Locally and in CI the binding runs on your machine (Wrangler's offline version), so tests never call
Cloudflare. Payload logs a warning that `sharp` isn't installed; that is expected, because `sharp`
can't run on Workers. It is only a dev dependency, for making test photos.
