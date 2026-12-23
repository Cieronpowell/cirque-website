# Shared links and search engines

## Posters on shared links

While **Posters on shared links** (`linkPreviews`, see [feature-flags.md](feature-flags.md)) is on, a link
shared on WhatsApp, Instagram, Messages, Facebook and so on shows a picture. The code is in
`src/lib/linkPreview.ts`.

| Page | Picture | Text |
| --- | --- | --- |
| Event | Its poster | Date, venue and summary |
| DJ | Their photo | Short bio |
| Venue | Its photo | "Events by the Cirque at …" |
| Anything else, or no photo added | The Cirque sign, `public/link-preview.jpg` | The page's own |

- **Turn on Smaller, faster photos first.** WhatsApp ignores pictures over 600 KB. Shrunk photos have a
  960-pixel copy, which is normally well under that; a poster uploaded while it was off is sent full size.
- The apps crop tall posters to fit, so keep the name of the night near the middle.
- The apps remember a link's preview, sometimes for days. After changing a poster, Facebook's
  [Sharing Debugger](https://developers.facebook.com/tools/debug/) fetches a page again.
- Previews can't be tried on the dev site: the apps can't get past its Cloudflare login. Tests read the
  page as WhatsApp would.
- `node scripts/linkPreview.mjs` redraws the sign.

## Page list for Google

While **Page list for Google** (`sitemap`) is on, `/sitemap.xml` lists the main pages and every published
event, DJ and venue, and `/robots.txt` points to it. Drafts are never in it, and the
privacy and terms pages only while they are switched on. Add new public pages to `PAGES`
in `src/app/sitemap.ts`.

Once the live site is public, add `https://cirquewhis.com/sitemap.xml` in
[Google Search Console](https://search.google.com/search-console) so Google reads it straight away.
