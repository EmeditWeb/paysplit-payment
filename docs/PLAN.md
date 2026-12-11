# PaySplit: Build Plan (draft v0.1, 2026-12-08)

Source documents: Role brief (Full Stack), Project Scope v0.1, PRD v1.2, Figma (web + mobile).
Timebox: 7 days. Scope for now: **web app + admin dashboard + backend + integrations**. Flutter mobile comes after.

> Brief's own warning: "a smaller, correct, well-built slice beats a large, broken one."
> The graded hard parts are money correctness, ledger, idempotency, scheduling, reconciliation, security.
> The plan front-loads those.

---

## 1. What we are building (condensed from the PRD)

**Customer web app**

1. Sign up (first/last name, email, password, confirm) → email verification code → dashboard.
2. Profile: country + phone (validated per country).
3. KYC (Nigeria): pick BVN **or** NIN → provider lookup (+ OTP if provider requires) → liveness/selfie → status.
   Statuses: Not started, In progress, Pending review, Action required, Approved, Rejected, Re-verification required.
4. On KYC approval → provision a **dedicated virtual account** (DVA). Show bank, account no., name; copy/share.
5. Expected salary day (1–31, clamps to month end). Display only; never triggers a split.
6. **Wallets** (name, category, optional target, description). Internal, balance from ledger, target progress.
7. **Beneficiaries** (name, category, bank, account no., resolved account name, narration). External.
8. **Split rules**: one per destination; fixed (kobo) or percentage (of original salary); priority 1–10, tie → older rule first;
   draft / active / paused; review-then-activate; "Save & create rule" shortcut from destination forms.
9. **Execution**: salary pay-in webhook confirmed → auto split for that payment. Manual **Run Now** (with preview) on
   unallocated funds. Skip (never partial) when a fixed/percent amount can't be fully covered. Remainder stays in salary account.
   Execution status: Successful / Partially completed / Failed / Pending.
10. Wallet → salary account move (internal ledger movement).
11. Dashboard, split history + breakdown, transaction history (filter/search/paginate), detail, receipts, CSV/PDF statements.
12. Settings: profile, security, salary day, notification preferences, data export, **device management** (Clerk sessions: list + revoke).
13. In-app + email notifications: welcome/verify, KYC result, salary received, receipt per disbursement,
    failed/retrying transfer, insufficient funds, upcoming split, new login, monthly summary.
14. **Setup checklist** (from Figma, onboarding stage 2): employer name, expected monthly salary, payday → first wallet →
    first beneficiary → first rule. Expected salary is a display/preview figure only; splits always use the confirmed pay-in.
15. **Analytics page** + dashboard cash-flow chart (wallets vs beneficiaries per month) and salary-partition donut, all derived from the ledger.

**Admin dashboard (separate app)**
Sign in / forgot password / profile · KPIs (total, verified, unverified users, confirmed salary total) ·
user search + detail (profile, KYC, DVA, transactions, wallets, beneficiaries, rules, executions) ·
platform salary transactions · **initiate test pay-in** for eligible users only (verified + DVA) → watch the split live ·
admin run history · audit log.

---

## 2. Architecture

```
                ┌──────────────┐        ┌──────────────┐
                │  apps/web    │        │  apps/admin  │   Next.js (Vercel)
                │  customer UI │        │  admin UI    │
                └──────┬───────┘        └──────┬───────┘
          Clerk JWT    │  REST (OpenAPI)        │  Clerk JWT + role=admin
                       ▼                        ▼
                ┌─────────────────────────────────────┐
                │  apps/api  (Hono on Vercel functions)│
                │  routes → services → domain → ports  │
                └──┬─────────┬──────────┬──────────┬──┘
                   │         │          │          │
          Neon Postgres   Cron      Ably (push)
          (Drizzle)     (daily      (realtime   (email)
                         check)     events)
                   │
        Ports/adapters: PaymentProvider → Flutterwave · VerificationProvider → Dojah
        Region router picks the adapter.  Core never imports a vendor SDK.
```

**Monorepo (pnpm + Turborepo)**

```
paysplit-payment/
  apps/
    web/        customer Next.js app
    admin/      admin Next.js app
    api/        Hono API, webhooks, daily check
  packages/
    domain/     pure TS: allocation engine, money, ledger rules, state machines (no I/O, heavily tested)
    db/         Drizzle schema, migrations, seed
    contracts/  Zod schemas → OpenAPI spec + typed client (web, admin, later Flutter codegen)
    ui/         shared design tokens/components from Figma
    config/     eslint, tsconfig, tailwind preset
  docs/         PLAN.md, ARCHITECTURE.md, TOOL-CHOICES.md, adr/
```

