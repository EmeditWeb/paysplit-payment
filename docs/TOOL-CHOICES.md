# Tool choices

Every language, framework, platform and sandbox used in PaySplit, and why. Updated at the end of each milestone.
Constraint from the brief: **free tiers only**, real sandbox integrations (not mocks), and no real money.

Status key: ✅ in use · 🟡 chosen, being wired in · 🔁 replaced (with reason)

---

## Language: TypeScript, end to end ✅

One language across web, admin, API and shared business logic. The biggest win is **shared schemas**: the same Zod
schema validates a form in the browser, validates the request at the API edge, and generates the OpenAPI spec.
So the UI, the API and the docs can't drift apart.

**Considered: Go for the API.** Go has excellent concurrency and a small runtime. We chose not to use it here because:

- On Vercel each request runs as a short-lived serverless function, so Go's long-running concurrency model gives little advantage.
- PaySplit's work per salary is small and I/O-bound (a handful of database writes and provider calls). Retries and
  fan-out are handled by the database and safe retries, not by in-process goroutines.
- A second language would lose the shared schemas above and slow a 7-day build.

Revisit if a single long-running service needs high-throughput processing (e.g. bulk payroll for employers).

## API framework: Hono ✅

- Small and fast; runs natively on Vercel functions.
- `@hono/zod-openapi` generates the OpenAPI spec from the same Zod schemas used for validation, which keeps
  "every error code is listed in the spec" true by construction.
- **Considered:** Express (most familiar, but OpenAPI and typing are added through extra libraries); Next.js API routes
  (ties the API to the web app, but the admin and mobile apps need a standalone API).

## Web and admin: Next.js 16 (App Router) + Tailwind CSS 4 ✅

- Server rendering for fast first loads, file-based routing, first-class Vercel support, Clerk integration.
- Two separate apps (customer and admin) because the PRD requires the admin dashboard to be separate and
  inaccessible to customer accounts.
- **UI:** Tailwind CSS with the Figma design tokens, and our own components in `packages/ui` built on plain HTML elements
  (`dialog`, `label`, `fieldset`), which are accessible without a library. Icons are exported from the Figma file.
- **Data:** pages load on the server and reload when a realtime event arrives, never on a timer.
- **Forms:** plain HTML forms. The API checks every field with the shared Zod schemas and the form shows its answers.
- 🔁 The plan had shadcn/ui, iconsax-react, TanStack Query and React Hook Form. None turned out to be needed, so none is installed.

## Monorepo: pnpm + Turborepo ✅

Web, admin, API and shared packages in one repo with cached builds and one CI pipeline. Shared packages keep
business logic (`domain`), database schema (`db`) and API contracts (`contracts`) in one place.

## Database: Neon Postgres + Drizzle ORM 🟡

- **Postgres** because money needs real transactions, row locks, unique constraints and check constraints
  (e.g. "every ledger entry sums to zero").
- **Neon** for its free serverless Postgres and **database branching**: each test run and preview deploy gets its own
  disposable copy of the database.
- **Drizzle** because it stays close to SQL, is fully typed, has plain SQL migrations, and works with Neon's driver,
  which supports interactive transactions.

## File storage: Vercel Blob ✅

Profile photos are files, so they live in object storage, not in Postgres: storing bytes in the database bloats
backups and sends every image load through the database. **Vercel Blob** is S3-style storage already on our
hosting account, served from a CDN, with no extra credentials to manage. Neon keeps a `files` row per upload
(URL, sizes before and after compression, dimensions, checksum).

Photos are compressed twice. The browser scales them to 1024px first, which keeps uploads small on mobile data and
under Vercel's 4.5 MB request limit. The API then uses **sharp** to make a 512px WebP with metadata (including GPS)
stripped, typically 10 to 40 KB. The file name is a content hash, so a URL never changes meaning and is cached for a
year. KYC documents will get a separate **private** store with short-lived signed links in M2.

## Authentication: Clerk 🟡

Email and password, email verification codes, password reset, session management and device lists out of the box.
These are security-critical, and building them by hand is where bugs hide. Admins are marked with a role in Clerk
metadata and checked on the server for every admin route.

