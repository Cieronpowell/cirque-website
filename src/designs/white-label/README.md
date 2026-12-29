# White Label: the homepage as a record

A homepage design (key `white-label`) for WHIS PRESENTS: CAMUKG, 18 January 2027 at Après Après. It has
everything the basic homepage has (next events, event types, residents, past nights, sign-up) on a red
vinyl record. Scrolling moves the needle, and dates and names are pressed into the grooves. Dragging
sideways scratches it. Rewind at the end spins back to the top and turns the record over. There is no
sound, on purpose.

When CAMUKG comes round the lights go down and the record almost stops (`hush`), then a ring of light
turns the vinyl white and the name rises out of it (`drop`).

| File                            | What it does                                                                           |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `WhiteLabelHome.tsx`            | The page's words and links, one part per kind of chapter                               |
| `stage.tsx`, `Turntable.tsx`    | Keeps the browser code, styles and font out of other designs' downloads                |
| `chapters.ts`                   | The page's order. The sections and the camera are both made from this one list         |
| `night.ts`                      | The next events, and CAMUKG: the event with that in its title, or the built-in details |
| `Record.tsx`                    | Loads the 3D record; scrolling, dragging, rewinding and "Pause motion"                 |
| `deck.ts`                       | The turntable: how fast the record turns, and where the needle is                      |
| `tune.ts`                       | The garage drum pattern the groove's bumps follow                                      |
| `scene/path.ts`                 | Where the camera goes for each kind of chapter                                         |
| `scene/print.ts`                | The label, the photo sleeves, and the words pressed into the record                    |
| `scene/engine.ts`, `shaders.ts` | The record, needle, light, the CAMUKG moment and the finish                            |

- CAMUKG shows even before it's in the admin, and disappears once the night is over.
- To reuse it for another night, change `STAR`, `PRESENTS` and the details in `night.ts`. Names of
  about 8 letters or fewer read best.
- `data-wl="live"` is set once the record is drawn. Without WebGL or a graphics chip it never is, and
  the page is plain text and links on a flat record.
- To see it on a machine with no graphics chip: `localStorage.setItem('cirque-white-label', 'force')`.
