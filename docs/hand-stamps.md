# Hand stamps

Every night a fan comes to puts an ink stamp on their stamp card. Behind the `handStamps` feature
(**People → Features → Hand stamps**).

1. The ticket email has a link to the buyer's stamp card (`/stamps/<link>`).
2. When their ticket is scanned at the door, or found by name and let in, that night's stamp appears on it.
3. When a card is full, the next night starts a new one.

## The reward

Under **Ticketing settings → Stamp card**, set how many stamps fill a card (5 to start with) and what a full
card gets. Leave the reward empty to not offer one. The scan that fills a card tells door staff who it is and
what they get, and that screen stays up until someone taps it. It's shown once: scanning the buyer's other
tickets that night doesn't show it again.

## Good to know

- Stamps are worked out from the door scans, so nights from before the feature was switched on count too.
- It's one stamp per person per night, however many tickets they bought. The first of their tickets to be
  scanned puts it on, even if a friend is holding it.
- Fans have no accounts, so a card goes by email. `name+tag@` and Gmail dot variants count as the same person.
- Refunded orders, guest list names and people who paid at the door don't get stamps.
- Changing how many stamps fill a card changes everyone's card, including ones already full.
- The link is only in the ticket email, never on the page after paying. Anyone can type someone else's email at
  checkout, and a stamp card shows where a person has been. For a buyer who has lost it, open their order and press
  **Resend tickets**.
- Links stop working if `PAYLOAD_SECRET` changes. Resending an email makes a new one.
