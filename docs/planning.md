# Planning an event: run sheet and money forecast

Two tabs on every event in the admin, each with its own switch under **People → Features** (super
admins). Both save by themselves. If two people change the same plan at once, the second is shown the
first one's version instead of undoing it.

## Run sheet

Who plays when, and what has to happen around it.

- **Fill it in from the lineup** splits the night evenly between the DJs, in lineup order, and adds
  the jobs every night has, from load in to lock up. Tap any line to change it.
- Making a set longer moves everything after it, except the jobs at closing time.
- **Worth a look** lists what would go wrong: a DJ with no set, gaps, overlaps, or music running past the end.
- Times belong to the event's start, so moving the event moves the whole sheet. Times before 6 AM count as the same night.
- **On the night** opens by itself during the event: what's playing, how long is left and who's next. **Running late?** moves
  everything still to come. If that runs past closing, one tap trims the longest sets left (never below 15 minutes).
- **Crew link** gives DJs and crew a page with no login. It leaves out lines marked **Team only** and refreshes itself every
  30 seconds. Anyone with the link can read it, so keep phone numbers and fees out of notes unless the line is team only.
  Turning the link off, or switching the feature off, stops it working.

## Money forecast

How many people a night needs to cover its costs, and what it makes at any turnout.

- Type in the costs: a set amount, an amount per person, or a share of ticket sales for a DJ on a door split.
- Drag the chart to see the profit at any turnout. **−$5 / +$5** tries other ticket prices without changing what's on sale.
- Tickets already sold count at what people really paid, with Square's real fees. The rest are estimated from the event's
  tiers and Square's rates for Canada (2.8% + 30¢ online, 2.5% at the door), checked 30 December 2026. They live in
  `src/lib/plan/money.ts`.
- Bills logged under **Income and expenses** count too. If a type of cost has more logged than planned, the logged amount is used.
- Once the event has ended, **How it went** puts the forecast beside what really happened.
- Everything is before GST.

## Code

- `src/lib/plan/runSheet.ts`, `money.ts`: all the rules, with no database.
- `src/lib/plan/store.ts`, `endpoints.ts`: loading and saving (`/api/run-sheet/:eventId`, `/api/run-sheet/:eventId/link`,
  `/api/money-plan/:eventId`). The `run-sheets` and `money-plans` collections hold one record per event, are hidden from the
  menu and can only be written through these.
- `src/components/plan`: the screens. The crew page is `src/app/(crew)/run/[key]`.
