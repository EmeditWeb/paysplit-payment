# Dependencies & Services

Status: **proposed** (confirm before M0). Every entry says why it's here; this feeds the required tool-choice writeup.
Remove a row when the dependency is removed.

## External services (free tiers)
| Service | Used for | Why this one |
|---|---|---|
| Vercel | Hosting web, admin, api | Free, first-class Next.js, preview deploys per PR |
| Neon | Postgres | Serverless Postgres, free tier, DB branches for tests/previews |
| Clerk | Auth (users + admins) | Email+password, email verification codes, MFA, sessions, password reset out of the box |
| Paystack (test mode) | Dedicated virtual accounts, pay-ins, bank resolve, transfers, webhooks | Nigerian rails, real sandbox, suggested in brief |
| Dojah (sandbox) | BVN/NIN lookup + liveness | Nigerian KYC incl. liveness, suggested in brief |
| Inngest | Background jobs, cron, durable retries | Free tier, step-level retries/idempotency, works on serverless |
| Ably | Realtime push to clients | Enforces the no-polling rule on top of Neon; token auth per user channel; Flutter SDK |
| Resend | Transactional email | Free tier, React Email templates |
| Upstash Redis | Rate limiting | Serverless-friendly, free tier |
| Sentry | Error tracking | Free tier, Next.js + Node SDKs |
| GitHub + Actions | Repo + CI | Free CI for lint/typecheck/test/build |

## Key libraries
| Package | Where | Why |
|---|---|---|
| next, react | web, admin | App framework |
| tailwindcss, shadcn/ui | web, admin, ui | Fast, accessible primitives styled to Figma tokens |
| @tanstack/react-query | web, admin | Server state, invalidated by realtime events |
| react-hook-form, zod | web, admin, contracts | Forms + shared validation |
| hono, @hono/zod-openapi | api | Small fast API, OpenAPI from Zod |
| drizzle-orm, drizzle-kit, @neondatabase/serverless | db | Typed SQL, migrations, Neon driver with transactions |
| inngest | api | Jobs and cron |
| ably | api, web, admin | Realtime |
| resend, @react-email/components | api | Email |
| @react-pdf/renderer | api | Receipts and statements |
| pino | api | Structured logs with redaction |
| @sentry/nextjs, @sentry/node | all | Errors |
| vitest, fast-check | all | Unit + property tests |
| @playwright/test | e2e | End-to-end tests |
