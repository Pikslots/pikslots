---
name: Calendly alternative
title: An open-source alternative to Calendly
description: Pikslots is a free, open-source, self-hosted alternative to Calendly for teams and businesses. Compare features and prices, and see what it doesn't do yet.
summary: Pikslots is an open-source booking platform you run on your own servers. Unlike Calendly, it is free with no per-seat price, and one setup can run many separate businesses. It doesn't sync with Google or Outlook calendars or send customer reminders yet, so check the gaps below before you switch.
icon: git-compare
order: 1
checked: 2026-12-26
suits:
  - icon: server
    title: You want your booking data on your own servers
    text: Pikslots runs on your infrastructure, with your own PostgreSQL database. Customer details and bookings never pass through a third-party service.
  - icon: users
    title: Your team is growing and per-seat prices add up
    text: There is no license fee and no seat count. Add every staff member who takes bookings, and pay only for the servers.
  - icon: building-2
    title: You run booking for several businesses
    text: One Pikslots setup runs many separate businesses, each with its own booking page, branding, team and private data. It suits agencies, franchises and groups of locations.
  - icon: code
    title: You want to change how it works
    text: The code is MIT licensed TypeScript with a documented REST API. Change any part of it, or build on top of it.
otherFit:
  title: When Calendly is the better choice
  items:
    - You want to sign up and start today, with nothing to install, update or back up.
    - You need two-way sync with Google or Outlook calendars, or automatic email and text reminders, right now.
    - You book meetings for one person, and Calendly's free plan already covers what you need.
tables:
  - title: Pikslots and Calendly, side by side
    intro: Calendly's plans and prices are from its own site, checked on the date at the top of this page.
    columns:
      - Pikslots
      - Calendly
    rows:
      - feature: Source code
        cells:
          - status: yes
            text: Open source under the MIT License.
          - status: no
            text: Proprietary.
      - feature: Where it runs
        cells:
          - status: yes
            text: On your own servers.
          - status: info
            text: Calendly hosts it, on "a leading cloud infrastructure provider".
      - feature: Who installs, updates and backs it up
        cells:
          - status: info
            text: You do.
          - status: info
            text: Calendly does.
      - feature: Price
        cells:
          - status: info
            text: Free. You pay only for your servers.
          - status: info
            text: Free plan. Standard is $10 and Teams $16 per seat a month, billed yearly. Enterprise starts at $15k a year.
      - feature: Team members
        cells:
          - status: yes
            text: As many as you need, with six roles.
          - status: partly
            text: Paid per seat. A free account must upgrade and buy seats before adding users.
      - feature: Services or event types
        cells:
          - status: yes
            text: Unlimited services and classes.
          - status: partly
            text: One event type on the free plan, unlimited on paid plans.
      - feature: Group sessions
        cells:
          - status: yes
            text: Classes with a seat limit and a guest list for each session.
          - status: partly
            text: Group events on Standard and above.
      - feature: Book whoever is available
        cells:
          - status: yes
            text: Customers choose a team member or the first one free.
          - status: partly
            text: Round-robin scheduling on Teams and above.
      - feature: Several separate businesses from one setup
        cells:
          - status: yes
            text: Each with its own booking page, branding, team and private data.
          - status: info
            text: Not listed in its plans.
      - feature: Calendar sync
        cells:
          - status: no
            text: Not yet. Google, Outlook, Yandex and Apple calendars are planned.
          - status: yes
            text: One calendar on the free plan, up to six on paid plans.
      - feature: Payments at booking
        cells:
          - status: partly
            text: YooKassa today. Stripe, Square and PayPal are planned.
          - status: partly
            text: Stripe and PayPal, on Standard and above.
      - feature: Reminders to customers
        cells:
          - status: no
            text: Customers get a confirmation email. Automatic reminders aren't built yet.
          - status: partly
            text: Automated reminders on Standard and above. Text messages use monthly credits, 250 per seat on most plans.
      - feature: Customer list
        cells:
          - status: yes
            text: Every customer and their bookings, with CSV import and export.
          - status: info
            text: Contacts, a CRM in beta.
      - feature: API and webhooks
        cells:
          - status: partly
            text: A REST API. Webhooks are planned.
          - status: yes
            text: An API, and webhooks on every plan, including the free one.
limitations:
  - There is no hosted version. Someone has to run a server with PostgreSQL, Redis and an email service.
  - Calendars don't sync yet. Google, Outlook, Yandex and Apple calendars are planned.
  - Customers don't get automatic reminders by email or text. Team members get an in-app reminder 10 minutes before a booking.
  - Payments go through YooKassa only. Stripe, Square and PayPal are planned.
  - The dashboard and the booking page are in English only.
  - There are no webhooks, Zapier or video meeting links yet. The REST API is available today.
sources:
  - label: Calendly pricing
    url: https://calendly.com/pricing
  - label: Choose the right Calendly plan for your team
    url: https://calendly.com/help/choose-the-right-calendly-plan-for-your-team
  - label: Calendly billing overview
    url: https://calendly.com/help/billing-overview
  - label: Calendly SMS credit limits
    url: https://calendly.com/help/sms-credit-limits
  - label: Calendly webhooks overview
    url: https://developer.calendly.com/docs/webhooks/overview
  - label: Calendly security
    url: https://calendly.com/security
---

## Moving from Calendly

Pikslots is built for businesses that sell their time, such as salons, clinics, studios, tutors and consultants. You set up services with their duration and price, assign them to team members, and set each person's working hours, breaks and time off. The booking page then offers only the times that are really free.

To try it, follow the quick start in the documentation. It runs the API, the dashboard and a demo business on your machine. If you already keep a customer list, you can import it from a CSV file.
