---
title: Team management and roles
label: Team and roles
tagline: Invite your team and give everyone exactly the access they need.
description: Invite team members by email and assign one of six roles. Role-based permissions are enforced on every API endpoint, not just in the interface.
summary: Pikslots has built-in team management with six roles, from Platform Owner to No Access. Invite people by email, set their working hours and services, and rely on role-based permissions that are checked on every API request.
icon: users
order: 9
placement: grid
demo: team-roles-demo
visual:
  layout: cards
  image: ../../../assets/screenshots/team.png
  imageDark: ../../../assets/screenshots/team-dark.png
  alt: The Pikslots team screen listing team members with their roles and a profile with tabs for services, working hours, breaks and time off
  callout:
    icon: shield-check
    title: Six roles
    text: Checked on every API request
highlights:
  - icon: mail-plus
    title: Invite by email
    text: Add a team member with their email address. They receive an invitation and set their own password.
  - icon: shield-check
    title: Six clear roles
    text: Platform Owner, Business Owner, Admin, Enhanced, Standard and No Access form a strict ladder of permissions.
  - icon: key-round
    title: Enforced on the server
    text: Every API endpoint is guarded by role. Hiding a button is never the only line of defence.
  - icon: briefcase
    title: Services per person
    text: Assign each team member the services they perform, so customers only see people who can do the job.
  - icon: calendar-clock
    title: Individual schedules
    text: Working hours, breaks and time off are set per team member and feed straight into availability.
  - icon: scroll-text
    title: Audit logs
    text: Activity logs record who changed what, and Admins can review a member's active sessions.
---

## A role for everyone

Every team member has exactly one role, and a member can only manage people below them on the ladder.

| Role               | What it is for                                                                   |
| ------------------ | -------------------------------------------------------------------------------- |
| **Platform Owner** | Runs the whole platform and can switch into and manage any business.             |
| **Business Owner** | Owns one business: team, services, bookings, branding and settings.              |
| **Admin**          | Manages the team, services, customers, bookings and business settings.           |
| **Enhanced**       | Views, creates and edits all bookings and customers. Manages their own schedule. |
| **Standard**       | Works with their own bookings and schedule, and can view and add customers.      |
| **No Access**      | Cannot sign in. Their calendar is managed by the people above them.              |

## Ground rules that keep data safe

- Nobody can act on someone with the same or a higher role.
- Every role except Platform Owner is locked to its own business and never sees another one.
- The business a change applies to is always taken from the affected member's record, never from the request.

## Personal preferences

Each team member chooses their own notification mode, notification sound and appointment reminders, and gets a personal booking link to share with customers.
