// M0 spike: Paystack test mode for the payout side (bank list, account-name lookup, recipient, transfer).
// Run: pnpm exec dotenvx run -q -f .env -- node scripts/spikes/paystack-transfers.mjs
// Test mode only: no real money moves. Prints only non-secret fields.
const key = process.env.PAYSTACK_SECRET_KEY;
if (!key?.startsWith("sk_test_")) throw new Error("PAYSTACK_SECRET_KEY must be a test key");

async function paystack(path, init = {}) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  return { status: res.status, body: await res.json() };
}

const banks = await paystack("/bank?country=nigeria&perPage=200");
console.log("banks:", banks.status, (banks.body.data ?? []).length, "banks");

const resolve = await paystack("/bank/resolve?account_number=0001234567&bank_code=058");
console.log("name lookup:", resolve.status, resolve.body.message, resolve.body.data?.account_name ?? "");

const recipient = await paystack("/transferrecipient", {
  method: "POST",
  body: JSON.stringify({
    type: "nuban",
    name: "Spike Recipient",
    account_number: "0001234567",
    bank_code: "058",
    currency: "NGN",
  }),
});
console.log(
  "recipient:",
  recipient.status,
  recipient.body.message,
  recipient.body.data?.recipient_code ?? "",
);

const balance = await paystack("/balance");
console.log(
  "balance:",
  balance.status,
  (balance.body.data ?? []).map((b) => `${b.currency} ${b.balance}`).join(", "),
);

const reference = `spike-${Date.now()}`;
const transfer = await paystack("/transfer", {
  method: "POST",
  body: JSON.stringify({
    source: "balance",
    amount: 10000,
    recipient: recipient.body.data?.recipient_code,
    reference,
    reason: "PaySplit spike",
  }),
});
console.log("transfer:", transfer.status, transfer.body.message, transfer.body.data?.status ?? "");

const verify = await paystack(`/transfer/verify/${reference}`);
console.log("verify by our reference:", verify.status, verify.body.message, verify.body.data?.status ?? "");
