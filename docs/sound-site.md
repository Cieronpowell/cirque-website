# The Ring (sound homepage)

A concept for the site where sound makes the pictures. A ring of sand sits behind the homepage and
the top of event pages. Music shakes it into patterns, the way sand settles on a metal plate when a
speaker plays through it. It is behind the **The Ring (sound homepage)** switch (`soundSite`), off by
default. With it off, the site is exactly as it was.

## What a visitor gets

- **The door.** The page opens quiet, with "The Cirque" spelled in sand. Tapping **Let the sound in**
  plays one bar as heard from the street, then the doors open. Sound never starts by itself.
- **A shape and a sound for every night.** Both come from the event: its address picks the shape, and
  the genres of its DJs pick the style, tempo and lights. Nobody has to upload anything.
- **Who's playing.** Tapping a DJ plays a short loop in their first genre.
- **A shape from your email.** Typing in the sign-up form draws a pattern and plays a note per key. It
  can be saved as a picture sized for an Instagram story. This happens on the visitor's device.
- **Touch.** Dragging sideways across the ring moves the sand and bends the sound.

## How it works

| Part | File |
| --- | --- |
| Shapes | `src/lib/ring/figure.ts` |
| Music, written from genres | `src/lib/ring/score.ts` |
| Timing, shared by sound and picture | `src/components/ring/conductor.ts` |
| Instruments (Web Audio) | `src/components/ring/synth.ts` |
| Sand and lights (WebGL 2) | `src/components/ring/stage.ts`, `shaders.ts` |
| Which part of the page is showing | `src/components/ring/scenes.ts`, `Scene.tsx` |

All the music is synthesised in the browser, so there are no recordings and nothing to license. It is
in the style of each genre, not the DJ's own music.

## Care taken

- **Motion:** "Pause motion" and the device's reduced motion setting show a still pattern.
- **Flashing:** the lights pulse gently with the kick, which never lands more than three times a second.
- **Slow phones:** sand is removed until the page keeps up. Without WebGL 2 the ordinary headings show.
- **Leaving:** the sound stops when the visitor switches tab or locks the phone.
