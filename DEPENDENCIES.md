# Dependencies & Services

Every service and package, and why it's here. This feeds the required tool-choice writeup
([docs/TOOL-CHOICES.md](docs/TOOL-CHOICES.md)). Remove a row when the dependency is removed.

Status: ✅ installed and in use · 🟡 chosen, arrives in a later milestone

## External services (free tiers)

| Service               | Used for                                                   | Status           |
| --------------------- | ---------------------------------------------------------- | ---------------- |
| GitHub + Actions      | Repo and CI (lint, typecheck, tests, build)                | ✅               |
| Figma (MCP connector) | Design source of truth                                     | ✅               |
| Neon                  | Postgres                                                   | ✅               |
| Clerk                 | Auth (users and admins)                                    | ✅               |
| Flutterwave (test)    | Salary accounts, pay-ins, bank lookup, transfers, webhooks | 🟡 transfers off |
| Dojah (sandbox)       | BVN/NIN lookup, live-person check, ID photo match          | ✅ sandbox       |
| Luxand.cloud          | Reads faces and expressions in face check frames           | ✅ free plan     |
| Vercel                | Hosting web, admin, API                                    | ✅               |
| Vercel Blob           | Profile photo storage (store `paysplit-avatars`, fra1)     | ✅               |
| Ably                  | Realtime push to clients (no polling)                      | 🟡 M4            |
| Resend                | Transactional email                                        | 🟡 M5            |
| Upstash Redis         | Rate limiting                                              | 🟡 M2            |
| Sentry                | Error tracking                                             | 🟡 M7            |
| Grafana k6            | Load testing                                               | 🟡 M7            |

## Packages

| Package                               | Where                 | Why                                           | Status          |
| ------------------------------------- | --------------------- | --------------------------------------------- | --------------- |
| turbo                                 | root                  | Runs tasks across the monorepo with caching   | ✅              |
| @biomejs/biome                        | root                  | Lint and format in one tool                   | ✅              |
| @dotenvx/dotenvx                      | root                  | Encrypted `.env`, hidden-input secrets script | ✅              |
| typescript (5.9)                      | all                   | Types everywhere                              | ✅              |
| vitest                                | all                   | Unit and API tests                            | ✅              |
| zod                                   | contracts, api        | Validation and the source of the OpenAPI spec | ✅              |
| hono, @hono/zod-openapi               | api                   | API framework, OpenAPI from Zod               | ✅              |
| @hono/node-server, tsx                | api                   | Local dev server with reload                  | ✅              |
| @scalar/hono-api-reference            | api                   | API docs page at `/docs`                      | ✅              |
| pino                                  | api                   | Structured logs with redaction                | ✅              |
| drizzle-orm, @neondatabase/serverless | db                    | Typed SQL, Neon driver with transactions      | ✅              |
| drizzle-kit                           | db                    | Generates and applies SQL migrations          | ✅              |
| @clerk/backend                        | api                   | Verifies session tokens, reads users          | ✅              |
| sharp                                 | api                   | Resizes and compresses photos to WebP         | ✅              |
| @vercel/blob                          | api                   | Uploads and deletes files in the Blob store   | ✅              |
| undici                                | api                   | Sends payouts through the fixed-address proxy | ✅              |
| next, react, react-dom                | web, admin, ui        | App framework                                 | ✅              |
| tailwindcss, @tailwindcss/postcss     | web, admin            | Styling with Figma tokens                     | ✅              |
| esbuild                               | contracts, db, domain | Compiles shared server packages for Vercel    | ✅              |
| fast-check                            | domain                | Property tests for the money engine           | ✅              |
| @clerk/nextjs, @clerk/backend         | web, admin, api       | Auth                                          | ✅              |
| @tanstack/react-query                 | web, admin            | Server state, refreshed by realtime events    | 🟡 not used yet |
| react-hook-form                       | web, admin            | Forms with shared Zod schemas                 | 🟡 not used yet |
| iconsax-react                         | ui                    | The Figma icon set                            | 🟡 not used yet |
| ably                                  | api, web, admin       | Realtime                                      | 🟡 M4           |
| resend, @react-email/components       | api                   | Email                                         | 🟡 M5           |
| pdfkit                                | api                   | PDF receipts and statements                   | ✅              |
| @sentry/nextjs, @sentry/node          | all                   | Errors                                        | 🟡 M7           |
| @playwright/test                      | e2e                   | End-to-end tests                              | 🟡 M7           |
