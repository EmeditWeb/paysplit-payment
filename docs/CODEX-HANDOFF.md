# Handoff to Codex: build every PaySplit screen from Figma

You own the **look** of PaySplit: every screen in the Figma file, on desktop and mobile web.
Claude owns the **data**: the API, database, auth, payments, KYC and realtime. Claude will connect your screens to
real data as each backend milestone lands. This document is the contract between the two of you, so the screens can
be wired without being rebuilt.

## 1. The Figma file

- Link: https://www.figma.com/design/hMRJjLhtTHnNJ37cShiWlm/PaySplit--Copy-
- File key: `hMRJjLhtTHnNJ37cShiWlm`. Connect the Figma MCP server in Codex and read frames with it, so you work from
  the real layers, spacing and assets, not from screenshots.
- Node map of every flow, frame and modal: [FIGMA.md](FIGMA.md). Start there.

| Figma page                  | Node | What you build from it                                        |
| --------------------------- | ---- | ------------------------------------------------------------- |
| Landing Page                | 1:2  | Marketing page `/` (frame 6418:11594)                         |
| Web App design (1440w)      | 1:8  | All customer web screens, plus admin in section 6649:8611     |
| App Design (mobile, 390w)   | 1:9  | **The mobile layout** of the same web screens (see section 4) |
| Style Guide / Design system | 1:5  | Tokens and components: buttons, nav, progress bars, cards     |
| Icons                       | 1:7  | Iconsax (vuesax) set                                          |
| Design Walkthrough          | 1:10 | The designer's reasoning. Read it once before starting        |

**Fidelity bar:** at 1440px wide each screen should be hard to tell apart from its frame. Use the exported Figma
assets (images, logos, illustrations) in the same positions; never redraw or substitute them.

## 2. Repo and how to run it

- Windows path: `C:\dev\paysplit-payment` (kept short on purpose; long paths break the native binaries).
- pnpm 11 + Turborepo. `pnpm install`, then:

| Command                                       | What it does                            |
| --------------------------------------------- | --------------------------------------- |
| `pnpm --filter @paysplit/web dev`             | Customer web on http://localhost:3000   |
| `pnpm --filter @paysplit/admin dev`           | Admin on http://localhost:3001          |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | Must all pass before you hand work back |

- Stack: **Next.js 16** (App Router, Turbopack), React 19, **Tailwind CSS 4**, TypeScript 5.9, Biome for lint and format.
  Next 16 differs from older versions: read `node_modules/next/dist/docs/` before using a Next API you are unsure of.
- Design tokens (Figma colours, Inter, radius) live in `packages/ui/src/tokens.css` as a Tailwind `@theme`. Use the
  token classes (`bg-primary-500`, `text-gray-700`, `rounded-sm` …). Add a token there rather than hard-coding a hex
  value that appears more than once.
- Shared components go in `packages/ui/src` and are exported from `packages/ui/src/index.ts`.
  Already there: `Brand`, `Button` / `buttonClass`, `StatusPage` (404 and error screens).
- Don't add icon, form or component packages: icons are exported from Figma and forms are plain HTML. `next/font/local`
  is fine for Switzer (used in some footers; not on Google Fonts). Ask before adding anything else, and add every new
  package to `DEPENDENCIES.md` with one line on why.

## 3. Where your code goes, and what you never touch

```
packages/ui/src/                    shared components (inputs, modals, top nav, cards, tables, charts, badges)
apps/web/src/screens/<flow>/        one component per screen, e.g. screens/dashboard/dashboard-screen.tsx
apps/web/src/screens/<flow>/fixtures.ts   sample data for that flow, typed with the screen's props
apps/web/src/app/**/page.tsx        thin route files that render a screen with fixtures (Claude swaps in real data)
apps/admin/src/screens/ …           same pattern for admin
apps/*/public/<flow>/               exported Figma assets
```

**Do not edit:** `apps/api`, `packages/db`, `packages/contracts`, `packages/domain`, `.env*`, `scripts/`,
`.github/`, `turbo.json`. If a screen seems to need a change there, write it down in your hand-back notes instead.

## 4. Mobile

The web app must work well on phones. Do not shrink the desktop layout. For each web screen, use the matching
screen in the mobile app design (page 1:9, 390px wide) as the small-screen layout: its navigation, stacking, card
sizes and spacing. Breakpoints:

- below 768px: the mobile design
- 768px to 1279px: a sensible in-between (usually the mobile structure with more room, or desktop with fewer columns)
- 1280px and up: the desktop design

Check every screen at 390, 768, 1024 and 1440 wide. No horizontal scrolling, tap targets at least 44px, and text
that never overlaps an image.

## 5. The contract: how Claude will plug in data

Follow this exactly. It is what lets Claude wire a screen in minutes instead of rewriting it.

1. **Screens are presentational.** A screen component gets everything through props and reports user actions through
   callback props. No `fetch`, no API calls, no timers, no `setInterval`, no polling of any kind inside screens.
   Local UI state (open modal, selected tab, show password) is fine.
