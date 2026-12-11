import { createRoute, OpenAPIHono, type z } from "@hono/zod-openapi";
import {
  AppError,
  AuthenticatorCode,
  BackupCodes,
  ErrorBody,
  TwoFactorCode,
  TwoFactorSetup,
  TwoFactorState,
} from "@paysplit/contracts";
import { validationHook } from "../errors.js";
import type { Services } from "../services.js";
import { createTwoFactor } from "../two-factor.js";
import { requireSession, type SessionEnv } from "./session.js";

const tags = ["Two-factor"];
const security = [{ bearer: [] }];
const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});
const ok = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
const problem = (description: string) => ok(description, ErrorBody);
const guarded = { 401: problem("Not signed in"), 429: problem("Too many tries") };
const checked = { ...guarded, 400: problem("Wrong code"), 409: problem("Not turned on") };

const routes = {
  state: createRoute({
    method: "get",
    path: "/two-factor",
    tags,
    summary: "Is two-factor on, and did this sign-in pass it",
    security,
    responses: { 200: ok("The state", TwoFactorState), ...guarded },
  }),
  setup: createRoute({
    method: "post",
    path: "/two-factor/setup",
    tags,
    summary: "A new key for an authenticator app",
    description: "Needs a password given in the last ten minutes. Nothing is on until a code is confirmed.",
    security,
    responses: {
      200: ok("The key", TwoFactorSetup),
      ...guarded,
      403: problem("Password needed again"),
      409: problem("Already on"),
    },
  }),
  confirm: createRoute({
    method: "post",
    path: "/two-factor/confirm",
    tags,
    summary: "Turn two-factor on with a first code",
    security,
    request: body(AuthenticatorCode),
    responses: { 200: ok("On. The backup codes, shown once", BackupCodes), ...checked },
  }),
  verify: createRoute({
    method: "post",
    path: "/two-factor/verify",
    tags,
    summary: "Give the code this sign-in needs",
    security,
    request: body(TwoFactorCode),
    responses: { 204: { description: "Passed" }, ...checked },
  }),
  newCodes: createRoute({
    method: "post",
    path: "/two-factor/backup-codes",
    tags,
    summary: "Replace the backup codes",
    security,
    request: body(TwoFactorCode),
    responses: { 200: ok("The new codes, shown once", BackupCodes), ...checked },
  }),
  turnOff: createRoute({
    method: "post",
    path: "/two-factor/turn-off",
    tags,
    summary: "Turn two-factor off",
    security,
    request: body(TwoFactorCode),
    responses: { 204: { description: "Off" }, ...checked },
  }),
};

/** The only two things a sign-in that still owes a code may do. */
const beforeCode = new Set(["/v1/two-factor", "/v1/two-factor/verify"]);

export function twoFactorRoutes(services: Services | undefined) {
  const app = new OpenAPIHono<SessionEnv>({ defaultHook: validationHook });
  const full = requireSession(services);
  const early = requireSession(services, { beforeCode: true });
  app.use("/two-factor", early);
  app.use("/two-factor/*", (c, next) => (beforeCode.has(c.req.path) ? early(c, next) : full(c, next)));
  const twoFactor = () => createTwoFactor(services as Services);

  return app
    .openapi(routes.state, async (c) => c.json(await twoFactor().state(c.get("session")), 200))
    .openapi(routes.setup, async (c) => {
      const member = await (services as Services).getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      return c.json(await twoFactor().start(member, c.get("session")), 200);
    })
    .openapi(routes.confirm, async (c) =>
      c.json(await twoFactor().confirm(c.get("session"), c.req.valid("json").code), 200),
    )
    .openapi(routes.verify, async (c) => {
      await twoFactor().verify(c.get("session"), c.req.valid("json"));
      return c.body(null, 204);
    })
    .openapi(routes.newCodes, async (c) =>
      c.json(await twoFactor().newCodes(c.get("session"), c.req.valid("json")), 200),
    )
    .openapi(routes.turnOff, async (c) => {
      await twoFactor().turnOff(c.get("session"), c.req.valid("json"));
      return c.body(null, 204);
    });
}
