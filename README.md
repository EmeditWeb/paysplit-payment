# PaySplit

**Your salary, split automatically.** PaySplit gives every user a dedicated salary account. When salary lands, it is
split by the user's own rules: a percentage here, a fixed amount there, into savings wallets and out to the people
they support. Every naira is accounted for in a double-entry ledger.

> **Example.** Ada earns ₦600,000 a month. Her rules: 10% to her Tithe wallet, ₦100,000 to Mum, ₦50,000 to her brother,
> ₦200,000 to Savings. On payday PaySplit receives the salary, runs the rules in priority order, sends ₦150,000 to
> two bank accounts, puts ₦260,000 into wallets, and leaves ₦190,000 in her salary account, with a receipt for every movement.

> **Reviewing this project?** Start with the [note for reviewers](docs/NOTE-FOR-REVIEWERS.txt): how to try it, setup commands,
> how to get an API token, the architectural choices, and why each tool was chosen. The full tool write-up is its own file: [tool choices](docs/TOOL-CHOICES.md). How money must behave is written down in the [financial rules](docs/FINANCIAL_RULES.md).

|                        |                                                          |
| ---------------------- | -------------------------------------------------------- |
| **Status**             | ✅ Everything below works on the live site, in test mode |
| **Live app**           | <https://paysplits.vercel.app>                           |
| **Admin dashboard**    | <https://paysplit-admin.vercel.app>                      |
| **API docs (OpenAPI)** | <https://paysplit-api.vercel.app/docs>                   |
| **Demo video**         | [Watch below](#demo-video), about 10 minutes             |

---

## Demo video

A walkthrough of PaySplit: verifying identity, payday and the split, the email that follows, the admin dashboard,
and the engineering decisions behind it. Press play below.

https://github.com/user-attachments/assets/a02365ff-057a-46e4-8c2a-ae6801f27c93

---

## Screen gallery

### Desktop web app

The dashboard brings the salary balance, split allocation, wallet totals and next split date together. Explore the
cash-flow chart to compare wallet and beneficiary activity by month. The salary partition shows what was allocated
and what remains, alongside recent transactions and wallets.

[![Desktop PaySplit dashboard with the default salary cash-flow selection, salary partition and wallet balances](docs/screenshots/desktop-dashboard.webp)](docs/screenshots/desktop-dashboard.webp)

### Mobile App Design

The web app uses a dedicated phone layout with swipeable balance cards, bottom navigation and tap targets for the
cash-flow chart. It uses the same member account and API as desktop. The standalone Flutter app is on the roadmap.

| Home                                                                                                                          | Salary cash flow, default selection                                                                                                                                    | Create Account                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Mobile dashboard with salary balance and partition](docs/screenshots/mobile-home.webp)](docs/screenshots/mobile-home.webp) | [![Mobile cash-flow chart with the default month, signed amounts and monthly changes](docs/screenshots/mobile-cash-flow.webp)](docs/screenshots/mobile-cash-flow.webp) | [![Current mobile sign-up screen with name, email and password fields](docs/screenshots/mobile-create-account.webp)](docs/screenshots/mobile-create-account.webp) |

### Dark theme

This is the application in its dark theme, on desktop and phone. It follows the device's setting, and the sun and moon
button in the header switches it.

A wrong payment PIN stays in the PIN window. It counts down the tries left before payments lock for 30 minutes.

[![Payment PIN window over the dark dashboard after a wrong PIN](docs/screenshots/dark-desktop-payment-pin.jpg)](docs/screenshots/dark-desktop-payment-pin.jpg)

The dashboard, with the salary cash flow and partition:

[![Dark desktop dashboard with cash flow chart, salary partition and recent activity](docs/screenshots/dark-desktop-dashboard.jpg)](docs/screenshots/dark-desktop-dashboard.jpg)

A receipt opens over the page it was opened from:

[![Transaction receipt open over the dark dashboard](docs/screenshots/dark-desktop-receipt.jpg)](docs/screenshots/dark-desktop-receipt.jpg)

Cash flow on a phone:

<img src="docs/screenshots/dark-mobile-cash-flow.jpg" alt="Dark phone dashboard with the salary cash flow chart" width="300" />

### More screens

