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

## Adding many at once

While **Upload lots of photos at once** (`bulkPhotoUpload`) is on, `/admin/upload-photos` takes a whole
night of photos. It is linked from Home, Photos & files, each gallery and each event's Overview.

- The browser sends photos to `/api/media` two at a time, because a Worker has 128 MB of memory. Each
  photo is its own request, so one failure doesn't lose the rest, and only failed ones are retried.
- `POST /api/admin/gallery-photos` then adds them to the gallery in order. Photos already in it are
  skipped, so it is safe to send again. Two people adding to the same gallery in the same instant could
  still lose one set from the gallery (the photos stay in Photos & files); upload to one gallery at a time.
- HEIC files are refused, because only Safari can show them. An iPhone converts them to JPEG by itself.

## Cost

Cloudflare allows 5,000 transformations a month free. A photo uses up to four, once, when it is
uploaded; people looking at it use none. That is about 1,250 new photos a month. Past that, on the
free Images plan, photos are stored as uploaded until the next month and nothing is charged.

## Tests

Locally and in CI the binding runs on your machine (Wrangler's offline version), so tests never call
Cloudflare. Payload logs a warning that `sharp` isn't installed; that is expected, because `sharp`
can't run on Workers. It is only a dev dependency, for making test photos.
