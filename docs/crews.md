# Crews

Friends who go together, bought through one link and drawn as a human pyramid: one acrobat per ticket.
Behind the `crews` feature (**People → Features → Crews**).

1. After paying, a fan's tickets page offers **Bring your crew**. They name the crew and choose what it
   should call them, or stay anonymous.
2. They send the crew link (`/crew/<code>`). It shows the pyramid, who's in and the event, and leads to
   the tickets.
3. Whoever buys through it joins the crew. Someone who had already bought can paste the link on their own
   tickets page.
4. **Make a story picture** draws the pyramid as an Instagram story, on their phone. Sharing it copies the
   crew link, ready for the link sticker.

## The reward

Under **Ticketing settings → Crew reward**, set how many tickets a crew needs and what it gets. Leave the
reward empty to not offer one. Nothing is handed out automatically: whoever started the crew shows their
tickets page at the door, where it says the crew has earned it.

## Good to know

- An acrobat is a ticket that would get someone in. Refunded and unpaid tickets don't count.
- Only people with a crew's link can see it. It isn't listed anywhere, and search engines are told to skip it.
- Each order is in one crew at most. A crew link for another event, or one that no longer works, never
  stops a sale: they just don't join.
- Admins see crews under **Tickets & sales → Crews**, and can change a name they don't like.
- The drawing is in `src/lib/crews/pyramid.ts`, shared by the page and the story picture.
