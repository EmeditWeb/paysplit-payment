# Data model

Schema source: [`packages/db/src/schema.ts`](../packages/db/src/schema.ts). Migrations: `packages/db/migrations`.
Money is always `bigint` kobo. Percentages are basis points (10% = 1000). Members are keyed by their Clerk user id.
Each also has a random 9-digit `account_id`, which is what people see and quote, and an optional unique `username`
(`username_changed_at` holds when it last changed: the next change waits 6 months). The
row is created on the member's first visit after signing up.
`notification_preferences` holds only the switches a member changed; the defaults live in `packages/contracts/src/me.ts`.

```mermaid
erDiagram
  members ||--o| salary_accounts : "has one"
  members ||--o| payment_cards : "has one"
  members ||--o{ wallets : owns
  members ||--o{ beneficiaries : owns
  members ||--o{ split_rules : owns
  wallets ||--o| split_rules : "at most one rule"
  beneficiaries ||--o| split_rules : "at most one rule"
  members ||--o{ salary_payments : receives
  salary_payments ||--o| split_runs : "one auto run"
  members ||--o{ split_runs : runs
  split_runs ||--o{ split_items : "one per rule"
  split_rules ||--o{ split_items : produces
  members ||--o{ ledger_accounts : "salary, wallets"
  journal_entries ||--|{ postings : "sum to zero"
  ledger_accounts ||--o{ postings : "balance from"
  split_runs ||--o{ journal_entries : records
  members ||--o{ notifications : "bell"
  members ||--o{ files : uploads
  members ||--o{ kyc_checks : "verifies with"
```

## Tables

| Table                                                          | What it holds                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `members`                                                      | One row per member, created the first time the API sees their Clerk user. Holds the salary source      |
| `two_factor`, `two_factor_backup_codes`, `two_factor_sessions` | The encrypted authenticator key, hashes of unused backup codes, and the sign-ins that gave a code      |
| `salary_accounts`                                              | The member's dedicated account number at the payment provider                                          |
| `payment_cards`                                                | One virtual card per member: brand, last 4, expiry, provider. Never the full number                    |
| `wallets`                                                      | Internal pots (name, category, optional target, accent). Balance comes from the ledger                 |
| `beneficiaries`                                                | External bank accounts, with the account name the bank returned                                        |
| `split_rules`                                                  | One per destination: name, fixed amount **or** a percentage, priority 1 to 10, draft/active/paused     |
| `provider_events`                                              | Raw webhooks, unique per provider event id                                                             |
| `salary_payments`                                              | Confirmed salary credits, unique per provider reference                                                |
| `split_runs`                                                   | One split: automatic (for a salary payment) or a member's Run Now                                      |
| `split_items`                                                  | One line per rule in a run: wallet allocation, payout (with transfer reference), or skip               |
| `ledger_accounts`                                              | `salary:<member>`, `wallet:<wallet>`, `system:provider_clearing`, `system:payout_in_flight`            |
| `journal_entries`                                              | One money movement, unique reference                                                                   |
| `postings`                                                     | The lines of an entry. Positive is a debit, negative a credit                                          |
| `notifications`                                                | What the bell shows: title, text, read or not. Written in the same transaction as the money it reports |
| `files`                                                        | Uploaded files (profile photos), bytes in Vercel Blob                                                  |
| `kyc_checks`                                                   | One per BVN/NIN attempt: masked, hashed and encrypted number, face check tries and the decision        |

## Guarantees the database enforces

These hold even if application code has a bug, because Postgres refuses the write.
They are tested against Neon in `packages/db/src/ledger.db.test.ts`.

| Guarantee                                 | How                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Every entry balances                      | Deferred constraint trigger: postings per entry sum to zero at commit                              |
| The ledger is append-only                 | Triggers refuse UPDATE, DELETE and TRUNCATE on entries and postings                                |
| The activity log can't be rewritten       | A trigger refuses UPDATE; DELETE only after 90 days, or for a member being erased (migration 0018) |
| A movement is recorded once               | Unique `journal_entries.reference`                                                                 |
| Cached balances match postings            | A trigger moves `ledger_accounts.net_debit_kobo` with each posting                                 |
| A salary is split automatically once      | Partial unique index on `split_runs(salary_payment_id)` where kind auto                            |
| A webhook is processed once               | Unique `provider_events(provider, event_id)`                                                       |
| A payout is sent once                     | Unique `split_items.transfer_reference`, reused on every retry                                     |
| A rule has one destination and one amount | `num_nonnulls(...) = 1` checks                                                                     |
| Amounts and percentages are in range      | Checks: fixed > 0, basis points 1 to 10000, priority 1 to 10                                       |
| One ID number verifies one member         | Partial unique index on `kyc_checks(id_number_hash)` where approved                                |
| ID numbers are never stored readable      | Check: `id_number_masked` must have the masked shape                                               |
| A member has one card                     | `payment_cards` has one row per member                                                             |
| KYC statuses are known values             | Checks on `members.kyc_status` and `kyc_checks.status`                                             |

## How money moves through the ledger

Member money (salary, wallets, payouts in flight) is credit-normal: a credit raises the balance.
`provider_clearing` is the money held at the provider, so it is debit-normal.
At every moment, what we owe members equals what the provider holds for them.

| Movement           | Debit             | Credit            |
| ------------------ | ----------------- | ----------------- |
| Salary received    | provider_clearing | salary            |
| Allocate to wallet | salary            | wallet            |
| Reserve a payout   | salary            | payout_in_flight  |
| Payout succeeded   | payout_in_flight  | provider_clearing |
| Payout failed      | payout_in_flight  | salary            |
| Wallet to salary   | wallet            | salary            |

The entry builders live in `packages/domain/src/ledger.ts` and refuse anything unbalanced before it reaches the
database.