Why a standalone API instead of Next route handlers: the Flutter app will consume the same API, the OpenAPI
contract is required by the scope, and it keeps the domain/backend reviewable on its own.

### Money & ledger rules (non-negotiable)

- All amounts are **integer kobo** (`bigint`), currency column explicit (`NGN`). No floats anywhere.
- Percentages stored as **basis points** (10% = 1000). `amount = floor(salary_kobo * bps / 10000)` → rounding can only under-allocate; leftover kobo stays in the salary account.
- **Double-entry**: `ledger_accounts`, `journal_entries` (immutable, unique reference), `postings` (debit/credit). A DB check/trigger guarantees each entry sums to zero. No UPDATE/DELETE on postings; reversals are new entries.
- Balances are **derived** from postings (cached per-account balance row updated in the same transaction, verified by reconciliation).
- Accounts per user: `salary` (DVA), one per `wallet`, plus system accounts `provider_clearing`, `payout_in_flight`, `fees`.

### Correctness mechanisms

| Risk                       | Mechanism                                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Duplicate webhook          | `provider_events` table, UNIQUE(provider, event_id); the payment itself is unique too, in the same tx as the ledger write           |
| Double split of one salary | `split_runs` UNIQUE(salary_payment_id, kind='auto'); Run Now takes a row lock on the salary account and only sees unallocated funds |
| Double payout on retry     | Every transfer has an idempotency reference = `execution_id:rule_id`; sent to Flutterwave as `reference`; retries reuse it          |
| Provider timeout           | Transfer goes to `in_flight` (funds held in `payout_in_flight`); reconcile via verify-transfer before any retry                     |
| Failed transfer            | Reversal entry moves funds back to salary account; status `failed`, notify                                                          |
| Concurrency                | `SELECT … FOR UPDATE` on the user's salary ledger account for every allocation tx                                                   |
| Missed runs                | Daily cron: salaries whose webhook never came, stuck transfers, balances that differ from their entries                             |

### Realtime (no polling rule)

Neon has no built-in realtime, so: after each committed state change the API publishes an event to **Ably**
(channel `member:{id}`). Clients subscribe with an Ably token issued by our API (capability-scoped to their own channel)
and reload the page's data. Messages carry no data. No `refetchInterval` anywhere. Flutter has an Ably SDK too.

---

## 3. Services & tools (all free tier)

| Concern               | Choice                                                                                              | Notes                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Language              | TypeScript everywhere                                                                               | one language across web/admin/api/domain                                                                              |
| Web + admin           | Next.js 16 (App Router), Tailwind v4, own components tuned to Figma tokens                          | see "Changes in M7"                                                                                                   |
| Data fetching         | Server components                                                                                   | reloaded by realtime events                                                                                           |
| Forms                 | HTML forms, checked by the API with the Zod schemas from `contracts`                                |                                                                                                                       |
| API                   | Hono + `@hono/zod-openapi`                                                                          | OpenAPI generated from the same Zod schemas                                                                           |
| Auth                  | **Clerk**                                                                                           | email+password, email code verification, MFA, sessions; admin = `role: admin` in Clerk metadata, enforced server-side |
| DB                    | **Neon** Postgres + **Drizzle ORM**                                                                 | Neon branches for preview/test DBs                                                                                    |
| Jobs / cron / retries | **Vercel Cron**: one daily check                                                                    | see "Changes in M4"                                                                                                   |
| Realtime              | **Ably** (alt: Pusher)                                                                              | see above                                                                                                             |
| KYC                   | **Dojah** sandbox (BVN/NIN lookup + liveness)                                                       | adapter behind `VerificationProvider`                                                                                 |
| Payments              | **Flutterwave** test mode (permanent virtual accounts, transfers, bank resolve, webhooks)           | adapter behind `PaymentProvider`                                                                                      |
| Email                 | Resend, not built yet                                                                               | Clerk sends sign-up and security codes                                                                                |
| PDFs                  | `pdfkit` (receipts, statements)                                                                     | CSV is plain                                                                                                          |
| Rate limiting         | Counters in Postgres                                                                                | see "Changes in M7"                                                                                                   |
| Errors / logs         | `pino` structured logs (PII redaction)                                                              | `/health` + `/ready`                                                                                                  |
| Tests                 | Vitest (+ fast-check property tests), API tests, one full journey on the real database, rolled back |                                                                                                                       |
| CI                    | GitHub Actions: lint, typecheck, test, build, migration check                                       |                                                                                                                       |
| Hosting               | **Vercel** (3 projects: web, admin, api)                                                            |                                                                                                                       |

---

## 4. Milestones (each ends with tests green → audit → commit/push)

