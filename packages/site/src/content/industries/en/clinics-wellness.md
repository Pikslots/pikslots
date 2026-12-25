---
name: Clinics & wellness
title: Appointment scheduling for clinics and wellness practices
description: Self-hosted appointment scheduling for clinics, therapists and wellness practices. Control booking rules, required details and where your data lives.
summary: Pikslots gives clinics and wellness practices online scheduling they can host themselves. Set the notice you need, collect the details you require before a visit, and give each practitioner and front-desk role the right level of access.
icon: stethoscope
order: 2
examples:
  - Physiotherapy
  - Dental practices
  - Therapists and counsellors
  - Massage and wellness
challenges:
  - title: Appointments need the right details up front
    text: A visit without a phone number or the right intake information wastes time for the practitioner and the client.
  - title: Last-minute bookings and cancellations
    text: A practice needs notice to prepare, and a late cancellation leaves a slot that could have been filled.
  - title: Not everyone should see everything
    text: Reception, practitioners and owners need different access to schedules, clients and settings.
solutions:
  - icon: text-cursor-input
    title: Required contact fields
    text: Choose which fields clients must fill in, and add custom fields for the information your practice needs.
  - icon: hourglass
    title: Lead time and cancellation rules
    text: Require notice before an appointment and decide how late clients can cancel or reschedule online.
  - icon: shield-check
    title: Role-based access
    text: Six roles, enforced on every API request, keep each person's access limited to what their job needs.
  - icon: server
    title: Host it yourself
    text: Run Pikslots on your own infrastructure, so client and booking data stays in a database you control.
features:
  - booking-rules
  - team-roles
  - team-calendar
  - customer-self-service
---

## Scheduling you control

A practice has more rules than most businesses: who can book what, how much notice is needed, which details are mandatory. Pikslots makes each of those a setting, and enforces them when slots are calculated.

## Your data, your servers

Because Pikslots is open source and self-hosted, you decide where it runs. Bookings and client records live in your own PostgreSQL database, activity logs record who changed what, and soft deletes mean records are not lost by accident.

Pikslots is general-purpose scheduling software. If your practice is subject to health-data regulations, review your hosting and configuration against those requirements before going live.
