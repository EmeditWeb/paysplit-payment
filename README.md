# PaySplit

**Your salary, split automatically.** PaySplit gives every user a dedicated salary account. When salary lands, it is
split by the user's own rules: a percentage here, a fixed amount there, into savings wallets and out to the people
they support. Every naira is accounted for in a double-entry ledger.

> **Example.** Ada earns ₦600,000 a month. Her rules: 10% to her Tithe wallet, ₦100,000 to Mum, ₦50,000 to her brother,
> ₦200,000 to Savings. On payday PaySplit receives the salary, runs the rules in priority order, sends ₦150,000 to
> two bank accounts, puts ₦260,000 into wallets, and leaves ₦190,000 in her salary account, with a receipt for every movement.

|                        |                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| **Status**             | 🟡 Milestone 0: deployed; screens built with sample data; waiting on database, auth and provider keys |
| **Live app**           | <https://paysplit-web-one.vercel.app>                                                                 |
| **Admin dashboard**    | <https://paysplit-admin.vercel.app>                                                                   |
| **API docs (OpenAPI)** | <https://paysplit-api.vercel.app/docs>                                                                |
| **Demo video**         | _coming at the end_                                                                                   |

---

## Contents

1. [What PaySplit does](#1-what-paysplit-does)
2. [Build progress](#2-build-progress)
3. [Architecture](#3-architecture)
4. [Getting money right](#4-getting-money-right)
5. [API design](#5-api-design)
6. [Tech stack](#6-tech-stack)
7. [Repository layout](#7-repository-layout)
8. [Getting started](#8-getting-started)
9. [Environment variables](#9-environment-variables)
10. [Testing](#10-testing)
11. [Deployment](#11-deployment)
12. [Security and privacy](#12-security-and-privacy)
13. [Documentation](#13-documentation)

---

## 1. What PaySplit does

### For users (web app)

- **Sign up and verify:** email and password, email verification code, optional MFA.
- **KYC:** Nigerian BVN or NIN check plus a liveness selfie. Until KYC is approved, users can set everything up but
  can't move money. The backend enforces this, not just the UI.
- **Dedicated salary account:** a virtual bank account number issued on KYC approval, ready to hand to an employer.
- **Setup checklist:** employer, expected monthly salary and payday, then first wallet, first beneficiary, first rule.
- **Wallets:** internal pots (Savings, Rent, Emergency…) with optional targets and progress.
- **Beneficiaries:** external bank accounts, with the account name confirmed by bank lookup before saving.
- **Split rules:** fixed amount or percentage, one rule per destination, priority 1 to 10, draft / active / paused.
- **Automatic splits:** salary arrives, gets confirmed, then the split runs. There is also a **Run Now** button with a preview.
- **Visibility:** dashboard, cash-flow and salary-partition charts, analytics, split history with per-rule breakdown,
  searchable transaction history, receipts, CSV and PDF statements.
- **Notifications:** in-app (live, pushed from the server) and email for salary received, split done, transfer failed,
  KYC result, new sign-in, and a monthly summary.
- **Settings:** profile, security, signed-in devices, notification preferences, data export.

### For admins (separate dashboard)

- Platform KPIs: registered, verified and unverified users, total confirmed salary.
- User search and full user detail: KYC, salary account, wallets, beneficiaries, rules, runs.
- KYC review queue: members whose face check needs a person, with approve and reject (audited).
- **Test pay-ins:** send a sandbox salary to an eligible user and watch the split happen live.
- Audit log of sensitive actions.

---

## 2. Build progress

Each milestone ends with tests passing, a code audit, fixes, and an update to this README.

| #   | Milestone                                                                                     | Status   |
| --- | --------------------------------------------------------------------------------------------- | -------- |
| M0  | Foundations: monorepo, CI, database, auth, API skeleton, deploys, provider spikes             | ✅       |
| M1  | Money core: allocation engine, double-entry ledger, state machines                            | ✅       |
| M2  | Onboarding and KYC: profile, BVN/NIN + liveness, eligibility guard, salary account            | ✅       |
| M3  | Destinations and rules: setup checklist, wallets, beneficiaries, split rules                  | ⬜       |
| M4  | Pay-in to payout: webhooks, auto split, Run Now, transfers, retries, reconciliation, realtime | ⬜       |
| M5  | Visibility: dashboard, analytics, history, receipts, statements, notifications, devices       | ⬜       |
| M6  | Admin dashboard                                                                               | ⬜       |
| M7  | Hardening: security review, accessibility, error states, end-to-end tests, docs               | ⬜       |
| M8  | Mobile app (Flutter) on the same API                                                          | ⬜ later |

Payout note: Flutterwave test transfers work from a whitelisted IP. The deployed API on Vercel has no fixed outgoing
IP, so production payouts need one (decided in M4). Until the Flutterwave adapter lands, a **simulated** payment
provider (clearly labelled wherever its results appear) stands in behind the same interface. Spike results are in [docs/PLAN.md](docs/PLAN.md).

### How KYC works (M2)

1. **Profile:** country and mobile number. Nigeria only for now; the number is stored as +234 and shown masked.
2. **BVN or NIN:** looked up with Dojah. The number is encrypted (AES-256-GCM) and stored with a keyed hash so the
   same number can't verify two accounts; only the masked form (`222****2222`) is ever shown or returned. A missing
   record or a name that doesn't match the profile asks the member to try again. Five lookups a day.
3. **Live face check:** the camera opens in the oval and the API issues three instructions (look straight, smile,
   open your mouth) in a random order, valid for 2 minutes and one use. One frame is taken per instruction. Every
   frame must hold exactly one live face (Dojah liveness), show the expression asked for, and match the BVN/NIN
   photo. A near miss, or a third failed try, goes to a person instead of locking the member out. Frames are
   checked and discarded, never stored.
4. **Approved:** the member moves on to setup and gets a salary account (Flutterwave permanent virtual account),
   created exactly once even if requests race. If the provider is down, the member stays approved and it is
   created on retry. Every route that moves money or sets up splits checks approval on the server.

**Sandbox limit:** Dojah's sandbox returns the same made-up person for every ID number and the same canned face
result for every picture, so a real face can't pass the face check there; every check still runs as it would live.
Live Dojah keys make the whole flow work for real people with no code change (`DOJAH_BASE_URL=https://api.dojah.io`).

Full plan: [docs/PLAN.md](docs/PLAN.md).

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph Clients
    W[Web app<br/>Next.js]
    A[Admin dashboard<br/>Next.js]
    M[Mobile app<br/>Flutter, later]
  end
  subgraph Backend
    API[PaySplit API<br/>Hono on Vercel]
    J[Inngest<br/>jobs, retries, daily checks]
  end
  DB[(Neon Postgres<br/>ledger + app data)]
  RT[Ably<br/>realtime events]
  subgraph Providers
    CL[Clerk<br/>auth]
    PS[Flutterwave test mode<br/>accounts, pay-ins, transfers]
    DJ[Dojah sandbox<br/>BVN/NIN + liveness]
    RS[Resend<br/>email]
  end
  W & A & M -->|REST /v1| API
  W & A & M -.->|subscribe| RT
  API --> DB
  API --> J
  J --> DB
  API & J -->|publish| RT
  API --> CL
  API & J --> PS
  API --> DJ
  J --> RS
  PS -->|webhooks| API
  DJ -->|webhooks| API
```

**Key ideas**

- **One API for every client.** Web, admin and the future mobile app all use the same versioned REST API, described by OpenAPI.
- **Providers sit behind interfaces.** The core (split engine, ledger, scheduler) never imports a vendor SDK.
  `PaymentProvider` and `VerificationProvider` interfaces have Flutterwave and Dojah adapters; a region router picks the adapter.
  Swapping a provider means writing one adapter.
- **No polling.** Clients never re-fetch on a timer. When data changes, the backend pushes an event and the client refreshes just that data.
- **Long work runs in the background.** Splits, transfers, retries and reconciliation run as Inngest steps, not inside web requests.

---

## 4. Getting money right

This is the hard part of PaySplit, and where most of the tests live.

| Rule                                 | How                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| No floating-point money              | Amounts are integer kobo (`bigint`) with an explicit currency. Percentages are basis points.                 |
| Nothing created or lost              | Double-entry ledger: every movement is a journal entry whose postings sum to zero, enforced in the database. |
| Balances are never edited            | Balances are derived from ledger postings. Corrections and reversals are new entries.                        |
| Rounding never over-pays             | Percentage amounts round **down**; leftover kobo stays in the salary account.                                |
| Rules apply in a fixed order         | Priority 1 first; ties go to the older rule. Percentages use the original salary as the base.                |
| No partial payments                  | If a rule can't be fully covered it is **skipped** and recorded with requested vs. available amounts.        |
| One split per salary                 | A unique constraint per salary payment; Run Now only sees money not yet allocated.                           |
| No double payouts                    | Each transfer has a stable reference sent to the provider; retries reuse it.                                 |
| Uncertain outcomes are checked first | A timed-out transfer is verified with the provider before any retry.                                         |
| Failures don't leave holes           | A failed transfer posts a reversal that returns the money to the salary account.                             |
| Records match the provider           | A daily reconciliation job compares our ledger with the provider and flags mismatches.                       |

---

## 5. API design

The API follows eight conventions so that any endpoint can be guessed from any other:

1. **Resources, not actions:** `POST /v1/split-runs`, never `/runSplit`.
2. **Predictable URLs:** plural nouns, kebab-case, `/{collection}/{id}`.
3. **Methods by meaning:** GET reads, POST creates, PATCH updates, DELETE removes. Money-moving POSTs need an `Idempotency-Key`.
4. **Status codes that mean something:** 201 created, 202 accepted, 403 not allowed (incl. KYC), 409 conflict, 422 business rule, 429 rate limited.
5. **One error shape:** `{ "error": { "code", "message", "status", "requestId", "details" } }`, every code listed in OpenAPI.
6. **Paths identify, queries refine:** filters, search, sort and cursor paging in the query string.
7. **Careful changes:** everything under `/v1`; additive changes only once clients depend on it.
8. **Consistent formats:** camelCase JSON, ISO-8601 UTC dates, money as `{ "amountMinor", "currency" }`, lists as `{ "data", "nextCursor" }`.

Plus health: `GET /v1/health`, `GET /v1/ready`, request IDs on every response, structured logs, rate limits, verified webhooks.

Live so far: `GET /v1/me` (the signed-in member) and `PUT` / `DELETE /v1/me/avatar` (profile photo). Calls carry the
Clerk session token as `Authorization: Bearer <token>`; the API only accepts tokens minted for our web and admin apps.
Full reference at [/docs](https://paysplit-api.vercel.app/docs).

---

## 6. Tech stack

| Layer           | Choice                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| Language        | TypeScript (end to end)                                                                                     |
| Web and admin   | Next.js, Tailwind CSS, shadcn/ui (styled to the Figma design system), TanStack Query, React Hook Form + Zod |
| API             | Hono, OpenAPI generated from Zod                                                                            |
| Database        | Neon Postgres + Drizzle ORM                                                                                 |
| Auth            | Clerk                                                                                                       |
| Background jobs | Inngest                                                                                                     |
| Realtime        | Ably                                                                                                        |
| KYC             | Dojah (sandbox)                                                                                             |
| Payments        | Flutterwave (test mode)                                                                                     |
| Email           | Resend + React Email                                                                                        |
| Monitoring      | Sentry, pino structured logs                                                                                |
| Rate limiting   | Upstash Redis                                                                                               |
| Testing         | Vitest, fast-check, Playwright                                                                              |
| Hosting and CI  | Vercel, GitHub Actions                                                                                      |

Why each was chosen: [docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md).

---

## 7. Repository layout

```
apps/
  web/        customer web app (Next.js 16, Tailwind 4)          port 3000
  admin/      admin dashboard (Next.js 16, Tailwind 4)           port 3001
  api/        REST API (Hono), OpenAPI docs at /docs              port 4000
packages/
  contracts/  Zod schemas shared by API and apps, the error catalogue
  db/         Neon connection (Drizzle), schema, migrations, database-level ledger guards
  ui/         Figma design tokens and the shared component library
  domain/     allocation engine, ledger entries, payout statuses, the PaymentProvider port; no I/O
scripts/      secrets:set and secrets:check (encrypted .env handling)
docs/         plan, data model, Figma map, key guide, tool choices
```

---

## 8. Getting started

**Prerequisites:** Node.js 22 or newer, pnpm 11, Git.

> **Windows:** clone into a short path such as `C:\dev`. Windows can't start programs whose full path is longer
> than 260 characters, and some tool binaries live deep inside `node_modules`.

```bash
git clone https://github.com/EmeditWeb/paysplit-payment.git
cd paysplit-payment
pnpm install
pnpm secrets:set          # add each key from docs/KEYS.md (hidden input, stored encrypted)
pnpm secrets:check        # see which keys are set
pnpm dev                  # web :3000, admin :3001, api :4000
```

| Command                     | What it does                                              |
| --------------------------- | --------------------------------------------------------- |
| `pnpm dev`                  | Runs web, admin and API together with the decrypted keys  |
| `pnpm test`                 | Runs every test suite                                     |
| `pnpm typecheck`            | Type-checks every package                                 |
| `pnpm lint` / `pnpm format` | Checks / fixes lint and formatting (Biome)                |
| `pnpm build`                | Production builds of all apps                             |
| `pnpm db:generate`          | Writes a SQL migration from changes to the Drizzle schema |
| `pnpm db:migrate`           | Applies pending migrations to `DATABASE_URL` (Neon)       |

---

## 9. Environment variables

Every variable is listed in [`.env.example`](.env.example), tagged with the milestone that first needs it.
[docs/KEYS.md](docs/KEYS.md) walks through creating each account and finding each key.

Keys never go into a file by hand. `pnpm secrets:set` asks for the value with hidden input and stores it encrypted
in `.env` using [dotenvx](https://dotenvx.com); the decryption key stays in `.env.keys`. Both files are git-ignored.
Every service runs in free sandbox or test mode, so no real money moves and no real identity data is used.

---

## 10. Testing

**Today (M1):** 64 tests.

- **Money engine** (`packages/domain`): the split engine and ledger, including property tests that run thousands of
  random salaries and rule sets and check that no kobo is ever created or lost, no rule is paid in part, a rule is only
  skipped when funds really were short, and every ledger entry sums to zero.
- **Database guards** (`packages/db`): run against Neon inside a transaction that is always rolled back. They prove
  Postgres itself refuses unbalanced entries, edits or deletes of the ledger, duplicate references and a second
  automatic split of one salary. Skipped when no database URL is set.
- **API** (`apps/api`): health and readiness, the error body, CORS, body limits, the profile photo routes, and the
  simulated payment provider (outcomes, and that a repeated reference never pays twice).
- **Contracts:** the error catalogue, roles and onboarding stages.
  CI (GitHub Actions) runs lint, type checks, tests and builds on every push.

Layers that grow with each milestone:

- **Unit and property tests** (Vitest + fast-check) on the allocation engine and ledger, e.g. "for any salary and any rule
  set, total allocated never exceeds the salary and every ledger entry sums to zero".
- **API tests** against a disposable Neon database branch.
- **Webhook tests:** duplicate, out-of-order and delayed provider events.
- **End-to-end tests** (Playwright): sign up → KYC → rules → pay-in → split → receipt.

---

## 11. Deployment

Hosted on **Vercel** as three projects from this monorepo. Each one builds from its own folder, and a push only
rebuilds the projects whose code (or shared packages) changed. Every pull request gets its own preview links.

| Project          | Folder       | Production URL                        | Notes                                  |
| ---------------- | ------------ | ------------------------------------- | -------------------------------------- |
| `paysplit-web`   | `apps/web`   | <https://paysplit-web-one.vercel.app> | Next.js                                |
| `paysplit-admin` | `apps/admin` | <https://paysplit-admin.vercel.app>   | Next.js, not indexed by search engines |
| `paysplit-api`   | `apps/api`   | <https://paysplit-api.vercel.app>     | Hono, Frankfurt region (next to Neon)  |

The API runs plain Node.js ES modules on Vercel, so two rules apply to server code:

- Shared server packages (`contracts`, `db`) are compiled to `dist/` with esbuild as part of the build. The API's
  dev server reads their TypeScript source through a custom `source` export condition. The Next apps use `dist/`,
  because Turbopack cannot resolve `.js` imports to `.ts` files; `pnpm dev` builds the packages first.
- Relative imports in the API and shared packages end in `.js` (TypeScript `NodeNext` resolution enforces this).

The API reads `WEB_URL` and `ADMIN_URL` from the Vercel project to build its CORS allow-list. Database on **Neon**,
with a separate branch for previews (arrives with the database key).

---

## 12. Security and privacy

- Authentication by Clerk; every API route checks the session, ownership of the resource, and the user's KYC
  eligibility. Admin routes require the admin role.
- Roles (`customer`, `support`, `admin`) and onboarding stage (`kyc`, `setup`, `verified`) live in Clerk public
  metadata, which only the backend or the Clerk dashboard can write. A missing or unknown value falls back to the
  least privilege: `customer`, and `kyc`. The permission map and stage rules are shared from `packages/contracts`.
- Until a member is `verified`, exports, wallets, beneficiaries and split rules are locked in the web app, and
  direct `?action=` links cannot open those forms. The API will enforce the same rule when those endpoints ship.
- Secrets live only in environment variables, never in client code or the repo.
- BVN, NIN and account numbers are masked in the UI and never written to logs.
- Sensitive actions (rule changes, payouts, KYC events, sign-ins, admin actions) go to an audit log.
- Input is validated with Zod at the API edge; auth and money endpoints are rate limited.
- Webhooks are signature-checked before they are processed.

---

## 13. Documentation

| Document                                     | What's in it                                               |
| -------------------------------------------- | ---------------------------------------------------------- |
| [docs/PLAN.md](docs/PLAN.md)                 | Scope, architecture, milestones, risks                     |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md)     | Tables, diagram, and the guarantees the database enforces  |
| [docs/FIGMA.md](docs/FIGMA.md)               | Screen-by-screen map of the Figma design and design tokens |
| [docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md) | Every tool, sandbox and framework, and why                 |
| [DEPENDENCIES.md](DEPENDENCIES.md)           | Every package and service in use                           |
| OpenAPI spec                                 | Served by the API at `/v1/openapi.json` (from M0)          |
