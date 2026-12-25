---
title: Real-time notifications
label: Notifications
tagline: Know about every booking the moment it happens.
description: Real-time in-app notifications over WebSockets and transactional email through background jobs keep your team and your customers informed.
summary: Pikslots notifies the team in real time when a booking is made or changed, and emails customers their confirmations. In-app notifications arrive over WebSockets, email is sent by background jobs, and each team member controls what they receive.
icon: bell-ring
order: 4
placement: home
visual:
  layout: cards
  image: ../../../assets/screenshots/notifications.png
  imageDark: ../../../assets/screenshots/notifications-dark.png
  alt: Pikslots notification settings with options for all notifications, focus mode or none, plus notification sound and appointment reminders
  callout:
    icon: bell-ring
    title: New booking
    text: Hair Cut · Tomorrow, 9:20 AM
highlights:
  - icon: zap
    title: Instant, in the app
    text: New bookings and changes appear in the dashboard immediately over a WebSocket connection. No refreshing.
  - icon: mail
    title: Email confirmations
    text: Customers get booking confirmations by email, sent reliably by background workers.
  - icon: bell
    title: Booking alerts for the team
    text: The right team members are alerted when an appointment is booked with them.
  - icon: focus
    title: Focus mode
    text: Receive everything, only what concerns you, or nothing at all. Each person decides.
  - icon: volume-2
    title: Sounds and reminders
    text: Pick a notification sound and get a reminder shortly before each appointment starts.
  - icon: settings-2
    title: Business-level control
    text: Owners and Admins configure team notifications and customer notifications for the whole business.
---

## Nothing slips through

A booking system is only useful if people notice the bookings. Pikslots pushes each new appointment to the dashboard as it happens, keeps a notification inbox for anything you missed, and emails customers so they have the details in writing.

## Built on proven infrastructure

- **Real time:** Socket.IO with a Redis adapter, so notifications reach every connected session, even when the API runs on several servers.
- **Email:** transactional email is queued with BullMQ and sent by background workers over SMTP, so a slow mail server never slows down a booking.
- **Preferences:** notification mode, sound and reminders are stored per team member.

## You choose the volume

Notification settings are split into four areas: your own notifications, team notifications, customer notifications and customization. A busy front desk can hear every booking, while a practitioner in a session can switch to focus mode.
