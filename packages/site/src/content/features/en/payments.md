---
title: Online payments and refunds
label: Payments
tagline: Take payment while customers book, and refund in a click.
description: Customers pay in full or leave a deposit on your booking page through YooKassa. Capture, cancel and refund payments from the dashboard.
summary: Pikslots takes payment on your booking page while the customer books. YooKassa is live today, with bank cards, SBP and e-wallets in a checkout embedded in the page; you see every payment on its booking and refund it, fully or in part, from the dashboard. Stripe, Square and more are on the way.
icon: credit-card
order: 5
placement: home
visual:
  layout: cards
  image: ../../../assets/screenshots/payments.png
  imageDark: ../../../assets/screenshots/payments-dark.png
  alt: The Payments screen listing online payments with their booking, amount, status, card and refunds
  callout:
    icon: badge-check
    title: Payment received
    text: RUB 3,500.00 · Women's cut
highlights:
  - icon: credit-card
    title: Pay while booking
    text: Customers pay in a checkout embedded in your booking page. Card details go straight to the payment provider, never through Pikslots.
  - icon: piggy-bank
    title: In full or a deposit
    text: Ask for the full price or a deposit, as a share or a fixed amount, and choose whether paying is required or optional.
  - icon: undo-2
    title: Refunds in a click
    text: Refund a payment in full or in part from the booking or the Payments screen, with a reason your team can see later.
  - icon: hand-coins
    title: Hold, then capture
    text: Hold the money when the customer books and capture it later, or let the hold go if the visit doesn't happen.
  - icon: store
    title: Your own shop
    text: Connect your own YooKassa shop with an API key or in one click, so money goes straight to your account.
  - icon: clock
    title: More providers soon
    text: YooKassa is available now. Stripe, Square and others are coming, and you can ask for the one you use.
---

## Fewer no-shows, less chasing

A customer who has paid, or left a deposit, almost always turns up. Taking payment on the booking page also means nobody has to send payment links or chase invoices after the visit: the money is in when the booking is made.

## How it works

- **Connect a provider:** open Integrations and connect your YooKassa shop, with its shop ID and secret key or the Connect button.
- **Set the rules:** take the full price or a deposit, make payment required or optional, and choose whether to charge at once or hold the money first.
- **Customers pay:** the booking page shows a checkout after the time is picked, with bank cards, SBP and e-wallets.
- **You stay in control:** every payment shows on its booking and on the Payments screen, where you capture, cancel or refund it.

## Built to settle reliably

Payments are confirmed by the provider's webhooks, and a background job re-checks anything still pending every few minutes, so a missed notification never leaves a booking unpaid by mistake. Secrets are stored encrypted and never sent back to the dashboard.