2. **Props use the API's data shapes**, so real responses drop straight in:
   - Money: `{ amountMinor: number; currency: "NGN" }`. Integer kobo (`85000000` is ₦850,000.00). Never floats,
     never pre-formatted strings. Format for display with one shared `formatMoney` helper in `packages/ui`.
   - Percentages: `basisPoints: number` (`2500` = 25%). Format with a shared helper.
   - IDs: UUID strings. Dates: ISO-8601 UTC strings (`createdAt`). Format in the component.
   - Lists: `{ data: T[]; nextCursor: string | null }`. "Load more" calls an `onLoadMore` prop.
   - Property names camelCase. Use the same name for the same thing everywhere: `wallets`, `beneficiaries`,
     `splitRules`, `splitRuns`, `transactions`, `salaryAccount`.
3. **Every screen handles five states** through props: `default`, `loading` (skeletons in the Figma style), `empty`,
   `error` (message plus a retry callback), and `success` where an action completes. Where Figma does not draw a
   state, design it in the same style and say so in your notes.
4. **Forms** take `onSubmit(values)` and `errors?: Record<string, string>` (field errors from the server) props, plus a
   `submitting` boolean. Claude adds the Zod validation that the API also uses. Field `name`s should match the
   property names in point 2.
5. **Fixtures** for each flow live in `fixtures.ts` next to the screen and cover every state, so each state can be
   checked by swapping the fixture in `page.tsx`.
6. **Auth screens** (sign up, sign in, verify email, forgot and reset password) are custom UI from Figma. Claude
   connects them to Clerk. Do not install Clerk or use its prebuilt components.

## 6. Routes

Use these URLs so links work once everything is connected.

**Customer web (`apps/web`)**

| Route                                                                          | Figma flow               |
| ------------------------------------------------------------------------------ | ------------------------ |
| `/`                                                                            | Landing page             |
| `/sign-up`, `/sign-in`, `/verify-email`, `/forgot-password`, `/reset-password` | Authentication           |
| `/kyc` (steps as nested routes or one stepper)                                 | KYC                      |
| `/setup` (Income, Wallets, Recipients, Rule)                                   | Setup checklist          |
| `/dashboard`                                                                   | Dashboard                |
| `/transactions`, `/transactions/[id]` (receipt)                                | Transactions             |
| `/destinations` (wallets and beneficiaries), `/destinations/wallets/[id]`      | My Wallet / Destinations |
| `/split-rules`                                                                 | Split Rules              |
| `/analytics`                                                                   | Analytics                |
| `/settings` (profile, security, devices)                                       | Profile and Settings     |

**Admin (`apps/admin`)**

| Route                   | Figma frame                |
| ----------------------- | -------------------------- |
| `/sign-in`              | Admin Login 6640:7833      |
| `/`                     | Admin Dashboard 6464:17770 |
| `/users`, `/users/[id]` | Manage Users               |
| `/salaries`, `/audit`   | No frame yet               |
| `/settings`             | Settings 6464:20118        |

Modals stay modals (a component with `open` and `onClose` props), not routes.

Existing work: Claude's first versions of the landing page (`apps/web/src/app/page.tsx`) and the admin login
(`apps/admin/src/app/page.tsx`, `login-form.tsx`) are yours to replace. Move the admin login to `/sign-in`.

## 7. Order of work

Build in this order. It follows the backend milestones, so Claude can wire each flow soon after you finish it.

1. Shared components from the Style Guide: inputs, select, checkbox, modal, top nav (desktop and mobile), cards,
   progress steppers (KYC, setup), table, badge/status chip, empty state, skeleton, toast.
2. Landing page, then the Authentication flow and modals.
3. KYC flow and modal.
4. Setup checklist.
5. Destinations (wallets, beneficiaries, create wallet, modals) and Split Rules.
6. Dashboard (including cash-flow chart and salary partition donut), Transactions and receipt.
7. Analytics, Profile and Settings (including devices).
8. Admin: login, dashboard, manage users, settings.

Hand back after each numbered step, not at the end.

## 8. House rules

- **Copy:** plain, human wording. **Never use the em dash character** anywhere: UI text, code comments, docs,
  commit messages. Use a comma, colon or full stop.
- **Commits:** small and descriptive. No AI attribution of any kind: no `Co-Authored-By` lines for any assistant,
  no "Generated with" footers. Push as the `EmeditWeb` GitHub account.
- **Branches:** work on a branch per step (`screens/auth`, `screens/kyc` …) and open a pull request into `main`.
  CI (lint, typecheck, tests, build) must pass.
- **No dead code:** replace a screen in place; no `-v2` copies or unused variants left behind.
- **Accessibility:** real buttons and links, labels on every input, visible focus states, alt text on meaningful
  images (empty alt on decorative ones), colour contrast as in Figma.
- **Never commit** `CLAUDE.md`, `.env`, or `.env.keys`.

## 9. Hand-back checklist (per step)

- [ ] Each screen compared with its Figma frame at 1440 and with the mobile frame at 390.
- [ ] Every state from section 5 renders from fixtures.
- [ ] Prop types follow section 5; no data fetching or timers in screens.
- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm build` pass.
- [ ] PR description lists: screens built, routes, components added, any state not in Figma that you designed, and
      anything that needs a backend or contract change.

## Since 2026-12-11

- Two-factor is our own, not Clerk's. `live/two-factor.tsx` feeds `TwoFactorScreen` and the sign-in step.
- Wallets, beneficiaries and rules are open before verification, so don't lock those buttons. `useGate` is only for exports and moving money.
- Payments show in the corner through `usePayments()` in `live/payments.tsx`. Don't keep a window open while one is sent.
