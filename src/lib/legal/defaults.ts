import { toRichText } from './richText'

/**
 * The starting text of the Privacy and Terms pages. It fills the boxes under Website → Privacy and
 * terms, where it can be edited; once saved there, changes here no longer show. It describes what the
 * site really does, so when a feature starts collecting something new, update it (docs/legal-pages.md).
 */

export const defaultLegalEmail = 'support@cirquewhis.com'
/** Midday UTC, so it's the same day in Whistler. */
export const defaultLegalDate = '2026-12-23T12:00:00.000Z'

export const defaultPrivacy = () =>
  toRichText(`
This page explains what the Cirque Whistler knows about you, why, and what you can ask us to do about it. We follow British Columbia's Personal Information Protection Act.

## What we collect

- When you buy tickets: your name, your email address, what you bought and what you paid.
- When you join a waitlist for a sold-out event: your name and email address. We delete them 30 days after the event.
- When your ticket is scanned at the door: which event you came to, and when. We use it to make your stamp card, which opens from the link in your ticket email, and to work out rewards for coming often.
- When you start or join a crew: the crew's name, and the name you choose to show in it. Anyone with the crew's link sees both.
- When you use the night camera: the photos you take, and which ticket they were taken on. Only our team sees them, and you once they develop, unless we pick one for the site. We delete the others 30 days after they develop.
- When you buy merch: the same, plus your address if you ask for delivery.
- When you join the mailing list: your email address, and your name if you give it.
- When you are on a guest list: your name, how many people you can bring, any note about your entry, and when you arrived.
- When you email us: your message and your email address.
- When you work with us, for example as a DJ, a venue or a supplier: your contact details. DJ profiles on this site are public.

We take photos at our events and publish some of them here and on social media. If you are in one and want it taken down, email us.

We don't collect your card number. You type it into a form run by Square, our payment company, and it goes straight to them.

## Why we use it

- To send your tickets or order, remind you the day before, let you in at the door, and help if something goes wrong.
- To offer you a ticket when one comes up, if you joined a waitlist.
- To send refunds and keep the financial records the law asks for.
- To email you about events, only if you joined the mailing list. Use the unsubscribe link in our newsletters, or ask us, and we will take you off it.
- To stop people misusing the checkout. We store a scrambled version of your internet address with each order, so one person can't hold all the tickets.

By giving us your details for one of these reasons, you agree to us using them for it. You can change your mind by emailing us, though we may need to keep some records, such as past sales.

## Who sees it

Our team sees what they need to do their job. Door staff can see names and ticket details. We don't sell your details or share them for advertising.

These companies handle some of it for us:

- Square takes card payments. It gets your card details, your email address and what you bought. Read [Square's privacy notice](https://squareup.com/ca/en/legal/general/privacy-no-account).
- Cloudflare runs this website and stores its data.
- Resend sends our ticket, order and waitlist emails.

They may store or handle your details outside Canada, including in the United States, where the laws there apply. We may also share details if the law requires it.

## Cookies

We don't use advertising or visitor-tracking cookies. Your browser remembers what is in your merch cart, whether you paused the moving parts of the site, and whether your device asks for less motion. Our team's logins use a cookie. Square's payment form and Cloudflare may set their own cookies for security.

## How long we keep it

We keep order records for at least six years after the end of the tax year they belong to, because tax law asks us to keep sales records. That includes checkouts that were started but not paid for. We keep your mailing list details while you're on the list. If you leave, we keep your email address, your name if you gave it, and the date you left, so we don't email you again by mistake. Ask us if you want them deleted. We keep other details only while we need them, then delete them or remove your name.

We also keep private backup copies, in case something breaks. Details we delete from the site can stay in a backup for up to seven years, and a photo we take down can stay in one until we remove it there too. We only use backups to repair the site.

## How we protect it

The site uses an encrypted connection, and only team members with their own login can see your details. Door staff logins can only check people in.

## Your choices

You can ask to see what we have about you, ask us to correct it, or ask us to delete it. We will answer within 30 business days. If we have to keep something, we will tell you why.

If you have a complaint about how we handled your details, email our privacy officer. The contact details are at the bottom of this page. We will look into it and write back. If you aren't happy with the answer, you can go to the [Office of the Information and Privacy Commissioner for BC](https://www.oipc.bc.ca/).

## Changes

If we change this page, we will change the date at the top.
`)

export const defaultTerms = () =>
  toRichText(`
These terms apply when you use this site or buy tickets or merch from the Cirque Whistler. Nothing here takes away rights you have under British Columbia's consumer protection laws.

## Prices and payment

Prices are in Canadian dollars. You see the full price, with any booking fee and tax listed, before you pay. Square takes the payment. Your order is confirmed when the payment goes through, and we email you a copy.

## Tickets

- Your tickets are QR codes, sent by email. Each code lets one person in, once.
- You can give a ticket to a friend. Whoever scans the code first gets in, so only share it with the person using it.
- When an event has sold out, you may be able to pass your ticket on from your order page. The next person on the waitlist can buy it for its face value. Once they have paid, your code stops working and we send you back what you paid for the ticket. Any booking fee isn't returned, and we may take off the card fee: you see the exact amount first. If nobody buys it, it stays yours and isn't refunded.
- Some tickets have a limit per person. We can cancel and refund orders that get around a limit, or that were made by automated software.
- Check your email address before you pay. If your tickets don't arrive, look in your junk folder, then email us.

## At the event

- Many of our events are 19+, because they are at licensed venues. Bring government photo ID. If you can't show you are old enough, you won't get in, and we don't refund the ticket.
- The venue's rules apply. We or the venue can refuse entry to, or remove, anyone who is unsafe, very drunk or harassing others, without a refund.
- We take photos and video at our events and may publish them. If you are in one and want it taken down, email us.

## If an event changes

- If we cancel an event, we refund your ticket, including any booking fee, to the card you paid with.
- If we move an event to a new date, your ticket works on the new date. If you can't make it, email us.
- Set times and line-ups can change. That doesn't make a ticket refundable.

## Events sold on other sites

Some events link to another site to buy tickets. If you buy there, that site's terms and refund rules apply.

## Using this site

Please don't try to break the site, get around its limits, or copy our photos and artwork for commercial use without asking.

## The law that applies

These terms follow the laws of British Columbia and Canada. If we change them, the new version applies to orders made after the date at the top.
`)
