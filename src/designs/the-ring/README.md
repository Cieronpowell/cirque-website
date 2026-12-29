# The Ring

A homepage design for the Cirque (key `the-ring`). A ring of sand sits behind the homepage and the top
of event pages. A beat shakes it into patterns, the way sand settles on a metal plate when a speaker
plays through it. It makes no sound: the beat is only something to see.

## What a visitor gets

- **A shape and a rhythm for every night.** Both come from the event: its address picks the shape, and
  the genres of its DJs pick the tempo and the lights. Nobody has to upload anything.
- **Who's playing.** Tapping a DJ shows their own shape.
- **A shape from your email.** Typing in the sign-up form draws a pattern. It can be saved as a picture
  sized for an Instagram story. This happens on the visitor's device.
- **Touch.** Dragging sideways across the ring moves the sand.

## How it works

| Part | File |
| --- | --- |
| Shapes | `lib/figure.ts` |
| Rhythm and lights, from genres | `lib/score.ts` |
| Timing, shared by everything that moves | `conductor.ts` |
| Sand and lights (WebGL 2) | `stage.ts`, `shaders.ts` |
| Which part of the page is showing | `scenes.ts`, `Scene.tsx` |
| Splits the browser code off | `parts.tsx` |

## Care taken

- **Motion:** "Pause motion" shows a still pattern. A device set to reduce motion gets the basic site.
- **Flashing:** the lights pulse gently with the kick, which never lands more than three times a second.
- **Slow phones:** sand is removed until the page keeps up. Without WebGL 2 the ordinary headings show.
