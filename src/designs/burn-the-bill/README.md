# Burn the Bill

A homepage design for the Cirque (key `burn-the-bill`): a wall of full-screen posters, one for each of
the next nights. Fans scroll, or press and hold, to burn through to the next one. Below the wall, every
upcoming night and resident is a plain link in giant stretched type.

- `BillHome.tsx` is the page. `BurnStage.tsx` runs the wall and `StretchList.tsx` the stretched names.
- `lib/` is plain functions with unit tests: `posters` (what each poster says), `wall` (scroll position
  to poster) and `fire` (how a hole grows).
- `drawPoster.ts` draws a poster, and `renderer.ts` and `shaders.ts` burn it with WebGL. No 3D library.
- `parts.tsx` splits the browser code off, so other designs' visitors don't download it.

Without WebGL the wall shows the posters without fire. With "Pause motion", a poster is swapped for the
next one instead of burning. Chrome mis-draws the canvas under a fully solid menu bar, so the bar is
96% solid.