**Split of work (decided 2026-12-08):** Codex builds every screen from Figma (desktop and mobile) as presentational
components with fixtures, per [CODEX-HANDOFF.md](CODEX-HANDOFF.md). Claude builds the backend and wires real data into
those screens as each milestone lands. "Figma screens" in the milestones below means wiring Codex's screens.

| #   | Milestone                   | Day   | Exit criteria                                                                                                                                                                                                                                                                             |
| --- | --------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0  | **Foundations & spikes**    | 1     | Monorepo, CLAUDE.md, DEPENDENCIES.md, CI, Neon + Drizzle baseline, Clerk wired in web/admin/api, API skeleton with OpenAPI at `/docs`, Vercel deploys of all three. **Spikes:** salary virtual account (Paystack refused, Flutterwave works) + payouts; Dojah sandbox BVN/NIN + liveness. |
| M1  | **Money core**              | 2     | `packages/domain` allocation engine + ledger posting rules + state machines, property tests (sum never exceeds salary, deterministic order, skip rules), DB ledger with zero-sum enforcement.                                                                                             |
| M2  | **Onboarding & KYC**        | 2–3   | Profile, KYC flow (Dojah), status mapping, backend eligibility guard on every restricted route, DVA provisioning on approval. Emails moved to M5 (waiting on the Resend key).                                                                                                             |
| M3  | **Destinations & rules**    | 3     | Setup checklist (employer, expected salary, payday), Wallets, Beneficiaries (bank list + account resolve), rules CRUD/priority/activate/pause, "Save & create rule", Figma screens.                                                                                                       |
| M4  | **Pay-in → split → payout** | 4     | Webhook ingest, auto split, Run Now with preview, Flutterwave transfers (fixed egress IP), retries, reversals, reconciliation cron, Ably realtime.                                                                                                                                        |
| M5  | **Visibility**              | 5     | Dashboard (cash-flow chart, partition donut), Analytics page, device management, split history, transactions (filters/search/pagination), detail, receipts, CSV/PDF statements, in-app notification centre, all email templates.                                                          |
| M6  | **Admin**                   | 6     | Admin app: KPIs, users, KYC review queue (approve or reject members in pending review, which then gets their salary account; every decision audited), salary txns, test pay-in flow with live breakdown, run history, audit log, settings.                                                |
| M7  | **Hardening & delivery**    | 7     | Security review, rate limits, a11y pass (WCAG 2.2 AA), empty/loading/error states, data export, Playwright E2E of the full journey, README, TOOL-CHOICES.md, demo video script.                                                                                                           |
| M8  | **Mobile (later)**          | later | Flutter app on the same OpenAPI contract + Ably.                                                                                                                                                                                                                                          |

**Changes in M3**

- Added: a virtual test Mastercard per member (asked for on 2026-12-10). Flutterwave refuses to issue cards in test mode.
- Left out of setup: the "link a bank account" and "link a debit card" screens. PaySplit is paid into, so it needs
  neither, and it must not collect card PINs.
- Not supported yet: the rule form's "minimum amount", "specific sender" and "monthly target" options. The app says so
  instead of saving a rule that would ignore them.

**Changes in M4**

- Added: a **Send test salary** button in the member's account details, in test mode only (asked for on 2026-12-10). The plan
  had a test pay-in only in the admin app.
- Brought forward from M5: the bell, the transaction list with search and paging, receipts on screen, and the dashboard
  figures. Without them there was no way to see that money had moved. PDF and email receipts stay in M5.
- M5, done: PDF receipts, PDF and CSV statements for a chosen period, and notification choices that stay saved. PDFs use
  pdfkit instead of `@react-pdf/renderer`: it is smaller and does not bring React into the API. Emails wait for the Resend key.
- M5, saved but not acted on yet: the email, push, SMS and security switches. Only salary and split updates change what the
  member sees today. Failed transfers are always shown.
- "Log out other devices" never signs out the device in use. Wanted next: a main device that other devices can't sign out.
- Signing out a device or changing a password asks the member to confirm it's them, in our own window. Clerk requires this
  ten minutes after the last check.
- Planned (asked for on 2026-12-10): 2FA with an authenticator app, and signing in with a fingerprint or face (passkeys). Clerk does the checking, our own
  screens replace its window. The screens are built but not connected to Clerk yet, so the menu items and the sign-in button say "coming soon". Clerk's free plan allows
  both only with development keys; real users would need its paid plan.
- Added: a 9-digit account ID for every member and a username they choose (asked for on 2026-12-10). Staff can look a member
  up by account ID in the admin search.
  New members are offered free usernames. Wanted later: finding another member, and sending them money, by username.
- Changed: the expected payday is picked from a grid of days instead of typed (asked for on 2026-12-10).
- Inngest is not used. The credit and split are one database transaction and each payout is safe to repeat, so one
  daily Vercel Cron job covers what is left. Fewer moving parts and no extra keys. It can come back for M5's scheduled emails.
