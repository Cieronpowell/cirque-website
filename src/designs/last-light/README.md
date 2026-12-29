# Last Light to First Chair

A homepage design for the Cirque (key `last-light`). Scrolling moves through one December night in Whistler: last light, the village, the queue, the floor, the walk home
and first chair.

- `src/designs/last-light/NightHome.tsx` is the page: ordinary server-rendered HTML with the same
  events, residents, galleries and sign-up form as the normal homepage. It works with no JavaScript.
- `NightStage.tsx` starts the scene when the browser has WebGL 2, then lays the real links into it.
  If it can't start, the phone is saving data, or it loses the graphics memory, the plain page stays.
- `timeline.ts` turns the scroll position into a moment of the night. `project.ts` hangs the event
  signs in the street. Both are plain functions with unit tests.
- `scene/` draws it with three.js: `mountains`, `street` and `club`, with the glow and film finish
  in `post`. Nothing is a video or a stock photo; it is all drawn live.

The mountains are the real ones. `src/designs/last-light/scripts/bake-terrain.py` packs surveyed elevation from
[Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Canadian Digital Elevation
Model, Open Government Licence – Canada).

**Motion.** A device set to reduce motion gets the basic site instead. With "Pause motion", nothing
moves by itself: scrolling steps between stills, one per event, resident and chapter. There are no strobes, and no full-screen
flashes.

**Speed.** The scene loads after the page, only on this page. If frames start arriving late it lowers
its own resolution, and it stops drawing when it's off screen.
