# Figma map

File: `PaySplit (Copy)`. File key `hMRJjLhtTHnNJ37cShiWlm` (read via Figma MCP).
Use the node IDs below with `get_design_context` / `get_screenshot` when building each screen.

## Pages

| Page                        | Node       | Use                                                              |
| --------------------------- | ---------- | ---------------------------------------------------------------- |
| Cover Page                  | 0:1        | not used                                                         |
| App Design (mobile, 390w)   | 1:9        | Flutter later; reference for empty states + flows missing on web |
| Web App design (1440w)      | 1:8        | **Customer web + admin** (admin lives in "Section 3")            |
| Design Walkthrough          | 1:10       | Designer's rationale (summary below)                             |
| Landing Page                | 1:2        | Marketing page, frame 6418:11594                                 |
| Style Guide / Design system | 1:5        | Colours, buttons, nav, progress components                       |
| Icons                       | 1:7        | ~6k icons, Iconsax-style categories ("Essetional", "Money", …)   |
| Designers Info              | 1148:12677 | Empty                                                            |

## Web app screens (page 1:8 → section "User Flow" 6455:16468)

| Flow                     | Frames                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Authentication           | 6239:53804, 6239:53883, 6239:54028, 6239:53956, 6239:54100 (screens) · modals 6016:25416, 6016:25789, 6016:26064, 6026:26835 |
| KYC                      | 6096:31261, 6101:32131, 6517:12778, 6101:32361, 6101:32605, 6412:10465 · modal 6101:33210                                    |
| Dashboard                | 6003:23263 (main), 6170:43282, 6170:43778, 6517:11974, 6510:11399 · modals 6170:43191, 6170:44337 · "Financial" 6510:10395   |
| Setup Checklist          | 6113:34494, 6138:36796, 6142:38264, 6148:38951, 6156:39916, 6142:37575                                                       |
| Split Rules              | 6057:29667, 6170:42046 · modals 6170:42536, 6170:42779 · 6170:43021                                                          |
| Transactions             | 6049:27749 · Receipt 6170:44388 · modal 6517:13016                                                                           |
| My Wallet / Destinations | 6049:28190, 6451:13405, 6239:54200, 6451:14445, 6245:55273 · Create Wallet 6170:44876 · modals 6170:45279, 6245:55671        |
| Profile & Settings       | 6187:45479 · 6412:11313                                                                                                      |
| Analytics                | 6211:49392                                                                                                                   |
| Landing (web)            | 6229:51699 · Overview 6229:51884                                                                                             |

## Admin screens (page 1:8 → "Section 3" 6649:8611)

| Screen                     | Frames                                                                          |
| -------------------------- | ------------------------------------------------------------------------------- |
| Admin Login                | 6640:7833                                                                       |
| Admin Dashboard / Overview | 6464:17770                                                                      |
| Manage Users               | 6464:19586, 6497:6526, 6560:14249, 6560:15035, 6560:16571, 6634:6464, 6640:8085 |
| Settings                   | 6464:20118                                                                      |

## Design system (page 1:5)

- **Font:** Inter.
- **Primary (blue):** 850 `#0F324A` · 800 `#144362` · 700 `#1F6493` · 600 `#2986C4` · **500 `#33A7F5`** (main CTA) · 400 `#5CB9F7` · 300 `#85CAF9` · 200 `#ADDCFB` · 150 `#C2E5FC` · 100 `#D6EDFD` · 50 `#EBF6FE`
- **Gray:** 850 `#323232` · 800 `#414141` · 700 `#5F5F5F` · 600 `#7C7C7C` · 500 `#9A9A9A` · 400 `#AEAEAE` · 300 `#C2C2C2` · 200 `#D7D7D7` · 150 `#E1E1E1` · 100 `#EBEBEB` · 50 `#F5F5F5`
- **Base:** black `#000000`, `#F7F7F7`, `#FBFBFB`, text charcoal `#171918`, border `#E2E3DE`
- **Accents:** red `#FF383C`, green `#34C759`, orange `#FF9538`
- **Status (from screens):** success green `#589E67` on `#EEF5F0`; danger red `#AF4B4B` on `#F7EDED`
- **Radius:** sm 12
- **Components:** Buttons (Primary / Hover / Inactive / Outline / Text link; large 56h, small 48h) · Top navigation 6917:10286 ·
  KYC progress (Profile basics → Identity → Biometric liveness) 6155:6073 · Setup progress (Income → Wallets → Recipients → Rule) 6579:13481 ·
  Dashboard cards 6081:31164

## What the design adds beyond the PRD (approved, in scope)

1. **Setup checklist (onboarding stage 2):** employer name, **monthly salary**, expected payday, first wallet, first beneficiary, first split rule.
   Monthly salary is stored as the _expected_ amount for previews/charts only; splits still use the confirmed pay-in amount.
2. **Analytics page** (web 6211:49392) and a **cash-flow chart + salary partition donut** on the dashboard.
3. **International KYC** shows passport / driver's licence options.
4. **Device management** screen (mobile profile) → maps to Clerk sessions.
5. Top nav labels: Dashboard · Transactions · Destinations (Wallets + Beneficiaries) · Split Rules.

## Gaps in the design (we build them in the same style)

- **No 404 page and no error screens** on web or mobile.
- Empty states designed only for: wallets (web: "No wallet yet"), homepage, history, beneficiaries (mobile).
- Still to build in-style: 404, global error, provider-unavailable, KYC rejected/action-required, DVA pending,
  salary awaited, split partial/failed, transfer failed/retrying, loading skeletons, admin "no test runs yet".
