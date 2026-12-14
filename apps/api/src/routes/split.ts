import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  BankAccountInput,
  BankView,
  BeneficiaryInput,
  BeneficiaryView,
  CardNumber,
  CardView,
  ErrorBody,
  listOf,
  ResolvedAccount,
  SalarySourceInput,
  SetupState,
  SplitRuleInput,
  SplitRulePatch,
  SplitRuleView,
  WalletInput,
  WalletView,
} from "@paysplit/contracts";
import { validationHook } from "../errors.js";
import type { Services } from "../services.js";
import { createSplit } from "../split.js";
import { requireAccount, requireVerified, type SessionEnv } from "./session.js";

const security = [{ bearer: [] }];
const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});
const ok = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
const problem = (description: string) => ok(description, ErrorBody);
const guarded = { 401: problem("Not signed in"), 403: problem("Identity not verified") };
const byId = { params: z.object({ id: z.uuid() }) };
const all = <T>(data: T[]) => ({ data, nextCursor: null });

const routes = {
  setup: createRoute({
    method: "get",
    path: "/setup",
    tags: ["Setup"],
    summary: "Salary source and the next setup step",
    security,
    responses: { 200: ok("Where setup stands", SetupState), ...guarded },
  }),
  salarySource: createRoute({
    method: "put",
    path: "/setup/salary-source",
    tags: ["Setup"],
    summary: "Employer, expected salary and payday",
    description:
      "A split always uses the confirmed pay-in, never this amount. In test mode only, a member with no salary this month gets a test salary of this amount on their payday.",
    security,
    request: body(SalarySourceInput),
    responses: { 200: ok("Saved", SetupState), 400: problem("Invalid details"), ...guarded },
  }),
  wallets: createRoute({
    method: "get",
    path: "/wallets",
    tags: ["Wallets"],
    summary: "Wallets with their balances",
    security,
    responses: { 200: ok("The member's wallets", listOf(WalletView)), ...guarded },
  }),
  createWallet: createRoute({
    method: "post",
    path: "/wallets",
    tags: ["Wallets"],
    summary: "Create a wallet",
    security,
    request: body(WalletInput),
    responses: {
      201: ok("Created", WalletView),
      400: problem("Invalid details"),
      409: problem("Too many wallets"),
      ...guarded,
    },
  }),
  updateWallet: createRoute({
    method: "put",
    path: "/wallets/{id}",
    tags: ["Wallets"],
    summary: "Edit a wallet",
    security,
    request: { ...byId, ...body(WalletInput) },
    responses: {
      200: ok("Saved", WalletView),
      400: problem("Invalid details"),
      404: problem("No such wallet"),
      ...guarded,
    },
  }),
  banks: createRoute({
    method: "get",
    path: "/banks",
    tags: ["Beneficiaries"],
    summary: "Nigerian banks",
    security,
    responses: {
      200: ok("Banks by name", listOf(BankView)),
      503: problem("Bank directory unavailable"),
      ...guarded,
    },
  }),
  resolve: createRoute({
    method: "post",
    path: "/beneficiaries/resolve",
    tags: ["Beneficiaries"],
    summary: "Look up whose account a number is",
    description: "Show the name to the member before they save the beneficiary. Nothing is stored.",
    security,
    request: body(BankAccountInput),
    responses: {
      200: ok("The account's name", ResolvedAccount),
      400: problem("No such account"),
      503: problem("Bank directory unavailable"),
      ...guarded,
    },
  }),
  beneficiaries: createRoute({
    method: "get",
    path: "/beneficiaries",
    tags: ["Beneficiaries"],
    summary: "Saved bank accounts",
    security,
    responses: { 200: ok("The member's beneficiaries", listOf(BeneficiaryView)), ...guarded },
  }),
  createBeneficiary: createRoute({
    method: "post",
    path: "/beneficiaries",
    tags: ["Beneficiaries"],
    summary: "Save a bank account",
    description: "The account name comes from the bank, never from the request.",
    security,
    request: body(BeneficiaryInput),
    responses: {
      201: ok("Created", BeneficiaryView),
      400: problem("No such account"),
      409: problem("Already saved"),
      503: problem("Bank directory unavailable"),
      ...guarded,
    },
  }),
  updateBeneficiary: createRoute({
    method: "put",
    path: "/beneficiaries/{id}",
    tags: ["Beneficiaries"],
    summary: "Edit a beneficiary",
    security,
    request: { ...byId, ...body(BeneficiaryInput) },
    responses: {
      200: ok("Saved", BeneficiaryView),
      400: problem("No such account"),
      404: problem("No such beneficiary"),
      409: problem("Already saved"),
      503: problem("Bank directory unavailable"),
      ...guarded,
    },
  }),
  rules: createRoute({
    method: "get",
    path: "/split-rules",
    tags: ["Split rules"],
    summary: "Rules, in the order they run",
    security,
    responses: { 200: ok("The member's rules", listOf(SplitRuleView)), ...guarded },
  }),
  createRule: createRoute({
    method: "post",
    path: "/split-rules",
    tags: ["Split rules"],
    summary: "Create a rule",
    description:
      "A fixed amount or a percentage of the salary. Each wallet or beneficiary can have one rule.",
    security,
    request: body(SplitRuleInput),
    responses: {
      201: ok("Created", SplitRuleView),
      400: problem("Invalid details"),
      409: problem("The destination already has a rule"),
      ...guarded,
    },
  }),
  updateRule: createRoute({
    method: "patch",
    path: "/split-rules/{id}",
    tags: ["Split rules"],
    summary: "Change, activate or pause a rule",
    security,
    request: { ...byId, ...body(SplitRulePatch) },
    responses: {
      200: ok("Saved", SplitRuleView),
      400: problem("Invalid details"),
      404: problem("No such rule"),
      ...guarded,
    },
  }),
  deleteRule: createRoute({
    method: "delete",
    path: "/split-rules/{id}",
    tags: ["Split rules"],
    summary: "Delete a rule that has never run",
    security,
    request: byId,
    responses: {
      204: { description: "Deleted" },
      404: problem("No such rule"),
      409: problem("The rule has history; pause it instead"),
      ...guarded,
    },
  }),
  card: createRoute({
    method: "post",
    path: "/card",
    tags: ["Card"],
    summary: "The member's virtual card, issued on first use",
    description: "Safe to repeat: a member has one card. Never includes the full number.",
    security,
    responses: { 200: ok("The card", CardView), ...guarded },
  }),
  cardNumber: createRoute({
    method: "get",
    path: "/card/number",
    tags: ["Card"],
    summary: "The full card number",
    description: "Read from the card provider on request. PaySplit never stores or logs it.",
    security,
    responses: { 200: ok("The number", CardNumber), 404: problem("No card yet"), ...guarded },
  }),
};

