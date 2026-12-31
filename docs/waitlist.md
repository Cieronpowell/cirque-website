# Waitlist and ticket pass-on

When a night sells out, people can join a waitlist. Someone who can't go can put their ticket up, and
the next person on the list buys it at the price on the ticket. The first owner gets their money back once
that has happened. Switched on under **People → Features → Waitlist and ticket pass-on** (super admins).

The no-refunds policy stands: if nobody buys the ticket, nothing is refunded and the ticket still works.

## What people see

- **Sold-out event page:** a "Join the waitlist" form, one ticket per email address. They get an email with a
  private link, and are in line once they press **Confirm my place** there, so nobody can add someone else. The same link
  shows their place later, and lets them leave.
- **Order page:** once the night is sold out, each ticket has "Can't make it? Pass it on". It shows exactly how
  much goes back to their card before they agree, and they can take the ticket back until someone is paying for it.
- **Next in line:** an email saying a ticket came up, with a time limit. They pay on the same page as their place
  in line. If they don't, it goes to the next person.
- **After it's bought:** the buyer gets a new QR code. The old one stops working, and the door says the ticket was
  passed on.

Free tickets, tickets already scanned, and orders that were partly refunded by hand can't be passed on. Per-person limits on a tier
don't apply to a passed-on ticket.

## The money

The first owner gets back what they paid for the ticket (after any promo code) and its GST. The booking fee isn't
returned. Square keeps its card fee when money goes back to a card, so any part of it that the booking fee doesn't
cover is either taken off the refund or paid by the Cirque: **Tickets & sales → Ticketing settings → Who covers the card
fee**. Example: a $30 ticket with a $1 booking fee gives back $29.95, or $30 if the Cirque covers it.
Changing the setting doesn't change tickets already put up.

## Looking after it

| Task | Where |
| --- | --- |
| See who is waiting | **Tickets & sales → Waitlist**. **Email not confirmed** means they haven't pressed the button yet, so they aren't offered tickets. Entries are deleted 30 days after the night. |
| See passed-on tickets | **Tickets & sales → Passed-on tickets**. **Money back** says Sent, Failed, or blank while it's still on its way. |
| Money didn't go back | If Square can't be reached, the site tries again every hour. If Square says no, it's marked **Failed** and won't be tried again: refund that amount from the payment in the Square dashboard. With [problem alerts](alerts.md) on you get an email either way. |
| How long people get to buy | **Ticketing settings → Hours to buy an offered ticket**, 12 to start with. It gets shorter close to the night, and nobody new is asked in the last hour. |
| More tickets become available | Raising a tier's quantity or voiding a ticket puts tickets on normal sale, not on the waitlist. |

Turning the feature off hides it all and stops new offers. Refunds already owed are still sent.

If the privacy text and terms have been saved in the admin (**Website → Privacy and terms**), add the waitlist wording from
`src/lib/legal/defaults.ts` there too: saved text isn't updated by a deploy.

## How it works

1. Putting a ticket up makes a row in `ticket-offers`. The ticket itself doesn't change and still works.
2. The offer is promised to the first person in line. The hourly job (`/api/cron/waitlist`) moves it on when time runs out.
3. When their payment lands, one database statement gives the same ticket row a new code, order and holder. No ticket
   is added, so the night can't be oversold. If the ticket is gone by then (scanned or voided), the buyer is refunded and
   keeps their place.
4. The first owner is then refunded through Square. The refund has a fixed key per offer, so a retry can't pay twice.

## Code map

- `src/collections/ticketing/Waitlist.ts`, `TicketOffers.ts`: the records.
- `src/lib/passOn/rules.ts`: money, time limits and who can pass on. No database.
- `src/lib/passOn/waitlist.ts`: joining, putting up, offering, buying. `transfer.ts`: moving the ticket and paying back.
- `src/components/passOn/*`, `src/app/(frontend)/tickets/waitlist/[token]`: the screens.
- Tests: `tests/unit/passOn*`, `tests/int/passOn.int.spec.ts`, `tests/e2e/square/passOn.e2e.spec.ts`.
