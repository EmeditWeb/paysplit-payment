# PaySplit financial rules

Approved by the product owner · 15 December 2026 · Code baseline `be7cb8b` · NGN, test mode only

## For anyone changing money code

Read this document before changing any path that calculates, authorizes, records, displays or reconciles money. Name
the rule IDs your change affects in its summary. Keep the baseline rules unless the owner explicitly changes them. If
two rules conflict, describe the conflict with a concrete amount and ask the owner before changing the financial
outcome.

**Baseline** is the intended behaviour found in the code. It doesn't certify that every path enforces it.
**Proposed** marks an extra safeguard not built yet. **Decisions** in section 5 are approved; those marked "not built
yet" describe the target. Build them only when the owner asks, and keep today's behaviour until then.

## 1. Amounts and accounting

**F01 · Baseline: count in kobo.** Use NGN and whole kobo. ₦1 equals 100 kobo. Accept positive, safe integer amounts
for money movements. Use bigint for ledger math. Reject zero, negative, fractional, non-numeric and unsafe values
before writing. A signed posting or a displayed debit may be negative. A zero balance is valid. Apply each operation's
own ceiling even when a larger amount passes general validation.

**F02 · Baseline: balance every journal entry.** Every entry needs a unique reference and at least two non-zero
postings. Debits are positive and credits are negative. The signed sum must be exactly zero. Provider clearing grows
with a debit. Member salaries, wallets and pending payouts grow with a credit.

| Event                 | Debit             | Credit                 |
| --------------------- | ----------------- | ---------------------- |
| Confirmed salary      | Provider clearing | Member salary          |
| Allocate to wallet    | Member salary     | Member wallet          |
| Return wallet funds   | Member wallet     | Member salary          |
| Internal transfer     | Sender salary     | Recipient salary       |
| Reserve bank payout   | Member salary     | Payout in flight       |
| Bank confirms success | Payout in flight  | Provider clearing      |
| Bank confirms failure | Payout in flight  | Original member salary |

Both sides use exactly the same amount. Under this model, the provider clearing balance equals the total of all
salary balances, wallet balances and payouts in flight. Compare that internal equality separately with the provider's
records. Fees, taxes, chargebacks, overdrafts, other currencies or a new account type need an approved posting model
and a revised reconciliation equation first.

**F03 · Baseline: preserve history.** Journal entries and postings are append-only. Correct an error with a new
balanced entry. Never edit a posted amount, delete history or adjust a cached balance to hide a discrepancy.
**Proposed:** link each correction to its original entry and record the reason, approving person and time.

**F04 · Baseline: prevent double spending.** Lock affected balances in a consistent order, check available funds under
the lock and commit all related changes together. If any required write fails, roll back the whole change. Salary and
wallet balances never go below zero. A reservation reduces spendable money at once. A notification failure after
commit never causes money to move again.

## 2. Who can move money

**F05 · Baseline: authority comes from the server.** Ownership comes from the signed-in member. Check ownership of
every wallet, rule and beneficiary used in a split. Scope transactions, receipts and statements to that member. Ignore
or reject ownership, approval, role and balance fields sent by the client. Permission to view a member's records gives
no authority to spend their money.

**F06 · Baseline: manual actions differ from automation.** Send, Run Now and wallet-to-salary moves need approved
identity checks and the member's payment PIN, plus two-factor authentication on the session when it's turned on. Five
wrong PINs lock payments for 30 minutes across sessions; the authorized PIN reset clears the lock. A confirmed salary
can run active rules without a fresh PIN. Draft and paused rules never run. Staff can't approve their own identity.

**F07 · Baseline: resolve the recipient.** Internal transfers move money between two different approved members'
salary accounts. Resolve the username or account ID to a member before checking for a self-transfer. The limit is
₦1,000,000 per internal transfer, separate from the general input ceiling. **Proposed:** tie the confirmation to the
resolved recipient, amount and currency; if the destination changes before sending, ask again.

## 3. Salary and split behaviour

**F08 · Baseline: a payday is a forecast.** An expected salary, payday or notification never creates money. Confirm the
pay-in with the provider before crediting, and use the confirmed amount. Deduplicate by provider payment across
webhooks, retries and the daily check. One payment gives at most one salary credit and one automatic split. Use Lagos
dates. A payday past the end of a month falls on its last day.