**Two-factor is our own.** Clerk's costs money on a live plan and only guards its own screens. Ours is the standard
authenticator code (RFC 6238, about 60 lines on Node's crypto), checked by the API on every request. The QR code is drawn in the
browser with **uqr** (small, no dependencies), so the key is never sent to an image service.
**Trade-off:** there is no self-service way back for someone who loses both the phone and the backup codes.

## KYC: Dojah (sandbox) 🟡

Nigerian provider covering **BVN and NIN lookup plus liveness** in one sandbox, as the brief requires for Nigerian candidates.
PaySplit uses Dojah's APIs (lookup, `/ml/liveness`, BVN/NIN face match) behind its own face check screen rather than
the hosted widget, so the server issues the random instructions and checks every frame itself.
**Sandbox limit:** fixed test people and canned face results, so real faces only pass with live keys.
Sits behind a `VerificationProvider` interface with a region router, so an international provider can be added as one adapter.
**Alternatives:** Smile ID, Prembly (Nigeria); Didit, Persona, Stripe Identity (international).

## Face reading: Face++ 🟡

Dojah's sandbox returns the same canned face result for every picture, so it can't tell whether a member followed an
instruction. Face++ reads each frame on the server in one request: number of faces, a smile score with its own
threshold, and how open the mouth is. It runs behind a `FaceReader` port, so it can be swapped without touching the KYC flow.
Free key, no card. One face check uses 3 requests. The free key allows only a few requests at a time, so a busy answer
is retried a few times before the member is told to try again.

**Why it replaced Luxand (2026-12-12):** Luxand worked well, but its free trial ended and every request was refused,
although the dashboard still showed free calls left. Its paid plans start at $5 a month.

**Trade-off:** we had set Face++ aside over privacy, because face pictures go to a company in China. PaySplit doesn't
store the pictures, and in test mode they are test faces. Before real members, this should move to a provider with a
data processing agreement that suits Nigerian data protection law.

**Alternatives:** Luxand (trial ended), Amazon Rekognition (needs a card), Rosto.io (smile and mouth points, 1,000 a
month free), MediaPipe (runs only in the browser, where a result can be faked).

## Payments: Flutterwave (test mode) 🟡

Covers every money feature we need in one Nigerian sandbox: **permanent virtual accounts** (the salary account),
pay-in webhooks, bank list and **account-name lookup**, **transfers with our own reference** (for idempotency),
transfer webhooks, and transfer lookup (for reconciliation). Sits behind a `PaymentProvider` interface.

**Why not Paystack**, the original pick: the M0 spike showed Paystack test mode won't issue dedicated virtual accounts
to this business ("Dedicated NUBAN is not available"), and the salary account is the product. Flutterwave created
both permanent and temporary virtual accounts in test mode. One provider for pay-ins and payouts also means one set of
webhooks and one reconciliation.

**Paystack came back for one job:** looking up the name on a bank account. Its Resolve Account Number is free and finds
real accounts in test mode (3 a day), while Flutterwave's sandbox only knows its own test accounts. Money still moves
through Flutterwave only.

**Cards:** Flutterwave's virtual card API answers "You cannot create cards at this time" for this test account, in both
NGN and USD. Members get a labelled test card from our own `CardProvider` adapter until an issuer is available.

**Known constraint:** Flutterwave only accepts transfer calls from whitelisted IP addresses. Vercel functions have no
fixed outgoing IP, so payouts from production need one. Vercel's static IPs cost $100 a month per project, and
Fixie's free plan led to a card form. **Choice:** one datacenter proxy from [Webshare](https://www.webshare.io/pricing)'s free plan
(1 GB a month, no card), set as `PAYOUT_PROXY`. Only transfer calls go through it. The connection is encrypted to Flutterwave,
so the proxy sees neither the key nor the payout. If it is down, the payout stays pending and is sent later; it never goes out
another way. **Trade-off:** other Webshare customers share the address, so the address list protects less than usual and the
secret key matters more. Real money needs an address of our own, which is a change of one setting.

## Background jobs: Vercel Cron

One daily call to `/v1/jobs/daily-check`. The plan had Inngest, for steps that survive a crash. That turned out not to be
needed: the credit and split are one database transaction, and every payout is claimed once and safe to repeat, so a webhook,
the daily check or the member's next visit can finish whatever stopped. **Trade-off:** a payout that gets no answer is
retried on the next visit or the next day, not within minutes.

**After the answer:** `waitUntil` from `@vercel/functions` lets bank transfers and notifications go on after a request is
answered, so the member doesn't wait for them. If it is cut off, the same safety net finishes the work.

## Realtime: Ably ✅

Project rule: **no client-side polling.** Neon has no built-in realtime, so after each committed change the API publishes
an event to Ably. Each member gets an hour-long token that can only listen, and only to their own channel. Messages say
"something changed" and carry no data. The browser's built-in EventSource does the listening, so no Ably library is shipped.
**Considered:** Pusher (similar; Ably's capability-scoped tokens fit per-user channels better), Supabase Realtime and
Convex (both require moving off Neon), server-sent events from Vercel functions (connections time out on serverless).

## Email: ZeptoMail SMTP, through Talent Nation's account ✅

Clerk sends the sign-up and security codes. PaySplit's own emails go through [ZeptoMail](https://www.zoho.com/zeptomail/)
(Zoho's service for app email), with the SMTP login Talent Nation gave candidates, sent by
[Nodemailer](https://nodemailer.com/). The talentnation.ai domain is verified with ZeptoMail and its DMARC policy rejects
unauthenticated mail, so these emails pass authentication instead of looking like spoofs.

**How it works:** an email is saved to an `email_outbox` table in the same transaction as the money movement or decision
it describes, with a unique key per event. It's sent right after the change commits, and the daily check retries what
failed (3 tries, then logged as a system warning). So an email can't describe something that rolled back, the same event
is never emailed twice, and email trouble never affects money. Every email says it's test mode, shows only the last 4
digits of account numbers, and links into the app instead of attaching receipts.

**Considered:** Resend and Brevo (both need our own verified domain to avoid spam folders; we have none), Gmail SMTP (a
personal mailbox isn't meant for app mail and often lands in spam). **Trade-off:** the account is shared with other
candidates, so volume is kept low (20 an hour per member) and a paused account would only delay emails.

## Rate limiting: Postgres ✅ 🔁

The API runs as many short-lived copies that share no memory, so the count has to live somewhere they all see. One small
table and one SQL statement do it. The plan had Upstash Redis: one more account and key, for a few counted requests a minute.
**Trade-off:** each limited request costs one extra quick write. Upstash is the next step if that ever matters.

## Logs: pino ✅

Structured JSON logs, with private fields removed in the logger config. Every error answer carries a request ID that finds
its log line. Error tracking with Sentry was planned and is not built.

## Testing: Vitest and fast-check ✅

- **Vitest:** fast TypeScript unit and API tests.
- **fast-check:** property-based tests for the money engine (thousands of random salaries and rule sets).
- **The full journey**, sign-up to receipt, runs as one test through the real API and database. Browser tests with Playwright
  were planned and are not built: Clerk's bot check would have to be bypassed to sign up.

## Hosting and CI: Vercel + GitHub Actions ✅

Vercel's free tier hosts all three apps with preview deployments per pull request. GitHub Actions runs lint, type
checks, tests and builds on every push. Vercel's monorepo setting skips rebuilding a project when a push doesn't touch
its folder or the packages it uses.

**esbuild for shared server packages.** Vercel's Hono preset compiles only the API's own files, and Node.js won't run
TypeScript from `node_modules`. So `contracts` and `db` are compiled to one JavaScript file each with esbuild (already
in the toolchain through tsx and Vitest). **Considered:** bundling the whole API into one file (would mean leaving the
Hono preset and writing Vercel build output by hand) and `tsc` builds (needs a separate output config per package).

## Secrets: dotenvx ✅

Keys never travel through chat, a commit, or a hand-edited file. `pnpm secrets:set` reads a value with hidden
input and dotenvx stores it **encrypted** in `.env` (public-key encryption); the private key lives in `.env.keys`.
Both files are git-ignored. `pnpm dev` decrypts at runtime with `dotenvx run`.
**Considered:** plain `.env` files (values sit in clear text on disk), 1Password or Doppler CLIs (extra accounts,
and not free for every feature).

## Linting and formatting: Biome ✅

One fast tool for lint and format across TypeScript, JSON and Markdown, with a single config file. Replaces the
usual ESLint + Prettier pair and their plugin set. The no-console rule keeps stray logs out of committed code.

## API documentation: Scalar ✅

Renders the OpenAPI spec at `/docs` with a request console. The spec itself is generated from the Zod schemas,
so the docs can't drift from what the API validates. The error catalogue is embedded in the spec description.

## Version notes ✅

- **TypeScript is pinned to 5.9.** TypeScript 7 (the Go rewrite) was the default install, but Next.js tooling
  still relies on the 5.x compiler API.
- **pnpm 11** blocks dependency install scripts unless allowed. esbuild's script is skipped because its platform
  binary already installs as a normal package.

## Design: Figma (via the Figma MCP connector) ✅

The provided Figma file is the source of truth for every screen and token. Screens missing from the design
(404, error states) are designed in the same system. See [FIGMA.md](FIGMA.md).

## AI-assisted development: Claude Code ✅

Used as a pair programmer for planning, implementation, testing and code audits at the end of each milestone.
