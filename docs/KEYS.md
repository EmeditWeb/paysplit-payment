# Getting the keys

Every service PaySplit uses has a free tier or a free sandbox. This guide walks through creating each account and
finding each key. Sections are added as milestones need them.

## How to store a key safely

Never paste a key into chat, a commit, or a file by hand. Use the secrets command from the repo root:

```bash
pnpm secrets:set                     # shows which keys are missing, then asks for one
pnpm secrets:set CLERK_SECRET_KEY    # or name the key directly
pnpm secrets:check                   # lists which keys are set (never shows values)
```

The value is typed into a hidden prompt and saved **encrypted** in `.env` using [dotenvx](https://dotenvx.com).
The private key that can decrypt it is written to `.env.keys`. Both files are git-ignored and stay on your machine.

> Back up `.env.keys` somewhere safe, such as a password manager. Without it, the values in `.env` can't be read and
> you would need to set them again.

Production keys for the live site go into Vercel separately (covered in the deployment section).

---

## Milestone 0

### 1. Neon (database) → `DATABASE_URL`

1. Go to <https://console.neon.tech> and sign up (signing in with GitHub is quickest).
2. Click **New project**.
   - Project name: `paysplit`
   - Postgres version: the default (latest)
   - Region: **AWS Europe Central 1 (Frankfurt)**. It's the closest region to Nigeria, and the API on Vercel will run there too.
3. Click **Create project**.
4. On the project dashboard, click **Connect**.
5. In the dialog, keep branch `main`, database `neondb`, and the default role. Make sure **Connection pooling** is **on**.
6. Copy the connection string. It starts with `postgresql://` and contains `-pooler` in the host name.
7. Run `pnpm secrets:set DATABASE_URL` and paste it.

### 2. Clerk (sign-in) → `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`

1. Go to <https://dashboard.clerk.com> and sign up.
2. Click **Create application**.
   - Name: `PaySplit`
   - Sign-in options: turn on **Email** only (turn off Google and others for now).
3. Click **Create application**.
4. In the left menu open **Configure → User & authentication**:
   - **Email**: make sure "Sign-up with email" is on and **Verify at sign-up** uses **Email verification code**.
   - **Password**: turn on "Sign-up with password".
   - **First and last name** (under **User model** or **Personal information**): turn **on** and mark **required**.
     The PRD requires first and last name at sign-up.
5. Open **Configure → API keys**. Pick **Next.js** if asked for a framework.
6. Copy the **Publishable key** (`pk_test_...`) and run `pnpm secrets:set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
7. Copy the **Secret key** (`sk_test_...`) and run `pnpm secrets:set CLERK_SECRET_KEY`.
8. Optional, for sign-ins and sign-outs in the activity log (`CLERK_WEBHOOK_SIGNING_SECRET`): **Configure > Webhooks >
   Add Endpoint**. Endpoint URL: `https://paysplit-api.vercel.app/v1/webhooks/clerk`. Subscribe to `user.created`,
   `user.deleted`, `session.created`, `session.ended`, `session.removed` and `session.revoked`. Create it, copy the **Signing Secret**
   (`whsec_...`), run `pnpm secrets:set CLERK_WEBHOOK_SIGNING_SECRET`, and add it to the API project on Vercel.

### 3. Flutterwave (payments, test mode) → `FLUTTERWAVE_SECRET_KEY`

One provider for every money feature: salary accounts (permanent virtual accounts), pay-ins, bank lookup and
payouts. Paystack was dropped in M0 because its test mode would not issue dedicated virtual accounts.

### 3a. Paystack (account name lookup only, optional) → `PAYSTACK_SECRET_KEY`

Paystack's Resolve Account Number is free and finds real Nigerian accounts even in test mode, which Flutterwave's
sandbox can't. Test mode allows 3 real-account lookups a day. Use the **test** secret key (`sk_test_...`) from
**Settings > API Keys & Webhooks**, run `pnpm secrets:set PAYSTACK_SECRET_KEY`, and add it to the API project on Vercel.
Without it, Flutterwave's lookup is used.

1. Go to <https://app.flutterwave.com/register> and create an account. Choose **Nigeria** as the country.
   You don't need to submit business documents: test mode works straight away.
2. Make sure the switch at the top of the dashboard is on **Test mode** (not Live).
3. Open **Settings → API Keys** (on some dashboards it's under **Developers**).
4. Copy the **Secret Key**. It starts with `FLWSECK_TEST-`. Run `pnpm secrets:set FLUTTERWAVE_SECRET_KEY` and paste it
   with a right-click.
5. If the page shows a **Client ID** and **Client Secret** instead of a secret key, stop and tell me: that's
   Flutterwave's newer API and needs different key names.
6. **Payouts need two more things.** Flutterwave only sends transfers for API calls from whitelisted IP addresses:
   under **Settings**, turn on **IP Whitelisting** and add the public IPv4 address of the machine calling the API.
   Transfers must also be enabled for the API: in Test mode, open **Settings → Business Preferences → Security**,
   and under **Transfer preferences** choose **Enable Transfers via API and Dashboard**. Without it the API answers
   "merchant is not enabled to make transfers". Keep **Collections** on "API and Checkout".
7. **Webhooks (once the API is deployed).** Make a long random secret and store it with
   `pnpm secrets:set FLUTTERWAVE_WEBHOOK_HASH`. Then open **Settings → Webhooks** in Flutterwave and enter the same secret as
   the **Secret hash** and `https://paysplit-api.vercel.app/v1/webhooks/flutterwave` as the URL. Turn on retries.
   Webhooks can't reach a local machine; the test salary button works there without them.
8. If payouts stop working on your own machine, your public IP has probably changed. Update it under **IP Whitelisting**.
9. Test beneficiary accounts: Access Bank (044) `0690000031`, `0690000032`, `0690000040`. Real accounts are "not
   found" in test mode.

### 4. Dojah (KYC sandbox) → `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`

1. Go to <https://app.dojah.io/auth/signup> and create an account.
2. Once in, click **Create App** (or open the app created for you). Name it `PaySplit`.
3. Make sure you're in **Sandbox** mode (toggle near the top).
4. Open **Developers → Configuration** (sometimes labelled **API Keys**).
5. Copy the **App ID** and run `pnpm secrets:set DOJAH_APP_ID`.
6. Copy the **Secret Key** for sandbox (starts with `test_sk_`) and run `pnpm secrets:set DOJAH_SECRET_KEY`.
7. Test IDs: BVN `22222222222`, NIN `70123456789`. Real numbers are "not found" in the sandbox.
8. No widget is needed. PaySplit has its own face check screen and calls Dojah's APIs directly.

`KYC_ENCRYPTION_KEY` is not from any website: it is 32 random bytes generated on your machine and saved with
`pnpm secrets:set KYC_ENCRYPTION_KEY`. It encrypts BVN and NIN numbers in the database. Losing it makes stored numbers
unreadable, so the deployed API keeps its own copy in Vercel's encrypted environment variables.

### 5. Face++ (face reading) → `FACEPP_API_KEY`, `FACEPP_API_SECRET`

Reads each face check picture for real (how many faces, smiling, mouth open). Dojah's sandbox can't, because it
returns the same canned answer for every picture.

1. Sign up at <https://www.faceplusplus.com> (international site). The free key needs no card.
2. In the console, open **API Key**, create a free key, and run `pnpm secrets:set FACEPP_API_KEY` and
   `pnpm secrets:set FACEPP_API_SECRET`.

One face check uses 3 requests (one per picture).

### 6. Ably (live updates) → `ABLY_API_KEY`

1. Sign up at <https://ably.com> (free, no card) and create an app called `paysplit`.
2. Open its **API Keys** tab and copy a key that can **publish** and **subscribe**.
3. Run `pnpm secrets:set ABLY_API_KEY` and paste it.

Without it everything works, but an open page only shows changes made elsewhere after a reload.

### 7. Webshare (fixed address for payouts) → `PAYOUT_PROXY`

Flutterwave only accepts payouts from listed addresses, and Vercel's address changes.

1. Sign up at <https://dashboard.webshare.io/register> (free, no card) and open **Proxy List**.
2. Pick one proxy. Run `pnpm secrets:set PAYOUT_PROXY` and paste it as `address:port:user:password`. It is a secret.
3. Add that proxy's address in Flutterwave under **Settings → IP Whitelisting**.
4. Add `PAYOUT_PROXY` to the `paysplit-api` project on Vercel as a **Secret**, then redeploy.

### 7a. ZeptoMail (email) → `SMTP_PASSWORD`, `EMAIL_FROM`

Talent Nation's role brief gives an SMTP login for ZeptoMail. `SMTP_PASSWORD` is its password (the user name is always
`emailapikey`). `EMAIL_FROM` is the sender, for example `PaySplit <noreply@talentnation.ai>`; it must be on a domain
verified in that ZeptoMail account. Without them, emails wait in the queue and are sent once the keys are added.

### 8. Vercel (hosting): no key in `.env`

1. Go to <https://vercel.com/signup> and sign up **with GitHub, using the EmeditWeb account**.
2. When asked, allow Vercel to access the `EmeditWeb/paysplit-payment` repository (you can choose "Only select repositories").
3. Then tell me it's done. I'll run `npx vercel login` in a terminal; it opens your browser to confirm, so no token is
   pasted anywhere.

---

When you've finished, run `pnpm secrets:check` and tell me which keys show `[set]`. I can't and won't look at the values.
