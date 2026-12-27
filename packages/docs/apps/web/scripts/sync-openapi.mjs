#!/usr/bin/env node
/**
 * Refreshes contents/openapi/pikslots.json, the snapshot the API reference is built from.
 *
 *   bun run openapi:sync                      # from a running API at http://localhost:3000
 *   API_URL=https://api.example.com bun run openapi:sync
 *   bun run openapi:sync --from ./spec.json   # from a file
 *
 * The API serves its OpenAPI document at /api-json when ENABLE_API_DOCS=true.
 * This script tidies that document for publication:
 *
 *   - describes the real authentication (the `jid` session cookie) instead of the
 *     bearer scheme the Swagger builder declares, and marks the public routes
 *   - gives operations short, stable ids, which become their URLs in the reference
 *   - names, describes and orders the tags, and fills in the few missing summaries
 */
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const output = path.join(root, "contents/openapi/pikslots.json")

/** Tags in sidebar order. `from` is the name the API uses when it differs. */
const TAGS = [
  { name: "Users", description: "Sign-in, the signed-in user's profile, team members, invitations, password reset and availability." },
  { name: "Sessions", description: "The sessions behind the `jid` cookie: the current one, a member's active devices, and sign-out of a single device." },
  { name: "Businesses", description: "Tenants and their settings: brand, booking page, policies, hours, links and notification rules." },
  { name: "Onboarding", description: "The first-run setup of a new install, opened with the onboarding key the API prints when it starts." },
  { name: "Services", description: "The appointments a business offers." },
  { name: "Service Groups", description: "Named groups of services, shown as sections on the booking page." },
  { name: "Service Group Assignments", description: "Which services belong to which groups." },
  { name: "Service User Assignments", description: "Which team members perform which services." },
  { name: "Classes", description: "Group sessions with a fixed number of seats." },
  { name: "Class Groups", description: "Named groups of classes." },
  { name: "Class Group Assignments", description: "Which classes belong to which groups." },
  { name: "Class Sessions", description: "Scheduled runs of a class, with a provider, a start time and a guest list." },
  { name: "Customers", description: "The people who book: profiles, search, and CSV export and import." },
  { name: "Bookings", description: "Appointments created by the team from the dashboard." },
  { name: "Public Booking", from: "PublicBookingPage", description: "What the public booking page reads and writes. No session required." },
  { name: "Reviews", description: "Customer reviews of bookings: the list, publishing, replies and review requests." },
  { name: "Public Reviews", from: "PublicReviews", description: "Published reviews on the booking page, and the form a review email links to. No session required." },
  { name: "Breaks", description: "Recurring weekly breaks inside a team member's working hours." },
  { name: "Time Off", from: "TimeOff", description: "One-off or recurring periods when a team member can't be booked." },
  { name: "Notifications", description: "The signed-in user's in-app notifications." },
  { name: "Audit Log", from: "AuditLog", description: "The activity feed of a business." },
  { name: "File Uploads", from: "S3 Storage", description: "Presigned URLs for uploading images straight to S3-compatible storage." },
  { name: "Health", description: "Liveness check for load balancers and uptime monitors." },
]

/** Summaries for the operations the API leaves untitled, keyed by "METHOD path". */
const SUMMARIES = {
  "GET /health": "Check that the API is up",
  "POST /users/invite/request-otp": "Email a one-time code to an invited user",
  "POST /users/invite/accept": "Accept an invitation and set a password",
  "POST /users/{userId}/invite/resend": "Send an invited user a fresh invite link",
  "POST /users/available-dates/{userId}": "Get the dates a user can be booked on",
  "GET /onboarding/status": "Check whether onboarding is complete",
}

