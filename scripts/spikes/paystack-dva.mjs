// M0 spike: can Paystack test mode give a customer a dedicated virtual account (the salary account)?
// Run: pnpm exec dotenvx run -q -f .env -- node scripts/spikes/paystack-dva.mjs
// Prints only non-secret fields. Uses a made-up test customer.
const key = process.env.PAYSTACK_SECRET_KEY;
if (!key?.startsWith("sk_test_")) throw new Error("PAYSTACK_SECRET_KEY must be a test key");

async function paystack(path, init = {}) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json();
  return { status: res.status, body };
}

const providers = await paystack("/dedicated_account/available_providers");
console.log(
  "providers:",
  providers.status,
  providers.body.message,
  (providers.body.data ?? []).map((p) => p.provider_slug),
);

const email = `spike+${Date.now()}@paysplit.test`;
const customer = await paystack("/customer", {
  method: "POST",
  body: JSON.stringify({ email, first_name: "Ada", last_name: "Spike", phone: "+2348000000000" }),
});
console.log("customer:", customer.status, customer.body.message, customer.body.data?.customer_code);

const dva = await paystack("/dedicated_account", {
  method: "POST",
  body: JSON.stringify({ customer: customer.body.data?.customer_code, preferred_bank: "test-bank" }),
});
const a = dva.body.data;
console.log("dedicated account:", dva.status, dva.body.message);
if (a)
  console.log(
    "  bank:",
    a.bank?.name,
    "| number:",
    a.account_number,
    "| name:",
    a.account_name,
    "| active:",
    a.active,
  );
