# Merch shop

The Cirque sells merch on its own site, through the same Square account as tickets. Fans fill a cart on
`/merch`, pay by card at `/merch/cart`, and collect their order at an event or get it delivered in Whistler. There is nothing extra to set
up: if tickets can be sold (see [ticketing.md](ticketing.md)), so can merch.

**The shop ships switched off.** A super admin turns it on under **People → Features → Merch shop** (see
[feature-flags.md](feature-flags.md)). While it's off, the Merch page only shows products and their outside buy links, and stock,
Merch orders and Merch settings are hidden. Orders already placed keep their order page, and Square refunds still count.

## Day to day

| Task | Where in the admin |
| --- | --- |
| Sell something | **Website → Merch → Create**: name, price, photo, and a line of stock for each size. It goes on sale as soon as it has a price and stock. |
| Restock | Open the item and add to the size's number. The number is the **total for sale online, including those already sold online**; the site takes sales off by itself. Got 10 more? Add 10. |
| Sold some at a show | Take that many off the size's number. The site doesn't see sales made on the card reader. |
| Stop selling something | Untick **Available**. It stays on the page, stamped Sold out. |
| Pickup list for a night | **Tickets & sales → Merch orders**, then filter by *Pickup event* and *Handover is To hand over*. |
| Hand an order over | Find it by order number (`CM-…`) or name, check it says **Paid**, and press **Mark as handed over**. |
| Swap a size | **Swap a size** on the order. It only works if the new size is in stock. The old one goes back on sale by itself. |
| Refund | **Refund order** on the order. It refunds the full amount through Square and puts the items back in stock. If they were faulty, take them off the stock number. For part of an order, refund in the Square dashboard: the site picks it up. |
| Pickup note, returns policy, delivery | **Tickets & sales → Merch settings**. |
| Takings | **Accounts** has a *Merch (online)* row, with Square's fees and refunds. |

**Delivery is free and covers Whistler only.** Merch settings can turn it off or add one flat price per order. It accepts postal codes
starting V8E or V0N 1B. Someone on the team drops it off.

**No upcoming event, no orders** (if delivery is turned off), because there would be nowhere to collect. If an event is cancelled, change the
*Pickup event* on its orders and press **Resend confirmation**.

**Tax.** GST follows the switch in Ticketing settings. BC PST is not charged: check with an accountant before
merch sales near $10,000 a year.

## How it works

- Stock left = the number in the admin, less paid orders, less checkouts being paid for right now
  (`src/lib/merch/stock.ts`). Nothing is stored, so refunds and abandoned checkouts free stock by themselves.
- A checkout writes its order first, then counts again, and gives up if it went over. Two people can't both
  buy the last one. D1 has no transactions, so tickets work the same way.
- A payment that lands after the hold ran out is honoured if there's stock, or refunded with an email if not.
- **Known limit:** someone determined could keep stock on hold without paying, 10 minutes at a time. One unpaid order per
  email, three per connection and ten of an item per order slow that down, but don't stop someone who changes both. If
  it happens, hide the item with **Available**, or add Cloudflare Turnstile to the cart form.
- The cart is kept in the browser and only holds items and quantities. Prices always come from the server.
- Square sends one webhook for the whole account. `handleSquareWebhook` tries merch orders first, then tickets.

Code: `src/lib/merch/*`, `src/components/merch/*`, `src/collections/merch/MerchOrders.ts`, `src/globals/MerchSettings.ts`.
