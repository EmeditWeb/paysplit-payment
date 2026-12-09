// M0 spike: can Flutterwave test mode do what PaySplit needs?
//   1. bank list, 2. account name lookup, 3. a permanent virtual account (the salary account),
//   4. a temporary virtual account, 5. a payout transfer, 6. reading the transfer back.
// Run: pnpm exec dotenvx run -q -f .env -- node scripts/spikes/flutterwave.mjs
// Test mode only; prints only non-secret fields. Uses made-up customers and Flutterwave's documented test accounts.
const key = process.env.FLUTTERWAVE_SECRET_KEY;
if (!key?.startsWith("FLWSECK_TEST-")) throw new Error("FLUTTERWAVE_SECRET_KEY must be a test key");

async function flw(path, init = {}) {
  const res = await fetch(`https://api.flutterwave.com/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}
const stamp = Date.now();

const banks = await flw("/banks/NG");
console.log("1 banks:", banks.status, banks.body.message, "| count:", banks.body.data?.length);

// 044 / 0690000032 is Flutterwave's documented test account for resolution.
const resolved = await flw("/accounts/resolve", {
  method: "POST",
  body: JSON.stringify({ account_number: "0690000032", account_bank: "044" }),
});
console.log("2 resolve:", resolved.status, resolved.body.message, "|", resolved.body.data?.account_name);

const permanent = await flw("/virtual-account-numbers", {
  method: "POST",
  body: JSON.stringify({
    email: `spike+${stamp}@paysplit.test`,
    is_permanent: true,
    bvn: "22222222222",
    tx_ref: `ps-spike-perm-${stamp}`,
    firstname: "Ada",
    lastname: "Spike",
    phonenumber: "08000000000",
    narration: "Ada Spike PaySplit",
  }),
});
const p = permanent.body.data;
console.log("3 permanent account:", permanent.status, permanent.body.message);
if (p)
  console.log(
    "    bank:",
    p.bank_name,
    "| number:",
    p.account_number,
    "| ref:",
    p.order_ref,
    "| expiry:",
    p.expiry_date,
  );

const temporary = await flw("/virtual-account-numbers", {
  method: "POST",
  body: JSON.stringify({
    email: `spike+t${stamp}@paysplit.test`,
    amount: 50000,
    tx_ref: `ps-spike-tmp-${stamp}`,
  }),
});
const t = temporary.body.data;
console.log("4 temporary account:", temporary.status, temporary.body.message);
if (t) console.log("    bank:", t.bank_name, "| number:", t.account_number, "| expiry:", t.expiry_date);

const transfer = await flw("/transfers", {
  method: "POST",
  body: JSON.stringify({
    account_bank: "044",
    account_number: "0690000040",
    amount: 500,
    currency: "NGN",
    narration: "PaySplit spike payout",
    reference: `ps_spike_${stamp}_PMCKDU_1`,
  }),
});
const tr = transfer.body.data;
console.log("5 transfer:", transfer.status, transfer.body.message);
if (tr) console.log("    id:", tr.id, "| status:", tr.status, "| fee:", tr.fee, "| bank:", tr.bank_name);

if (tr?.id) {
  const read = await flw(`/transfers/${tr.id}`);
  console.log("6 transfer read:", read.status, read.body.data?.status, "|", read.body.data?.complete_message);
}

const balance = await flw("/balances/NGN");
console.log("  test balance:", balance.status, balance.body.data?.available_balance);
