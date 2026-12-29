# House Lights: the 3D big top

A concept for the site, behind the `houseLights` feature flag. One 3D room sits behind every page.
On the home page, scrolling walks the camera through it. Moving to another page flies the camera to
that page's place in the room. Everything the room shows is also normal text and links on the page.

| File | What it does |
| --- | --- |
| `src/components/world/BigTopHome.tsx` | The home page's sections, one per stop |
| `src/components/world/HouseLights.tsx` | Loads the room, and passes on scrolling, page changes and "Pause motion" |
| `src/components/world/engine/journey.ts` | Camera stops, and where each page sits |
| `src/components/world/engine/formations.ts` | The shapes the bulbs make |
| `src/components/world/engine/index.ts`, `shaders.ts`, `prints.ts` | The room, its light, and the posters |
| `src/lib/world.ts` | The events, DJs and photos the room uses |

- The order of `Chapter`s in `BigTopHome.tsx` must match `chapters()` in `journey.ts`.
- `<html data-world="live">` is set once the room is drawn. Without WebGL or a graphics chip it never
  is, and the page keeps a flat look.
- With reduced motion or "Pause motion", the room is a still picture that changes as you scroll.
- To see it on a machine with no graphics chip: `localStorage.setItem('cirque-world', 'force')`.