- The daily check compares balances with ledger entries. It does not compare with Flutterwave's own balance: in test mode
  payouts are pretend, so the two can't match.
- Flutterwave's fees are PaySplit's cost and are not in the ledger yet.

**Changes in M6**

- Only admins can decide a verification, and never their own. Support staff can look but not decide or send test salaries.
- Added: "Ask for another try", next to approve and reject. The member gets one more face check before a person is asked again.
- Run history is the Salaries page: every confirmed salary with what its split did.
- Face check pictures are not stored, so a reviewer sees the scores and the number of tries, not the face.
- The audit log holds what staff did. Members' own rule changes and payouts are already in their history and the ledger.

**Changes in M7**

- Added: open admin pages update by themselves, on a channel only staff can listen to.
- Limits on repeated requests are counted in Postgres instead of Upstash Redis: no extra account or key.
- The full journey is tested through the API and the real database instead of in a browser. Clerk's bot check blocks
  automatic sign-ups, and bypassing it is not something we want in the project.
- Not installed after all: shadcn/ui, iconsax-react, TanStack Query, React Hook Form, Sentry, k6 and Playwright. Nothing needed them.
- Security check, fixed: no limit on repeated requests (fishing for account names was the worst case), two test salaries at the
  same moment could pass the daily limit, an outdated zod inside the storage package, answers without a "do not keep a copy"
  header, and missing browser protections against framing on both sites.

Audit at the end of every milestone: `/ponytail-audit` (or `/code-review`) on the milestone diff, fix findings, then push.

---

## 5. Risks to retire in M0

1. **Salary virtual account in test mode**: (a) ✅ Flutterwave creates permanent virtual accounts (Paystack refused, so the
   plan switched to Flutterwave on 2026-12-09). (b) ✅ A test bank transfer completes by itself in test mode and is
   confirmed by lookup. The real webhook can only be tried once the API is deployed. (c) ✅ Payouts work from a whitelisted IP once API transfers are enabled; production needs a fixed outgoing IP (M4).
2. **Dojah liveness in sandbox**: confirm the widget/selfie endpoint returns test results; otherwise pair Dojah lookup with Smile ID sandbox liveness.
3. **Vercel functions + long work**: every step of money work is saved before the next, so a request that stops half way is finished by the webhook, the daily check or the next visit.
4. **Neon serverless transactions**: use the Neon `Pool` (WebSocket) driver for interactive transactions + row locks.

### Spike results (2026-12-09, scripts in `scripts/spikes/`)

| Check                                             | Result                                                                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Neon connection                                   | ✅ PostgreSQL 18 over the pooled connection                                                                                                    |
| Paystack bank list                                | ✅ 300 Nigerian banks                                                                                                                          |
| Paystack dedicated virtual account (risk 1)       | ❌ "Dedicated NUBAN is not available for your business" (feature not enabled on account)                                                       |
| Paystack account-name lookup and transfer         | ❌ test bank `001` resolves, but creating any payee fails ("Cannot resolve account" / "can't make the transfer to this recipient"); balance ₦0 |
| Flutterwave bank list and account-name lookup     | ✅ 598 banks; test account resolves to a name                                                                                                  |
| Flutterwave permanent virtual account (risk 1)    | ✅ created with a BVN, no expiry: this is the salary account. Paystack's gap is closed                                                         |
| Flutterwave temporary virtual account             | ✅ created with an amount and expiry                                                                                                           |
| Flutterwave transfer (payout)                     | ✅ queued (200, status NEW) with our own reference, after whitelisting the IP and enabling API transfers in Business Preferences               |
| Dojah BVN and NIN lookup                          | ✅ names, date of birth, phone and photo returned for the sandbox test numbers                                                                 |
| Dojah selfie match against the BVN photo (risk 2) | ✅ endpoint works in sandbox (`match`, `confidence_value`); active liveness is our own screen plus `/ml/liveness` per frame                    |

---

## 6. Open decisions (need the user)

- ~~Git host~~: done. GitHub, EmeditWeb/paysplit-payment (private).
- ~~API rules~~: done. 8 API patterns are in CLAUDE.md (local only, git-ignored).
- ~~Realtime provider~~: done. Ably, free plan.
- Fixed outgoing address for live payouts: Webshare's free proxy (`PAYOUT_PROXY`), tested
  with Flutterwave. Real money needs an address of our own.
- ~~Figma file access~~: done. Screen-by-screen node map and tokens in `docs/FIGMA.md`.
- Icons: exported from the Figma file.
- 404 and error/empty screens are not in Figma: we design them in the same system.
