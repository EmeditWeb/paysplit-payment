# Working on PaySplit

## Mandatory financial engineering rules

Before implementing or changing any feature that involves money, read
[docs/FINANCIAL_RULES.md](docs/FINANCIAL_RULES.md). Treat the approved rules as mandatory.

For every money change:

1. Name the financial rules affected.
2. State the expected financial outcome before building it.
3. Keep double-entry accounting and financial history intact.
4. Keep authorization and idempotency intact.
5. Add regression tests for the changed behaviour.
6. Check balances before and after each money movement.
7. Report failed, skipped and not-run tests separately.
8. Never silently change an approved financial rule.
9. Ask the product owner when the financial behaviour is unclear.
10. Never turn on real-money processing without explicit approval.

Financial correctness comes before finishing a feature.