/** Routes the session middleware lets through without a cookie (see session.verifcation.middleware.ts). */
const PUBLIC_ROUTES = [
  /^\/users\/login$/,
  /^\/users\/invite\/request-otp$/,
  /^\/users\/invite\/accept$/,
  /^\/users\/password\/(forgot|verify-otp|reset)$/,
  /^\/users\/free-slots\//,
  /^\/users\/available-dates\//,
  /^\/public-booking-page\/[^/]+\/booking-details$/,
  /^\/public-booking\/register$/,
  /^\/public-booking-page\/[^/]+\/classes\/[^/]+$/,
  /^\/public-booking\/class-sessions\/register$/,
  /^\/public-booking-page\/[^/]+\/reviews(\/request-link)?$/,
  /^\/public-reviews\/[^/]+$/,
  /^\/onboarding\/(complete|status|verify-key)$/,
  /^\/health$/,
]

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"]

function kebab(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
}

async function load() {
  const from = process.argv.indexOf("--from")
  if (from !== -1) {
    const file = process.argv[from + 1]
    if (!file) throw new Error("--from needs a file path")
    return JSON.parse(await readFile(path.resolve(file), "utf8"))
  }
  const url = `${(process.env.API_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/api-json`
  const response = await fetch(url).catch((cause) => {
    throw new Error(`Could not reach ${url}. Start the API with ENABLE_API_DOCS=true, or pass --from <file>.`, { cause })
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}. Is ENABLE_API_DOCS=true?`)
  return response.json()
}

function tidy(spec) {
  const rename = new Map(TAGS.map((tag) => [tag.from ?? tag.name, tag.name]))
  const usedIds = new Set()
  let operations = 0

  for (const [route, item] of Object.entries(spec.paths)) {
    const isPublic = PUBLIC_ROUTES.some((pattern) => pattern.test(route))
    for (const method of METHODS) {
      const operation = item[method]
      if (!operation) continue
      operations += 1

      const original = operation.tags?.[0] ?? "Other"
      const tag = rename.get(original)
      if (tag === undefined) throw new Error(`Unknown tag "${original}" on ${method.toUpperCase()} ${route}: add it to TAGS.`)
      operation.tags = [tag]

      // "UserController_loginUser" → "users-login-user"
      const handler = String(operation.operationId ?? `${method}-${route}`).replace(/^.*Controller_/, "")
      let id = `${kebab(tag)}-${kebab(handler)}`
      if (usedIds.has(id)) id = `${id}-${method}`
      usedIds.add(id)
      operation.operationId = id

      operation.summary ??= SUMMARIES[`${method.toUpperCase()} ${route}`]
      if (!operation.summary) throw new Error(`No summary for ${method.toUpperCase()} ${route}: add one to SUMMARIES.`)

      operation.security = isPublic ? [] : [{ session: [] }]
    }
  }

  spec.info = {
    title: "Pikslots API",
    version: spec.info?.version ?? "1.0",
    description: [
      "The REST API behind the Pikslots dashboard and public booking pages.",
      "",
      "Every response is wrapped in the same envelope: `{ data, statusCode, timestamp }` on success and `{ message, statusCode, timestamp }` on failure.",
      "",
      "Requests are authenticated with the `jid` session cookie that `POST /users/login` sets. Send requests with credentials (`withCredentials: true` in Axios, `credentials: \"include\"` in `fetch`). Endpoints marked as public need no cookie.",
    ].join("\n"),
    license: { name: "MIT", url: "https://opensource.org/licenses/MIT" },
  }
  spec.servers = [{ url: "http://localhost:3000", description: "Local development" }]
  spec.tags = TAGS.map(({ name, description }) => ({ name, description }))
  spec.security = [{ session: [] }]
  spec.components ??= {}
  spec.components.securitySchemes = {
    session: {
      type: "apiKey",
      in: "cookie",
      name: "jid",
      description: "Session id, set as an httpOnly cookie by `POST /users/login`. Valid for 7 days.",
    },
  }

  return { spec, operations }
}

const { spec, operations } = tidy(await load())
await writeFile(output, `${JSON.stringify(spec, null, 2)}\n`)
console.log(`Wrote ${path.relative(process.cwd(), output)}: ${operations} operations, ${Object.keys(spec.components.schemas ?? {}).length} schemas.`)
