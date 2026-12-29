# What's the damage?

A homepage design for the Cirque (key `whats-the-damage`). There is a party behind a brick wall, and a
mirror ball on a chain to get through it.

## What a visitor gets

1. **The sign.** They pull the ball back and let go. The letters break where it lands.
2. **The poster cases.** Up to three, one for each of the next nights. Broken glass leaves a link to tickets.
3. **The wall.** It comes down in slow motion, and the party is behind it.
4. **The bill.** A joke receipt for everything they broke. Its link (`/?beat=18000`) gives a friend a
   total to beat.

The rest of the page is the basic site's, so nobody has to play to find an event. The Swing button does
everything the ball does, for keyboards and screen readers. It makes no sound.

## How it works

| Part | File |
| --- | --- |
| The room, the physics (Rapier) and the score | `stage.ts` |
| Buttons, links and messages over it | `Game.tsx`, `Bill.tsx` |
| Swing, glass, layout and prices, with no 3D in them | `lib/` |
| The sign's broken letters | `lib/letters.json`, made by `scripts/shatterLetters.mjs` |
| Splits the browser code off | `parts.tsx` |

## Care taken

- **Motion:** with "Pause motion" on, nothing moves until they swing. A device set to reduce motion gets the basic site.
- **Slow phones:** it draws fewer pixels until it keeps up. If that is not enough, or there is no
  WebGL, the basic site's sign takes its place.
- **One room per canvas:** two must never share one, and Rapier must start only once. Both are handled in `stage.ts`.