| Flow                  | Desktop                                                                                                        | Phone                                                      |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Identity verification | [BVN and NIN verification](docs/screenshots/desktop-verification.webp)                                         | [KYC profile](docs/screenshots/mobile-kyc.webp)            |
| Destinations          | [Wallets](docs/screenshots/desktop-wallets.webp), [Beneficiaries](docs/screenshots/desktop-beneficiaries.webp) | [Wallets](docs/screenshots/mobile-wallets.webp)            |
| Salary setup          | [Salary source and payday picker](docs/screenshots/desktop-salary-setup.webp)                                  |                                                            |
| Salary splitting      | [Split rules](docs/screenshots/desktop-rules.webp), [Analytics](docs/screenshots/desktop-analytics.webp)       | [Salary cash flow](docs/screenshots/mobile-cash-flow.webp) |
| Activity              | [Transactions](docs/screenshots/desktop-transactions.webp), [Receipt](docs/screenshots/desktop-receipt.webp)   | [History](docs/screenshots/mobile-history.webp)            |
| Member account        | [Settings](docs/screenshots/desktop-profile.webp)                                                              | [Profile](docs/screenshots/mobile-profile.webp)            |

Customer captures use the review gallery's sample data at 1440 px and 390 px. When running locally, visit
`/dev/screens` for the web review index and `/dev/mobile` to explore the phone layouts and screen states.

### Staff portal

