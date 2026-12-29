# Homepage designs

A super admin picks the homepage under **Website → Homepage design**. The change is live on the next
page load, with no deploy. The dev site and the live site each keep their own pick. The basic site is
the default, so this page is the on/off switch for a design: it needs no feature flag of its own.

**Less motion always means the basic site.** Anyone whose device asks for reduced motion gets it,
whichever design is live. `src/designs/lessMotion.ts` does this for every design, so a design needs
no reduced motion version. Their very first visit starts loading the design,
then reloads once into the basic site. It still has to stop when someone presses "Pause motion"
(`<html data-motion="paused">`).

## Where things go

| Place | What |
| --- | --- |
| `src/designs/list.ts` | The list the picker reads: a name and description for each design |
| `src/designs/index.ts` | Works out which design a visitor sees, and loads only that one |
| `src/designs/types.ts` | The parts of the site a design can replace |
| `src/designs/<key>/` | Everything one design is made of: page, styles, 3D, scripts and a short `README.md` |
| `public/designs/<key>/` | Its picture for the picker (`preview.jpg`, 800 × 500) and any other files it loads |
| `tests/unit/designs/<key>.test.ts(x)` or a `<key>/` folder of them, `tests/e2e/designs/<key>.e2e.spec.ts` | Its tests |

To keep it tidy, `tests/unit/designs/structure.test.ts` checks that:

- every folder is on the list, and everything on the list has a folder, a picture, notes and tests
- nothing outside a design's folder imports from inside it
- designs don't import from each other, except from `basic`, which any of them may reuse

Shared parts of the site (`src/components`, `src/lib`) can be used by any design. If two designs need
the same new thing, put it there.

## Adding a design

1. Make `src/designs/<key>/index.tsx`, with a default export:

   ```tsx
   import type { Design } from '../types'
   import { MyHome } from './MyHome'

   export default { Home: MyHome } satisfies Design
   ```

   `Home` is a server component with no props. It reads what it needs from `@/lib/data`, so events,
   photos and text stay the same in every design. The rest is
   optional: `Backdrop` sits behind every page, `Deck` comes after the footer, and `EventHero` replaces
   the top of an event's page (`onSale` says whether that page sells tickets).
2. Keep its code out of everyone else's download. A server component can't split off the browser code
   it uses, so wrap the design's main browser component with `next/dynamic` in a small `'use client'`
   file, as `last-light/stage.tsx` does, and import the stylesheet from inside that component. Load 3D
   libraries with `import()` after the page shows. Without WebGL the page must still work as plain
   text and links.
3. Start every selector with a class or attribute only that design uses, so nothing leaks into the
   rest of the site. No music or sound.
4. Add it to `DESIGNS` in `list.ts` and to `LOAD` in `index.ts`, then run `pnpm generate:types`. No
   migration is needed.
5. Add `preview.jpg`, a `README.md` and the tests. In browser tests use `pickDesign` and `pauseMotion`
   from `tests/helpers/designs.ts`, and put `basic` back afterwards. Add a piece of text from its
   browser code to `MARKS` in `tests/e2e/designs/picker.e2e.spec.ts`, which checks step 2.

## Removing a design

Delete its two folders and its tests, take it out of `list.ts` and `index.ts`, and run
`pnpm generate:types`. If it was the live one, the site goes back to the basic site by itself. Remove
any package only it used (`three` is shared by the 3D ones).
