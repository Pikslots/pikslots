---
name: Self-hosted salon software
title: Self-hosted salon booking software
description: Pikslots is free, open-source salon and barbershop booking software you run on your own server. See how it compares with hosted apps and what it can't do yet.
summary: Pikslots is open-source booking software for salons and barbershops that you install on your own server. Clients book a stylist online, the whole team shares one calendar, and every client record stays in your own database. It has no point of sale and no client reminders yet, so read the gaps below.
icon: scissors
order: 2
checked: 2026-12-26
suits:
  - icon: server
    title: You want client records on your own server
    text: Names, phone numbers and visit history live in your own database. No booking company stores or sees them.
  - icon: building-2
    title: You run several salons, or set salons up for others
    text: One setup runs many separate salons. Each has its own booking page, branding, team and clients, and none can see another's data.
  - icon: wallet
    title: You'd rather not pay per stylist each month
    text: Pikslots is free under the MIT License. Your only running cost is the server it runs on.
  - icon: wrench
    title: You or someone you work with is technical
    text: Installing and updating Pikslots needs someone who is comfortable running a web server and a database.
otherFit:
  title: When a hosted salon app is the better choice
  items:
    - Nobody on your team wants to install, update or back up a server.
    - You want the till, product sales and gift cards in the same app as your bookings.
    - You need text or email reminders to clients today.
    - You want new clients to find you through a booking marketplace.
tables:
  - title: Self-hosted or hosted
    intro: The main difference is who runs the software and where your data lives.
    columns:
      - Pikslots on your server
      - A hosted booking service
    rows:
      - feature: Who runs the servers
        cells:
          - status: info
            text: You, or someone you hire.
          - status: info
            text: The provider.
      - feature: Where client data is stored
        cells:
          - status: yes
            text: In your own PostgreSQL database.
          - status: info
            text: On the provider's servers.
      - feature: Software price
        cells:
          - status: yes
            text: Free, under the MIT License. You pay for hosting.
          - status: info
            text: Set by the provider.
      - feature: Changing how it works
        cells:
          - status: yes
            text: Change any line of the code.
          - status: info
            text: Within the settings the provider offers.
      - feature: Updates
        cells:
          - status: info
            text: You decide when to update.
          - status: info
            text: The provider decides.
      - feature: Getting started
        cells:
          - status: partly
            text: Install it on a server, following the quick start. It needs some technical skill.
          - status: yes
            text: Sign up and start.
  - title: What Pikslots does for a salon today
    columns:
      - Pikslots
    rows:
      - feature: Online booking page
        cells:
          - status: yes
            text: On its own subdomain, with your logo, colors and theme. Pikslots branding can be hidden.
      - feature: Choose a stylist or anyone free
        cells:
          - status: yes
            text: Clients pick their stylist or the first one available. Each stylist also gets a personal booking link.
      - feature: Shared calendar
        cells:
          - status: yes
            text: Every chair in month, week and list views, with working hours, breaks and time off for each stylist.
      - feature: Clients move or cancel their own booking
        cells:
          - status: yes
            text: From the link in their booking email, confirmed with a code.
      - feature: Client list
        cells:
          - status: yes
            text: Every client and their bookings, with CSV import and export.
      - feature: Staff roles
        cells:
          - status: yes
            text: Six roles, from owner to no access.
      - feature: Reviews
        cells:
          - status: partly
            text: Clients can review completed bookings.
      - feature: Deposits and online payment
        cells:
          - status: partly
            text: Through YooKassa only. Stripe, Square and PayPal are planned.
      - feature: Several services in one appointment
        cells:
          - status: no
            text: Not yet. Each booking is for one service.
      - feature: Reminders to clients
        cells:
          - status: no
            text: Not yet. Clients get a confirmation email.
      - feature: Sync with stylists' phone calendars
        cells:
          - status: no
            text: Not yet. Google, Outlook and Apple calendars are planned.
      - feature: Point of sale, product sales and gift cards
        cells:
          - status: no
            text: Not part of Pikslots.
limitations:
  - There is no hosted version. Someone has to run a server with PostgreSQL, Redis and an email service.
  - Clients don't get automatic reminders by email or text. Stylists get an in-app reminder 10 minutes before a booking.
  - A booking covers one service. A cut and a beard trim can't yet be booked as one appointment.
  - Calendars don't sync yet. Google, Outlook, Yandex and Apple calendars are planned.
  - Payments go through YooKassa only. Stripe, Square and PayPal are planned.
  - The dashboard and the booking page are in English only.
sources: []
---

## A typical salon setup

Create your services with their durations and prices, group them into categories such as cuts, color and treatments, and assign each stylist the services they perform. Set each person's working hours and breaks once. From then on, the booking page offers only the times when the right stylist is free.

When a client books, the stylist gets a real-time notification and the appointment appears on the salon calendar. Walk-ins and phone bookings are added from the dashboard.

To try it, follow the quick start in the documentation. It runs the API, the dashboard and a demo business on your machine.