export function splitRoutes(services: Services | undefined) {
  const app = new OpenAPIHono<SessionEnv>({ defaultHook: validationHook });
  // Members may set everything up before they are verified. Their rules stay drafts until then.
  const account = requireAccount(services);
  for (const path of ["/setup", "/wallets", "/banks", "/beneficiaries", "/split-rules"]) {
    app.use(path, account);
    app.use(`${path}/*`, account);
  }
  const verified = requireVerified(services);
  app.use("/card", verified);
  app.use("/card/*", verified);
  // Built per request only after the guard ran, so services are known to exist here.
  const split = () => createSplit(services as Services);

  return app
    .openapi(routes.setup, async (c) => c.json(await split().setup(c.get("userId")), 200))
    .openapi(routes.salarySource, async (c) =>
      c.json(await split().saveSalarySource(c.get("userId"), c.req.valid("json")), 200),
    )
    .openapi(routes.wallets, async (c) => c.json(all(await split().wallets(c.get("userId"))), 200))
    .openapi(routes.createWallet, async (c) =>
      c.json(await split().createWallet(c.get("userId"), c.req.valid("json")), 201),
    )
    .openapi(routes.updateWallet, async (c) =>
      c.json(await split().updateWallet(c.get("userId"), c.req.valid("param").id, c.req.valid("json")), 200),
    )
    .openapi(routes.banks, async (c) => c.json(all(await split().banks()), 200))
    .openapi(routes.resolve, async (c) =>
      c.json(await split().resolveAccount(c.get("userId"), c.req.valid("json")), 200),
    )
    .openapi(routes.beneficiaries, async (c) =>
      c.json(all(await split().beneficiaries(c.get("userId"))), 200),
    )
    .openapi(routes.createBeneficiary, async (c) =>
      c.json(await split().createBeneficiary(c.get("userId"), c.req.valid("json")), 201),
    )
    .openapi(routes.updateBeneficiary, async (c) =>
      c.json(
        await split().updateBeneficiary(c.get("userId"), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
    )
    .openapi(routes.rules, async (c) => c.json(all(await split().rules(c.get("userId"))), 200))
    .openapi(routes.createRule, async (c) =>
      c.json(await split().createRule(c.get("userId"), c.req.valid("json")), 201),
    )
    .openapi(routes.updateRule, async (c) =>
      c.json(await split().updateRule(c.get("userId"), c.req.valid("param").id, c.req.valid("json")), 200),
    )
    .openapi(routes.deleteRule, async (c) => {
      await split().deleteRule(c.get("userId"), c.req.valid("param").id);
      return c.body(null, 204);
    })
    .openapi(routes.card, async (c) => c.json(await split().card(c.get("userId")), 200))
    .openapi(routes.cardNumber, async (c) => {
      c.header("Cache-Control", "no-store");
      return c.json(await split().cardNumber(c.get("userId")), 200);
    });
}