Staff use a separate portal to review platform KPIs, find members and inspect onboarding and split activity. Access
requires a staff account. [Staff portal](https://paysplit-admin.vercel.app)

[![PaySplit staff sign-in](docs/screenshots/admin-sign-in.webp)](docs/screenshots/admin-sign-in.webp)

---

## Contents

- [Screen gallery](#screen-gallery)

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

- **Sign up and verify:** email and password, email verification code. Two-factor with an authenticator app and backup codes. Fingerprint sign-in is marked "coming soon".
- **KYC:** Nigerian BVN or NIN check plus a liveness selfie. Wallets, beneficiaries and rules can be set up before
  KYC is approved, but rules stay drafts and money stays locked. The backend enforces this, not just the UI.
- **Dedicated salary account:** a virtual bank account number issued on KYC approval, ready to hand to an employer.
- **Setup checklist:** employer, expected monthly salary and payday, then first wallet, first beneficiary, first rule.
- **Wallets:** internal pots (Savings, Rent, Emergency…) with optional targets and progress.
- **Beneficiaries:** external bank accounts. The account holder's name appears in green under the number as it is
  typed, and the member confirms it before saving. Paystack's free lookup finds real accounts even in test mode;
  Flutterwave still sends the money. Banks are matched by name because the two give some banks different codes
  (OPay, Kuda, Moniepoint, PalmPay). Paystack's test mode allows only 3 real-account lookups a day, so a name is looked
  up once and a signed copy is reused when saving; after the limit, Flutterwave's test accounts still work.
- **Where split money came from:** a split's details say how much came from its salary and how much from the
  account balance, for example when Run Now pays a fixed amount larger than what the salary had left.
- **Usernames:** unique (a database index, so a check is one lookup). The first choice is free; after a change, the next
  one waits 6 months, worked out on the server's clock so changing a phone's date doesn't help.
- **Staff bell:** verifications waiting for review, new verifications, payday test salaries and failed transfers.
  Separate from the activity log. Live through Ably, with an unread count per staff member.
- **Setup reminders:** a member's page lists what they haven't finished (photo, username, identity, salary, wallet, beneficiary,
  rule). An admin picks the steps and each one lands in the member's bell. One they haven't opened isn't sent twice.
- **Message all users:** an admin writes one message, picks the page it opens, checks it, and it goes to every open
  account's bell. The same message can't be sent twice by accident, and the activity log keeps who sent what.
- **Payment PIN:** 4 digits, asked before money leaves the account (sending to a member, Run Now, moving money out of a
  wallet). Set the first time it's needed, after the password. Only a keyed hash is stored. 5 wrong PINs in a row lock
  payments for 30 minutes; the count and lock are one database update, so tries sent at once are counted one by one.
- **Send to a member:** instant transfers between verified members by username or account ID. The sender sees the
  member's full name as they type, like a bank's account name check, and it is one balanced ledger entry, sent once per key.
- **Split rules:** fixed amount or percentage, one rule per destination, priority 1 to 10, draft / active / paused.
- **Automatic splits:** salary arrives, gets confirmed, then the split runs. There is also a **Run Now** button with a preview.
- **Visibility:** dashboard, cash-flow and salary-partition charts, analytics, split history with per-rule breakdown,
  searchable transaction history, PDF receipts, and statements as PDF or CSV.
- **Notifications:** in the app, live, pushed from the server: salary received and split, transfers sent or failed, and
  identity verified.
- **Emails:** 12 kinds, from a welcome to a monthly summary, sent from Talent Nation's verified domain through
  ZeptoMail. See [How emails work](#how-emails-work).
- **Settings:** profile, security, signed-in devices, notification preferences, data export.

### For admins (separate dashboard)

- Platform KPIs: registered, verified and unverified users, total confirmed salary.
- User search and full user detail: KYC, salary account, wallets, beneficiaries, rules, runs.
- KYC review queue: members whose face check needs a person, with approve, reject or ask for another try (audited).
- **Test pay-ins:** send a sandbox salary to an eligible user and see how their rules split it.
- Every confirmed salary and what its split did. Open pages update by themselves when something happens.
- Activity log in sections (Auth, Activity, Staff, Navigation, System) with filter chips and counts, live through Ably:
  sign-ups, sign-ins with device and approximate city (never an IP address), sign-outs, security changes, salaries,
  transfers, setup changes, staff actions, page visits, server errors, providers not answering and the daily check.
  Only the server writes it. Entries can't be changed; they are deleted after 90 days, except staff actions.
- A web page that breaks is written to the System section with its error and the reference shown on the error page,
  and the page quietly retries once before showing the error.

---

## 2. Build progress

Each milestone ends with tests passing, a code audit, fixes, and an update to this README.

| #   | Milestone                                                                                     | Status   |
| --- | --------------------------------------------------------------------------------------------- | -------- |
| M0  | Foundations: monorepo, CI, database, auth, API skeleton, deploys, provider spikes             | ✅       |
| M1  | Money core: allocation engine, double-entry ledger, state machines                            | ✅       |
| M2  | Onboarding and KYC: profile, BVN/NIN + liveness, eligibility guard, salary account            | ✅       |
| M3  | Destinations and rules: setup checklist, wallets, beneficiaries, split rules, test card       | ✅       |
| M4  | Pay-in to payout: webhooks, auto split, Run Now, transfers, retries, reconciliation, realtime | ✅       |
| M5  | Visibility: dashboard, analytics, history, receipts, statements, notifications, devices       | 🟡       |
| M6  | Admin dashboard                                                                               | ✅       |
| M7  | Hardening: security review, accessibility, error states, end-to-end tests, docs               | 🟡       |
| M8  | Mobile app (Flutter) on the same API                                                          | ⬜ later |

Payout note: Flutterwave only accepts transfers from a whitelisted IP. The deployed API on Vercel has no fixed outgoing
IP, so payouts there need a proxy with one (see [docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md)). Without a Flutterwave
key, a **simulated** payment provider stands in behind the same interface. Spike results are in [docs/PLAN.md](docs/PLAN.md).

### How KYC works (M2)

1. **Profile:** country and mobile number. Nigeria only for now; the number is stored as +234 and shown masked.
2. **BVN or NIN:** looked up with Dojah. The number is encrypted (AES-256-GCM) and stored with a keyed hash so the
   same number can't verify two accounts (the sandbox's own two test numbers can, only on sandbox keys); only the masked form (`222****2222`) is ever shown or returned. A missing
   record or a name that doesn't match the profile asks the member to try again. Five lookups a day.
3. **Live face check:** the camera opens in the oval and the API issues three instructions (look straight, smile,
   open your mouth) in a random order, valid for 2 minutes and one use. One frame is taken per instruction. Every
   frame must hold exactly one face and show the expression asked for (read by Face++), be a live
   person (Dojah liveness), and match the BVN/NIN photo (Dojah). A near miss, or a third failed try, goes to a person instead of locking the member out. Frames are
   checked and discarded, never stored.
4. **Approved:** the member moves on to setup and gets a salary account (Flutterwave permanent virtual account),
   created exactly once even if requests race. If the provider is down, the member stays approved and it is
   created on retry. Every route that moves money or sets up splits checks approval on the server.

**Sandbox limit:** Dojah's sandbox knows only its own test IDs (BVN `22222222222`, NIN `70123456789`); any other number
comes back "not found". The BVN/NIN step has a **Use test BVN / Use test NIN** button that fills them in, shown only
while the API runs on sandbox keys. The sandbox also returns canned liveness and match results, so with sandbox keys the ID photo match is not real. Faces and expressions are read for real by
Face++, so the instructions are genuinely checked on the member's own face. Live Dojah keys make the ID
match real too, with no code change (`DOJAH_BASE_URL=https://api.dojah.io`).

### How setup works (M3)

1. **Salary source:** employer, expected monthly salary and payday. These drive the plan shown on screen; the real
   split uses the amount that arrives.
2. **Wallet:** a pot inside PaySplit, with an optional target.
3. **Beneficiary:** the bank is asked whose account it is, the member confirms the name, then it is saved. The name
   always comes from the bank, never from the form. In test mode only Flutterwave's test accounts are found, so the
   form has a **Use test account** button.
4. **Split rule:** a fixed amount or a percentage, one rule per destination. Saving the first one finishes setup.

Progress is kept on the server, so a member can leave and carry on at the same step. Until a salary arrives, the home
page shows what the rules will do with the next one, marked as planned. Balances and history list money that has
moved. Setup changes (wallet created, beneficiary added, rule changed) show in the bell.
Pressing a notification opens what it is about, such as that receipt, wallet or settings section.

**Test card:** every verified member gets a virtual Mastercard, shown on the card artwork. It uses Mastercard numbers
published for testing, is labelled "Test card" and can't pay for anything. Only the last 4 digits are stored; the full
number is fetched when the member taps the card. A real issuer can replace it behind the `CardProvider` interface.

### How money moves (M4)

1. **Salary arrives.** Flutterwave calls our webhook. The message must carry our secret, and only its id is used: the
   payment is looked up at Flutterwave, so a made-up amount is never believed.
2. **Credit and split, in one database transaction.** The salary is credited and the active rules run on it. The same
   payment arriving twice changes nothing.
3. **Payouts.** Each transfer is set aside from the balance first, then sent with its own reference. Sending it again
   reuses the reference, which Flutterwave refuses to pay twice. No clear answer means it stays pending and is checked,
   never guessed. A failed transfer goes back to the salary account.
4. **Run Now** splits what is left of the newest salary, after showing exactly what will move. Rules that already paid
   out of that salary are left out; a new rule or a failed payout gets its turn.
5. **Screens update by themselves.** The API tells the member's open pages that something changed (Ably) and they reload.

**Safety net:** a daily job credits any salary whose webhook never came, finishes open payouts, and checks that every
balance matches its ledger entries. A payout that is overdue is also checked when the member opens the page.

**Test salary:** with Flutterwave test keys, **View Account Details** on the home page has a **Send test salary** button. Flutterwave makes a test
transfer, and it takes the same path as a real one. On a local machine webhooks can't arrive, so the API asks
Flutterwave until the payment is confirmed. Test payouts finish after about a minute. In test mode the daily job also plays the employer: on a verified member's payday, if no salary has arrived this month, it sends a test salary of their expected amount.

**Fees:** Flutterwave's fees are PaySplit's cost. Members are credited the full amount sent, and fees are not yet in the ledger.

### How emails work

PaySplit sends email through **ZeptoMail** (by Zoho) over SMTP, from `noreply@talentnation.ai`. Talent Nation's domain
is verified with ZeptoMail (SPF, DKIM, DMARC), so the emails land in the inbox, not spam. Sign-up and security codes
are sent by Clerk, not by PaySplit.

| Email                                         | When it is sent                                            | Member can turn it off |
| --------------------------------------------- | ---------------------------------------------------------- | ---------------------- |
| Welcome                                       | Once, at sign-up                                           | Email switch           |
| Verification approved, in review, or rejected | When the face check or a staff member decides              | No, always sent        |
| Salary received and split                     | When a salary lands, with any rules that were skipped      | Email switch           |
| Bank transfer receipt                         | When a transfer to a bank account succeeds                 | Email switch           |
| Bank transfer failed                          | When a transfer fails and the money returns                | No, always sent        |
| Money sent to a member                        | To the sender, after a transfer between members            | Email switch           |
| Money received from a member                  | To the recipient, after a transfer between members         | Email switch           |
| Payday reminder                               | The day before payday, if this month's salary hasn't come  | Email switch           |
| Monthly summary                               | On the 1st: received, moved to wallets, paid out, failed   | Email switch           |
| New sign-in                                   | A sign-in from a device or city not seen before            | Security switch        |
| Security change                               | Two-factor on or off, new backup codes, PIN set or changed | Security switch        |
| Payments locked                               | After 5 wrong payment PINs                                 | No, always sent        |

**How an email is sent:**

1. **Saved with the event.** The email is written to an `email_outbox` table in the same database transaction as the
   payment or change it describes. If the payment rolls back, so does the email. Each has a unique key (for example
   `payout-failed:<reference>`), so a repeated webhook or job never queues it twice.
2. **Sent after the answer.** Once the change is saved, the API sends waiting emails in the background. A slow or
   failed email never delays or undoes a payment.
3. **Retried.** The daily check sends anything still waiting. After 3 failed tries the email is marked failed and
   staff see "Email not sent" in the activity log.
4. **Limited.** At most 20 emails an hour per member, so a bug can't flood anyone.

**Safe content:** everything in the email is escaped, subjects can't carry extra headers, links only point to the
PaySplit site, bank accounts show only the last 4 digits, ID numbers are never sent, and logs never hold an address or
an email body. Every email says it's test mode.

Code: [`apps/api/src/email.ts`](apps/api/src/email.ts). Why ZeptoMail: [docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md).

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
    J[Vercel Cron<br/>daily check]
  end
  DB[(Neon Postgres<br/>ledger + app data)]
  RT[Ably<br/>realtime events]
  subgraph Providers
    CL[Clerk<br/>auth]
    PS[Flutterwave test mode<br/>accounts, pay-ins, transfers]
    DJ[Dojah sandbox<br/>BVN/NIN + liveness]
    LX[Face++<br/>face reading]
    ZM[ZeptoMail<br/>email]
  end
  W & A & M -->|REST /v1| API
  API --> DB
  J --> API
  API -->|publish| RT
  RT -.->|live updates| W & A & M
  API --> CL
  API --> PS
  API --> DJ
  API --> LX
  API --> ZM
  PS -->|webhooks| API
```

**Key ideas**

- **One API for every client.** Web, admin and the future mobile app all use the same versioned REST API, described by OpenAPI.
- **Providers sit behind interfaces.** The core (split engine, ledger, scheduler) never imports a vendor SDK.
  `PaymentProvider` and `VerificationProvider` interfaces have Flutterwave and Dojah adapters.
  Swapping a provider means writing one adapter.
- **Emails go through an outbox.** Each email is saved with the event it describes and sent after, so it can never
  describe money that didn't move, and never goes out twice.
- **No polling.** Clients never re-fetch on a timer. When data changes, the backend pushes an event and the client refreshes just that data.
- **Anything can stop half way and still finish.** Each step is saved before the next one starts, so a repeated webhook,
  the daily check or the member's next visit picks up where it stopped.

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
| No bank transfer under ₦100          | Flutterwave refuses less, so the rule is refused when saved, or skipped with that reason when a split runs.  |
| One split per salary                 | A unique constraint per salary payment; Run Now only sees money not yet allocated.                           |
| No double payouts                    | Each transfer has a stable reference sent to the provider; retries reuse it.                                 |
| Uncertain outcomes are checked first | A timed-out transfer is verified with the provider before any retry.                                         |
| Failures don't leave holes           | A failed transfer posts a reversal that returns the money to the salary account.                             |
| Records match the provider           | A daily reconciliation job compares our ledger with the provider and flags mismatches.                       |

---

## 5. API design

The API uses versioned resource URLs under `/v1`. GET reads, POST creates, PATCH updates, PUT replaces or sets
named resources, and DELETE removes. JSON keys use camelCase. Dates are ISO 8601 strings, amounts are integer kobo
as `{ "amountMinor", "currency" }`, and percentages are basis points. Paginated lists use `{ "data", "nextCursor" }`.

Member calls use a Clerk session token in `Authorization: Bearer <token>`. The API validates the session and checks
the role, ownership or KYC eligibility required by each route. Errors use `{ "error": { "code", "message", "status", "requestId", "details" } }`.
The `details` array is optional and can include field-level validation errors. Health probes are `GET /v1/health` and `GET /v1/ready`.

| Area                       | Representative routes                                                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account                    | `/v1/me`, `/v1/payment-pin`, `/v1/me/username`, `/v1/me/username-suggestions`, `/v1/me/guides`, `/v1/me/avatar`, `/v1/me/notification-preferences`                           |
| Verification and setup     | `/v1/kyc`, `/v1/salary-account`, `/v1/setup`, `/v1/setup/salary-source`                                                                                                      |
| Destinations and rules     | `/v1/wallets`, `/v1/banks`, `/v1/beneficiaries`, `/v1/split-rules`                                                                                                           |
| Money and activity         | `/v1/money/summary`, `/v1/transactions`, `/v1/transactions/{id}/receipt`, `/v1/statements`, `/v1/split-runs`, `/v1/wallet-moves`, `/v1/transfer-recipients`, `/v1/transfers` |
| Notifications and realtime | `/v1/notifications`, `/v1/realtime`                                                                                                                                          |
| Staff                      | `/v1/admin/summary`, `/v1/admin/members`, `/v1/admin/salaries`, `/v1/admin/notifications`, `/v1/admin/audit-log`                                                             |

[Interactive API reference](https://paysplit-api.vercel.app/docs) · [Deployed OpenAPI JSON](https://paysplit-api.vercel.app/v1/openapi.json)

### Wallet moves and retry protection

`POST /v1/wallet-moves` and `POST /v1/transfers` take an idempotency UUID in the JSON body as `key`.

```json
{
  "walletId": "b4cdfa50-6845-4fb6-b0e6-0907dbd862f6",
  "money": { "amountMinor": 125000, "currency": "NGN" },
  "key": "9bcdf2f4-5216-42e4-9f3b-caf3d6c6b6dc"
}
```

Generate one key per intended move. On retry, send the same key and payload. A replay for the same wallet and amount
avoids a duplicate ledger posting. The key is scoped to the member, and the API treats a previously recorded key
as a replay. Use a fresh key for a different move.
Automatic splits and payouts use separate protections based on the salary payment and the transfer reference.

### Trying the API with a token

Sign in to the [web app](https://paysplits.vercel.app), open the browser console and run
`await window.Clerk.session.getToken()`. Paste the result under **Authentication** in the
[API reference](https://paysplit-api.vercel.app/docs). It lasts 60 seconds; run it again for a new one.

### Two-factor

Once a member turns it on, every new sign-in gets `403 TWO_FACTOR_REQUIRED` until a code is sent to
`POST /v1/two-factor/verify`. Setup is `POST /v1/two-factor/setup` (needs a password given in the last 10 minutes), then
`/confirm`. `/backup-codes` and `/turn-off` need a code too.

### Rate limits

Too many requests get `429 Too Many Requests` (`RATE_LIMITED`) with a `Retry-After` header in seconds. Limits are per member:

| What                                                | Limit                       |
| --------------------------------------------------- | --------------------------- |
| Anything that looks up the name on a bank account   | 30 an hour                  |
| ID number checks                                    | 5 a minute, and 5 a day     |
| Two-factor codes                                    | 10 every 15 minutes         |
| Member lookups before sending money                 | 60 an hour                  |
| Setting or changing the payment PIN                 | 10 an hour                  |
| Sending money to a member                           | 20 an hour, ₦1,000,000 each |
| Test salaries                                       | 5 a minute, and 10 a day    |
| Face checks, photo uploads, showing the card number | 10 a minute each            |
| PDF receipts and statements                         | 20 a minute                 |
| Every other change                                  | 60 a minute                 |
| Every other read                                    | 300 a minute                |

The public status page has the same read limit per internet address. Webhooks and the daily job are refused before any
work unless they carry the secret. Sign-in attempts are limited by Clerk.

---

## 6. Tech stack

| Layer           | Choice                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Language        | TypeScript (end to end)                                                                        |
| Web and admin   | Next.js, React, Tailwind CSS with the Figma design tokens, our own components in `packages/ui` |
| API             | Hono, OpenAPI generated from Zod                                                               |
| Database        | Neon Postgres + Drizzle ORM                                                                    |
| Auth            | Clerk, with our own two-factor check on top                                                    |
| Background jobs | Vercel Cron (one daily check)                                                                  |
| Realtime        | Ably                                                                                           |
| KYC             | Dojah (sandbox), Face++ for reading faces                                                      |
| Payments        | Flutterwave (test mode)                                                                        |
| Email           | ZeptoMail (Zoho) over SMTP with Nodemailer, from Talent Nation's verified domain               |
| Logs            | pino structured logs with private fields removed, health and readiness checks                  |
| Rate limiting   | Counters in Postgres                                                                           |
| Testing         | Vitest, fast-check                                                                             |
| Hosting and CI  | Vercel, GitHub Actions                                                                         |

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
pnpm db:migrate           # create the tables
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
- **API tests** against in-memory stand-ins, and the database stores against Neon in a transaction that is rolled back.
- **Webhook tests:** duplicate, out-of-order and delayed provider events.
- **One full journey** (`journey.db.test.ts`): sign up → KYC → rules → pay-in → split → payout → receipt, through the real
  API and database, with stand-ins for the outside companies. Screens are checked by hand; there are no browser tests yet.

---

## 11. Deployment

Hosted on **Vercel** as three projects from this monorepo. Each one builds from its own folder, and a push only
rebuilds the projects whose code (or shared packages) changed. Every pull request gets its own preview links.

| Project          | Folder       | Production URL                      | Notes                                  |
| ---------------- | ------------ | ----------------------------------- | -------------------------------------- |
| `paysplit-web`   | `apps/web`   | <https://paysplits.vercel.app>      | Next.js                                |
| `paysplit-admin` | `apps/admin` | <https://paysplit-admin.vercel.app> | Next.js, not indexed by search engines |
| `paysplit-api`   | `apps/api`   | <https://paysplit-api.vercel.app>   | Hono, Frankfurt region (next to Neon)  |

The API runs plain Node.js ES modules on Vercel, so two rules apply to server code:

- Shared server packages (`contracts`, `db`) are compiled to `dist/` with esbuild as part of the build. The API's
  dev server reads their TypeScript source through a custom `source` export condition. The Next apps use `dist/`,
  because Turbopack cannot resolve `.js` imports to `.ts` files; `pnpm dev` builds the packages first.
- Relative imports in the API and shared packages end in `.js` (TypeScript `NodeNext` resolution enforces this).

The API reads `WEB_URL` and `ADMIN_URL` from the Vercel project to build its CORS allow-list. Database on **Neon**,
with a separate branch for previews (arrives with the database key).

---

## 12. Security and privacy

- Clerk authenticates member and staff calls. Protected routes check ownership, permissions or KYC eligibility
  as required by the operation. Health probes and verified provider webhooks use separate access rules.
- Roles (`customer`, `support`, `admin`) and onboarding stage (`kyc`, `setup`, `verified`) live in Clerk public
  metadata, which only the backend or the Clerk dashboard can write. A missing or unknown value falls back to the
  least privilege: `customer`, and `kyc`. The permission map and stage rules are shared from `packages/contracts`.
- Until a member's identity is approved, the server refuses everything that moves money, statements and the card. Setting
  up wallets, beneficiaries and rules is open, and those rules stay drafts until approval.
- Two-factor is checked by the API on every request, staff ones too. Keys are encrypted, backup codes are stored as keyed
  hashes, and each code works once. Changing a password and signing out devices happen at Clerk, which asks for the password.
- Secrets live only in environment variables, never in client code or the repo.
- BVN, NIN and account numbers are masked in the UI and never written to logs.
- What staff do (KYC decisions, test salaries, setup reminders and messages to all users) goes to the activity log. The database refuses to change any entry,
  and to delete one unless it is over 90 days old and not a staff action, or belongs to a member being erased (below). Only
  admins can decide a verification, and never their own. Support staff can only look.
- Input is validated with Zod at the API edge. Repeated requests are [limited per member](#rate-limits).
- Webhooks are signature-checked before they are processed.
- **Deleting a sign-in.** When a user is deleted in Clerk, Clerk's webhook tells the API. A member with no money history
  is deleted with everything about them, activity log entries included. A member with money history is closed instead,
  because money records are never deleted: their name, email, phone, username, ID numbers, PIN, two-factor and avatar
  are erased, their rules are paused, nobody can find them to send money, and no email goes to them. The ledger and
  log stay.

---

## 13. Documentation

| Document                                                   | What's in it                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------- |
| [docs/NOTE-FOR-REVIEWERS.txt](docs/NOTE-FOR-REVIEWERS.txt) | Note for reviewers: try it, set it up, and why it is built this way |
| [docs/PLAN.md](docs/PLAN.md)                               | Scope, architecture, milestones, risks                              |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md)                   | Tables, diagram, and the guarantees the database enforces           |
| [docs/FIGMA.md](docs/FIGMA.md)                             | Screen-by-screen map of the Figma design and design tokens          |
| [docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md)               | Every tool, sandbox and framework, and why                          |
| [DEPENDENCIES.md](DEPENDENCIES.md)                         | Every package and service in use                                    |
| OpenAPI spec                                               | Served by the API at `/v1/openapi.json` (from M0)                   |
