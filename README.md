<div align="center">

<a href="#-quick-start"><img src=".github/assets/banner.png" alt="Pikslots: the open scheduling platform for businesses that run on appointments" width="100%" /></a>

<br/>

<p>
Online booking, team calendars, services & classes, branding and notifications.<br/>
Multi-tenant from day one, type-safe end to end.
</p>

<p>
  <a href="#-quick-start"><b>Quick Start</b></a> ·
  <a href="docs/README.md"><b>Documentation</b></a> ·
  <a href="docs/architecture.md"><b>Architecture</b></a> ·
  <a href="docs/api-endpoints.md"><b>API Reference</b></a> ·
  <a href="#-contributing"><b>Contributing</b></a>
</p>

<p>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" />
  <img alt="NestJS" src="https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white" />
  <img alt="SvelteKit" src="https://img.shields.io/badge/SvelteKit-FF3E00?logo=svelte&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white" />
  <img alt="Bun" src="https://img.shields.io/badge/Bun-1.3-000000?logo=bun&logoColor=white" />
  <img alt="Nx" src="https://img.shields.io/badge/Nx-22-143055?logo=nx&logoColor=white" />
  <a href="https://github.com/AfaqJaved/pikslots/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AfaqJaved/pikslots/actions/workflows/ci.yml/badge.svg" /></a>
</p>

</div>

---

## 👋 Introduction

**Pikslots is a multi-tenant SaaS platform for appointment booking and scheduling.** Salons, clinics, fitness studios, tutors, consultants, and any other business that sells its time can put a branded booking page online, manage the team's calendar, and decide exactly how customers book: lead times, cancellation rules, required fields, and more.

Every business gets its own workspace and its own booking page at `{slug}.yourdomain.com`. Owners and staff run everything from one dashboard at `app.yourdomain.com`.

- **Built for businesses.** Services, classes, staff schedules, breaks, time off, and customers live in one place.
- **Built for customers.** A fast, branded booking flow that works on any device, with no account required unless the business asks for one.
- **Built for developers.** A clean-architecture TypeScript monorepo with a framework-free domain layer, type-safe SQL, and Zod contracts shared between API and UI.

---

## 📸 A Look Inside

<table>
<tr>
<td width="50%"><img src=".github/assets/screenshot-home.png" alt="Pikslots dashboard home in light mode" /></td>
<td width="50%"><img src=".github/assets/screenshot-home-dark.png" alt="Pikslots dashboard home in dark mode" /></td>
</tr>
<tr>
<td align="center"><sub><b>Dashboard</b>: today at a glance, bookings by day, and what's up next</sub></td>
<td align="center"><sub><b>Dark mode</b>: every screen, light, dark, or matching the system</sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/assets/screenshot-bookings.png" alt="Pikslots team booking calendar" /></td>
<td width="50%"><img src=".github/assets/screenshot-login.png" alt="Pikslots sign-in screen" /></td>
</tr>
<tr>
<td align="center"><sub><b>Team calendar</b>: month, week and list views across every staff member</sub></td>
<td align="center"><sub><b>Sign in</b>: JWT auth with refresh tokens and password reset</sub></td>
</tr>
</table>

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🗓️ Booking & Scheduling
- Public, per-tenant booking pages
- Services, service groups, classes and class groups
- Staff assignment per service, chosen by the customer or by the business
- Multi-service bookings and rescheduling controls
- Working hours, breaks, and time off per team member
- Day, week and list calendar views

</td>
<td width="50%" valign="top">

### ⚙️ Booking Policies
- Lead time and scheduling-window rules
- Cancellation policies
- Optional customer login before booking
- Standard and custom contact fields, each optional or required
- Language, 12/24h clock, week start, label overrides
- Terms & conditions and a post-booking redirect

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎨 Branding
- Logo and banner uploads (S3-compatible storage)
- Color themes and button shapes
- Light, dark or system mode
- Show or hide Pikslots branding

</td>
<td width="50%" valign="top">

