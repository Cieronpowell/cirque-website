# White Label: the homepage as a record

A homepage design (key `white-label`) for WHIS PRESENTS: CAMUKG, 18 January 2027 at Après Après. The
page is a red vinyl record. Scrolling drops the needle, follows the groove, and lifts out to read the
name, date, venue and lineup, which are pressed into the vinyl. Dragging sideways scratches it.
Rewind at the end spins back to the top and turns the record over. There is no sound, on purpose.

| File | What it does |
| --- | --- |
| `WhiteLabelHome.tsx` | The page's words, one `Chapter` per camera stop |
| `night.ts` | What the record says. Uses the event with "CAMUKG" in its title, or the built-in details until there is one |
| `Record.tsx` | Loads the 3D record; scrolling, dragging, rewinding and "Pause motion" |
| `deck.ts` | The turntable: how fast the record turns, and where the needle is |
| `tune.ts` | The garage drum pattern the groove's bumps follow |
| `scene/path.ts` | The camera's stops |
| `scene/print.ts` | The label, and the words pressed into the record |
| `scene/engine.ts`, `shaders.ts` | The record, needle, light and finish |

- The order of `Chapter`s in `WhiteLabelHome.tsx` must match `CHAPTERS` and `shots()` in `scene/path.ts`.
- To reuse it for another night, change the details and the title it looks for in `night.ts`. Names of
  about 8 letters or fewer read best.
- `data-wl="live"` is set once the record is drawn. Without WebGL or a graphics chip it never is, and
  the page is plain text and links on a flat record.
- To see it on a machine with no graphics chip: `localStorage.setItem('cirque-white-label', 'force')`.