**F09 · Partly baseline: check where the money went.** _Baseline:_ a salary is credited only to a member who has a
salary account that PaySplit opened with the same provider; otherwise it's refused and logged. _Proposed:_ also match
the payment to that exact receiving account number, require a successful final status, NGN, a positive amount and a
unique provider transaction, and hold unclear or conflicting payments for review. Never decide the owner from a
reference string alone. A member's expected salary is never the amount to credit.

**F10 · Baseline: apply rules the same way every time.** Active rules only. Priority 1 runs first and 10 last. Ties go
to the older rule, then the rule ID. Each rule asks for a fixed positive kobo amount or 1 to 10,000 basis points.
Percentages always come from the original confirmed salary, also in Run Now.

```text
requested kobo = floor(original salary kobo × basis points / 10,000)
available at start = sum of allocations + remainder
```

Skip a request that rounds to zero or is more than what's left. Record why, continue with later rules and leave every
unallocated kobo in salary. Never part-fund a rule, round up, or quietly rescale percentages.

Bank transfers start at ₦100 (10,000 kobo), because Flutterwave refuses less. Refuse a smaller fixed amount when the
rule is saved. Skip any bank payout that works out smaller, record it as `below_minimum`, and tell the member. Wallets
have no minimum. Approved by the product owner on 20 December 2026.

**F11 · Baseline: what each run can use.** An automatic run starts with the newly confirmed payment. Run Now uses the
latest salary as its percentage base and the current spendable salary balance as its budget, which may include older
money, transfers in and wallet returns (see D1). A rule already allocated, queued, in flight or settled for that salary
never pays again. A skipped or reversed rule can run again. If nothing qualifies, return a conflict and move nothing.

## 4. Retries, payouts and recovery

**F12 · Baseline: one instruction, one effect.** Retries of a transfer or wallet move keep the same idempotency key,
scoped to the member and the operation. A repeat never creates a second posting. The salary and rule together prevent
duplicate split allocations. **Proposed:** store the original request and result, refuse a reused key with different
details, and return the original result for an identical retry without repeating activity entries or notifications.

**F13 · Baseline: reserve before sending.** Commit the reservation and queued payout together. Only one worker can
claim a queued payout. Keep one provider reference across retries of the same payout. A timeout or unclear answer
leaves the money reserved until reconciliation. Confirm the provider's outcome before settling or reversing. A
confirmed failure returns exactly the reserved amount to the original salary account, once. A new retry after a
reversal is a separate payout.

**F14 · Proposed: contradictory outcomes.** A late success after a reversal, or a failure after settlement, opens a
reconciliation case. Keep both reports and the original history. Stop automatic retries of that item until resolved.
Any money that must move needs an approved, traceable correction.

**F15 · Baseline: reconcile and report accurately.** Check for missed pay-ins, outstanding payouts and differences
between cached balances and postings, and surface them. Statements use inclusive Lagos dates and satisfy opening
balance plus signed movements equals closing balance. Show reservations, reversals and final outcomes accurately.
Receipts refer only to the member's own transaction and show its real status.

**F16 · Proposed: reconcile with outside evidence.** Compare provider totals and references with internal clearing and
payout records. Track unresolved differences by amount, age and owner. Keep a recovery checkpoint so an outage longer
than the 3-day pay-in lookback can't leave payments unreconciled.

**F17 · Proposed: keep simulation separate.** Test salaries, simulated paydays, fake providers and test cards work only
in test mode. Real-money mode must refuse to start if a simulated money path is on. Automated tests never use
production keys, real customer data or hosted payment accounts.

## 5. Owner decisions (approved 15 December 2026)

