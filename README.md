<div align="center">

<a href="#-quick-start"><img src=".github/assets/banner.png" alt="Pikslots: the open scheduling platform for businesses that run on appointments" width="100%" /></a>

<br/>

<p>
Online booking, team calendars, services & classes, branding and notifications.<br/>
Multi-tenant from day one, type-safe end to end.
</p>

<p>
  <a href="https://pikslots.com"><b>Website</b></a> ·
  <a href="https://docs.pikslots.com"><b>Documentation</b></a> ·
  <a href="#-quick-start"><b>Quick Start</b></a> ·
  <a href="https://docs.pikslots.com/docs/architecture/overview"><b>Architecture</b></a> ·
  <a href="https://docs.pikslots.com/reference"><b>API Reference</b></a> ·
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
  <a href="https://github.com/Pikslots/pikslots/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Pikslots/pikslots/actions/workflows/ci.yml/badge.svg" /></a>
  <br/>
  <a href="https://github.com/Pikslots/pikslots/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Pikslots/pikslots?label=release" /></a>
  <a href="https://hub.docker.com/r/pikslots/pikslots-api"><img alt="Docker Hub" src="https://img.shields.io/docker/v/pikslots/pikslots-api?sort=semver&label=Docker%20Hub&logo=docker&logoColor=white" /></a>
  <a href="https://github.com/Pikslots/pikslots/pkgs/container/pikslots-api"><img alt="GHCR" src="https://img.shields.io/badge/GHCR-pikslots--api-2496ED?logo=github" /></a>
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
<td align="center"><sub><b>Sign in</b>: cookie sessions and password reset</sub></td>
</tr>
</table>

---

## ✨ Features

- **Booking.** Public booking pages per business and per team member, services and service groups, free-slot calculation, and a team calendar with month, week and list views.
- **Schedules.** Working hours, weekly breaks and time off per team member.
- **Customers.** Profiles, search, booking history and CSV export.
- **Team.** Email invitations, six roles from Platform Owner to No Access, suspension, and per-member notification preferences.
- **Business settings.** Branding, location, hours, links, booking policies, contact fields and label overrides.
- **Notifications.** Real-time in-app notifications over WebSockets, booking emails and appointment reminders.

See [pikslots.com](https://pikslots.com) for the product tour, [Roles and permissions](https://docs.pikslots.com/docs/architecture/roles-and-permissions) for who can do what, and [Known limitations](https://docs.pikslots.com/docs/reference/known-limitations) for what isn't finished yet.

---

## 🚀 Quick Start

Run pikslots from the published images. All you need is [Docker](https://www.docker.com/) with Compose:

```bash
curl -fsSL https://github.com/Pikslots/pikslots/releases/latest/download/pikslots-selfhost.tar.gz | tar -xz
cd pikslots
docker compose up -d
```

Open [http://localhost:8080](http://localhost:8080) and create the first account with the onboarding key from `docker compose logs api | grep -A4 "not set up"`. To put it on your own domain with HTTPS, email and backups, follow **[Self-hosting](https://docs.pikslots.com/docs/self-hosting/overview)**.

---

## 🛠️ Development

To work on pikslots itself, run it from source.

**Prerequisites:** [Bun](https://bun.sh) `1.3.x`, [Node.js](https://nodejs.org) `22.x` and [Docker](https://www.docker.com/).

> Node.js is required even though Bun is the package manager. The API's Nest CLI runs on `node`. Without Node.js installed, `bun run` runs the CLI inside Bun instead. The build then leaves `src/...` imports unrewritten, and the API fails to boot with `Nest can't resolve dependencies of …`. See [Quick start](https://docs.pikslots.com/docs/get-started/quick-start) for details.

```bash
# 1. Clone and install
git clone https://github.com/Pikslots/pikslots.git
cd pikslots
bun install

# 2. Configure the environment
cp .env.example .env

# 3. Start Postgres, Redis and Mailpit
bun run docker:up

# 4. Start the API and the dashboard (migrations run when the API boots)
bun run dev
```

Then open:

| Service                 | URL                                                      |
| ----------------------- | -------------------------------------------------------- |
| 🖥️ Dashboard (UI)       | [http://localhost:5173](http://localhost:5173)           |
| ⚡ API                  | [http://localhost:3000](http://localhost:3000)           |
| 📖 API Docs             | [http://localhost:3000/api](http://localhost:3000/api)   |
| 📬 Mailpit (dev inbox)  | [http://localhost:8025](http://localhost:8025)           |

On a fresh database the login screen takes you to onboarding, where you create the platform owner and the first business.

> [!TIP]
> The full **[Quick start](https://docs.pikslots.com/docs/get-started/quick-start)** covers seeding demo data and image uploads. See also **[Configuration](https://docs.pikslots.com/docs/get-started/configuration)** for every environment variable and **[Commands](https://docs.pikslots.com/docs/get-started/commands)** for the scripts.

---

## 🏗️ Architecture

Pikslots is a TypeScript monorepo (Nx + Bun workspaces) that follows **Clean Architecture**. Business rules live in a framework-free `domain` package, the API and UI are delivery layers around it, and `shared` holds the Zod contracts both sides use.

| Package                                  | Description                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| [`packages/api`](packages/api)           | NestJS REST API on PostgreSQL (Kysely), Redis, BullMQ and Socket.IO                  |
| [`packages/ui`](packages/ui)             | SvelteKit static app: the business dashboard and the public booking pages            |
| [`packages/domain`](packages/domain)     | Pure TypeScript entities, use cases and repository interfaces, with no framework     |
| [`packages/shared`](packages/shared)     | Zod schemas and types for API contracts, shared by `api` and `ui`                    |
| [`packages/datetime`](packages/datetime) | Date, time and timezone utilities for slot calculation                               |
| [`packages/docs`](packages/docs)         | The documentation site at [docs.pikslots.com](https://docs.pikslots.com)                                   |
| [`packages/site`](packages/site)         | The marketing site at [pikslots.com](https://pikslots.com)                           |

The [architecture overview](https://docs.pikslots.com/docs/architecture/overview) has the diagrams and the reasoning behind the design, and the [API reference](https://docs.pikslots.com/reference) lists every endpoint.

---

## 🤝 Contributing

Contributions are welcome, whether they are bug reports, feature ideas, docs, or code.

1. Fork the repo and create a branch: `git checkout -b feature/my-feature`
2. Make your changes, following the existing architecture (see [Adding a feature](https://docs.pikslots.com/docs/guides/adding-a-feature))
3. Run `bun run all` and make sure format, lint and tests pass
4. Open a pull request against `main`

The [contributing guide](https://docs.pikslots.com/docs/guides/contributing) has the details.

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