### 👥 Teams & Roles
- Invite team members by email
- Six roles: Platform Owner, Business Owner, Admin, Enhanced, Standard, No Access
- Role-based guards on every API endpoint ([see the permission matrix](#-roles--permissions))
- Per-member notification, reminder, and sound preferences

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔔 Notifications
- Real-time in-app notifications over WebSockets (Socket.IO with a Redis adapter)
- Transactional email through background jobs (BullMQ)
- Booking alerts for the team and confirmations for customers

</td>
<td width="50%" valign="top">

### 🛡️ Platform
- JWT auth with access and refresh tokens, plus password reset
- Guided onboarding for new businesses
- Subscription tiers (free, starter, pro, enterprise) with a 14-day trial
- Audit logs, soft deletes, and full audit fields
- OpenAPI docs served with a Scalar UI

</td>
</tr>
</table>

---

## 🔐 Roles & Permissions

Every team member has exactly one role. Roles form a strict ladder, and a member can only manage people **below** them on it:

<p align="center">
  <b>👑 Platform Owner</b> &nbsp;➜&nbsp; <b>🏢 Business Owner</b> &nbsp;➜&nbsp; <b>🛡️ Admin</b> &nbsp;➜&nbsp; <b>⭐ Enhanced</b> &nbsp;➜&nbsp; <b>👤 Standard</b> &nbsp;➜&nbsp; <b>🚫 No Access</b>
</p>

<table>
  <thead>
    <tr>
      <th align="left">Permission</th>
      <th align="center">👑<br/>Platform<br/>Owner</th>
      <th align="center">🏢<br/>Business<br/>Owner</th>
      <th align="center">🛡️<br/>Admin</th>
      <th align="center">⭐<br/>Enhanced</th>
      <th align="center">👤<br/>Standard</th>
      <th align="center">🚫<br/>No Access</th>
    </tr>
  </thead>
  <tbody>
    <tr><td colspan="7"><b>🌍 Scope</b></td></tr>
    <tr><td><b>Businesses they can work in</b></td><td align="center"><b>All businesses</b></td><td align="center">Own business</td><td align="center">Own business</td><td align="center">Own business</td><td align="center">Own business</td><td align="center">Own business</td></tr>
    <tr><td colspan="7"><b>🧑‍💼 Team &amp; Users</b></td></tr>
    <tr><td>View the team list</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td></tr>
    <tr><td>Invite team members</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>Edit profile, avatar &amp; working hours</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">No</td></tr>
    <tr><td>Change a member's role <sup>1</sup></td><td align="center">Lower roles only</td><td align="center">Lower roles only</td><td align="center">Lower roles only</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>Suspend, unsuspend &amp; delete members</td><td align="center">Lower roles only</td><td align="center">Lower roles only</td><td align="center">Lower roles only</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>View a member's active sessions</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>Switch between businesses</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td colspan="7"><b>🗓️ Schedules</b></td></tr>
    <tr><td>Create, edit &amp; delete breaks</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">No</td></tr>
    <tr><td>Create, edit &amp; delete time off</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">No</td></tr>
    <tr><td>Assign services to members</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">Self + lower roles</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td colspan="7"><b>💈 Services &amp; Classes</b> <sub>(incl. service groups and class groups)</sub></td></tr>
    <tr><td>View</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td></tr>
    <tr><td>Create, edit &amp; delete</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td colspan="7"><b>🧑‍🤝‍🧑 Customers</b></td></tr>
    <tr><td>View, add &amp; edit</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td></tr>
    <tr><td>Delete</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td colspan="7"><b>📅 Bookings</b></td></tr>
    <tr><td>View, create &amp; edit</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Own only</td><td align="center">No</td></tr>
    <tr><td>Delete</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td colspan="7"><b>🏢 Business &amp; Settings</b></td></tr>
    <tr><td>Register new businesses &amp; list all businesses</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>View business details</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td></tr>
    <tr><td>Branding, booking setup, hours, links &amp; notification settings</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>View audit logs</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">Yes</td><td align="center">No</td><td align="center">No</td><td align="center">No</td></tr>
    <tr><td>Own notifications &amp; preferences</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">Own only</td><td align="center">No</td></tr>
  </tbody>
</table>

<table>
<tr>
<td valign="top">

**Legend**

| Term                   | Meaning                                                 |
| ---------------------- | ------------------------------------------------------- |
| **Yes**                | Allowed for everyone in their scope                     |
| **Self + lower roles** | Themselves and any role below them                      |
| **Lower roles only**   | Roles below them, never themselves                      |
| **Own only**           | Only their own records                                  |
| **No**                 | Not allowed                                             |
| **All businesses**     | Can switch into and manage any business on the platform |
| **Own business**       | Locked to the business they belong to                   |

</td>
<td valign="top">

**Ground rules**

- The **Platform Owner** runs the whole platform: they can switch into any business and manage it. Every other role is locked to **their own business** and never sees another one.
- Nobody can act on someone with the **same or a higher** role. A Business Owner can never edit, suspend or reschedule a Platform Owner, even after the Platform Owner switches into their business.
- The business a change applies to is always taken from the **affected member's record**, never from the request.
- **No Access** members cannot sign in. Their calendar is managed by the people above them.

</td>
</tr>
</table>

<sub><sup>1</sup> The new role must also be one the editor is allowed to invite. Profile edits currently accept <b>Enhanced</b> or <b>Standard</b> as the new role.</sub>

---

## 🚀 Quick Start

**Prerequisites:** [Bun](https://bun.sh) `1.3.x` and [Docker](https://www.docker.com/).

```bash
# 1. Clone and install
git clone https://github.com/AfaqJaved/pikslots.git
cd pikslots
bun install

# 2. Configure the environment
cp .env.example .env

# 3. Start Postgres, Redis and Mailpit
bun run docker:up

# 4. Run database migrations
bunx nx run api:migration:latest

# 5. Start everything in dev mode
bun run dev
```

Then open:

| Service                 | URL                                                      |
| ----------------------- | -------------------------------------------------------- |
| 🖥️ Dashboard (UI)       | [http://localhost:5173](http://localhost:5173)           |
| ⚡ API                  | [http://localhost:3000](http://localhost:3000)           |
| 📖 API Docs (Scalar)    | [http://localhost:3000/api](http://localhost:3000/api)   |
| 📬 Mailpit (dev inbox)  | [http://localhost:8025](http://localhost:8025)           |

> [!TIP]
> To seed a platform owner and a demo business, and for the full list of environment variables, see **[DEVELOPMENT.md](DEVELOPMENT.md)**.

---

## 🏗️ Architecture

Pikslots follows **Clean Architecture**. Business rules live in a framework-free `domain` package, the API and UI are delivery layers around it, and `shared` holds the Zod contracts both sides use.

```mermaid
flowchart LR
    subgraph Clients
        C[Customer<br/><i>slug.domain.com</i>]
        B[Business team<br/><i>app.domain.com</i>]
    end

    subgraph UI["packages/ui — SvelteKit"]
        UIApp[Dashboard + Booking pages]
    end

    subgraph API["packages/api — NestJS"]
        Ctrl[Controllers & Guards]
        WS[Realtime Gateway]
        Jobs[BullMQ Workers]
    end

    subgraph Core
        Domain["packages/domain<br/>Entities · Use cases · Repos"]
        Shared["packages/shared<br/>Zod schemas · Types"]
        DT["packages/datetime<br/>Timezone-safe helpers"]
    end

    C --> UIApp
    B --> UIApp
    UIApp -- REST / Axios --> Ctrl
    UIApp -- Socket.IO --> WS
    Ctrl --> Domain
    Jobs --> Domain
    Domain --> PG[(PostgreSQL)]
    Jobs --> R[(Redis)]
    WS --> R
    Jobs --> M[SMTP]
    Ctrl --> S3[(S3 Storage)]
    UIApp -.-> Shared
    Ctrl -.-> Shared
```

### 📦 Packages

| Package                                  | Description                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`packages/api`](packages/api)           | NestJS REST API, organized by feature module (booking, business, service, class, customer, …)      |
| [`packages/ui`](packages/ui)             | SvelteKit static app holding the business dashboard and public booking pages                       |
| [`packages/domain`](packages/domain)     | Pure TypeScript entities, use cases, repository interfaces and domain events, with no framework    |
| [`packages/shared`](packages/shared)     | Zod schemas and types for API contracts, shared by `api` and `ui`                                  |
| [`packages/datetime`](packages/datetime) | Date, time and timezone utilities for slot calculation                                             |

### 🧩 Design principles

- **Use-case driven.** Each business operation is a single, isolated use-case class.
- **Repository pattern.** Data access sits behind interfaces, implemented with [Kysely](https://kysely.dev) for type-safe SQL.
- **Validate at the edges.** Zod schemas guard every boundary, so types flow from database to UI.
- **Multi-tenant by design.** Tenants are resolved by subdomain, and every query is scoped to a business.

---

## 🧰 Tech Stack

<table>
<tr><th>Backend</th><th>Frontend</th><th>Infrastructure</th></tr>
<tr>
<td valign="top">

- NestJS 11
- PostgreSQL + Kysely
- Redis + BullMQ
- Socket.IO
- JWT + bcrypt
- Nodemailer
- AWS S3 SDK
- Swagger / Scalar

</td>
<td valign="top">

- SvelteKit (static)
- Tailwind CSS v4
- shadcn-svelte + Bits UI
- TanStack Svelte Query
- Superforms + Zod
- FullCalendar
- Layerchart
- dnd-kit-svelte

</td>
<td valign="top">

- Nx 22 monorepo
- Bun workspaces
- Docker Compose
- RustFS (S3-compatible)
- Mailpit
- GitHub Actions CI
- Jest · Vitest · Playwright
- ESLint · Prettier · Husky

</td>
</tr>
</table>

---

## 🛠️ Useful Commands

```bash
bun run dev            # Run all packages with hot reload
bun run build          # Build all packages
bun run lint           # Lint everything
bun run format         # Format everything
bun run test           # Unit tests
bun run test-e2e       # End-to-end tests
bun run all            # format → lint → test → e2e

bun run docker:up      # Start Postgres, Redis, Mailpit
bun run docker:down    # Stop them

bunx nx run api:migration:create   # New migration
bunx nx run api:migration:latest   # Apply pending migrations
bunx nx run api:migration:down     # Roll back the last migration
```

---

## 📚 Documentation

| Guide                                                 | What's inside                                   |
| ----------------------------------------------------- | ----------------------------------------------- |
| [Getting Started](docs/guides/getting-started.md)     | Local setup, prerequisites, installation        |
| [Architecture](docs/architecture.md)                  | Diagrams, patterns and design decisions         |
| [Backend Guide](docs/guides/backend-guide.md)         | API modules, auth, database access              |
| [Frontend Guide](docs/guides/frontend-guide.md)       | Routing, state, data fetching                   |
| [Adding a Feature](docs/guides/adding-a-feature.md)   | Walkthrough from domain to UI                   |
| [API Endpoints](docs/api-endpoints.md)                | REST endpoint reference                         |
| [Database Schema](docs/database-schema.md)            | Tables, columns, relationships, migrations      |

---

## 🤝 Contributing

Contributions are welcome, whether they are bug reports, feature ideas, docs, or code.

1. Fork the repo and create a branch: `git checkout -b feature/my-feature`
2. Make your changes, following the existing architecture (see [Adding a Feature](docs/guides/adding-a-feature.md))
3. Run `bun run all` and make sure format, lint and tests pass
4. Open a pull request against `main`

CI runs the format check, lint, unit tests and end-to-end tests on every pull request.

---

## 📄 License

Pikslots is released under the [MIT License](https://opensource.org/licenses/MIT).

<div align="center">
<br/>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.png" />
  <img src=".github/assets/logo-light.png" alt="Pikslots" height="44" />
</picture>
<br/>
<sub>Built with ☕ and TypeScript by <a href="https://github.com/AfaqJaved">Afaq Javed</a> and contributors.</sub>
</div>