| ID  | Question                                                                                                                 | Decision                                                                                                                                                                                    | Status                   |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| D1  | Run Now can use older money. A ₦30,000 rule can take ₦10,000 from the newest salary plus ₦20,000 already in the account. | Before the PIN, show where the money comes from (for example "₦10,000 from this salary, ₦20,000 from your balance") and ask for clear confirmation when older money is used.                | Built                    |
| D2  | Each percentage is capped at 100%, but together they can go over.                                                        | Refuse active percentage rules that add up to more than 100%. Warn when fixed amounts plus percentages go over the expected salary. Keep skipping in priority order when real pay is lower. | Not built yet            |
| D3  | Two payments in a month run the split twice, including a fixed rent rule.                                                | Keep running per payment. Later, offer a "once per Lagos month" option for recurring bills.                                                                                                 | Current behaviour kept   |
| D4  | Rules saved before identity approval become active after it.                                                             | The member confirms their first automatic plan, and any new bank beneficiary or big increase in a payout. Record the version they accepted.                                                 | Not built yet            |
| D5  | Only a ₦1,000,000 per-transfer cap exists.                                                                               | Set limits per operation and verification level, with rolling or calendar windows and how reservations count, before any real money.                                                        | Needed before real money |
| D6  | No rules yet for fees, refunds after settlement, chargebacks or manual adjustments.                                      | Keep them switched off until the owner approves who pays, how they post, who can authorize them and what the member sees.                                                                   | Switched off             |

## 6. Required outcomes

| Case                                                                                | Required outcome                                                                                                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| ₦100,000 arrives. In order: save 20%, pay ₦90,000 rent, save ₦5,000.                | ₦20,000 saved, rent skipped in full, ₦5,000 saved, ₦75,000 left in salary.                                                                |
| 10,001 kobo arrives with three rules of 3,333 basis points.                         | 3,333 kobo to each, 2 kobo left in salary.                                                                                                |
| ₦1,000 arrives. Send 5% to a bank, save ₦10 in a wallet.                            | The ₦50 bank transfer is skipped, ₦10 is saved, ₦990 is left in salary. Nothing is sent to the bank.                                      |
| The webhook and the daily check find the same payment.                              | One salary credit and at most one automatic run, whichever arrives first.                                                                 |
| Two ₦6,000 transfers compete for ₦10,000.                                           | Exactly one succeeds. The sender keeps ₦4,000. Recipients get ₦6,000 in total.                                                            |
| A transfer succeeds but the response is lost; the member retries with the same key. | One debit, one credit, one outcome.                                                                                                       |
| A ₦30,000 payout from ₦100,000 times out.                                           | ₦70,000 spendable, ₦30,000 in flight. Success clears it. Confirmed failure restores ₦100,000. Repeating either final event moves nothing. |
| A member returns money from a wallet after a rule paid, then taps Run Now.          | That rule doesn't pay a second time for that salary.                                                                                      |
| One required posting fails.                                                         | No partial entry, changed balance or completed status survives.                                                                           |

## 7. Evidence for any money change

1. Name each affected rule and state the expected outcome in kobo before editing. Say whether it touches existing
   balances, queued payouts or past statements.
2. Add a regression test for each changed behaviour: domain tests for arithmetic, API tests with fakes for
   authorization and requests, and real-database tests (always rolled back) for balances, rollback, constraints and
   contention.
3. Prove claims about simultaneous spending with separate connections. A batch on one connection proves nothing about
   races; if that can't be tested, say it's unverified.
4. Report exactly what ran, passed, failed, was skipped and didn't run. Include balances and posting counts before and
   after for money tests. Skipped database tests never count as passed.
5. Never weaken an invariant, delete a failing assertion, rewrite posted history or turn on live payments to make a
   test pass. Ask the owner when the right outcome is unclear.

## Code references

- Accounting and splits: `packages/domain/src/ledger.ts`, `packages/domain/src/split.ts`, `packages/domain/src/payday.ts`
- Input limits: `packages/contracts/src/common.ts`, `packages/contracts/src/split.ts`, `packages/contracts/src/money.ts`
- Authorization and PIN: `apps/api/src/routes/session.ts`, `apps/api/src/routes/money.ts`, `apps/api/src/payment-pin-store.ts`
- Rule activation and storage: `apps/api/src/split.ts`, `apps/api/src/split-store.ts`
- Credits, transfers, payouts and reconciliation: `apps/api/src/money.ts`, `apps/api/src/money-store.ts`, `packages/db/src/schema.ts`
- Tests: `packages/domain/src/split.test.ts`, `apps/api/src/money.db.test.ts`, `apps/api/src/routes/review.test.ts`, `apps/api/src/review.db.test.ts`
