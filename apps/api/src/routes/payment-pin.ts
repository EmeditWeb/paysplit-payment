import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { AppError, ErrorBody, PaymentPinInput, PaymentPinState } from "@paysplit/contracts";
import { validationHook } from "../errors.js";
import { createPaymentPin } from "../payment-pin.js";
import type { Services } from "../services.js";
import { requireSession, type SessionEnv } from "./session.js";

const tags = ["Payment PIN"];
const security = [{ bearer: [] }];
const problem = (description: string) => ({
  description,
  content: { "application/json": { schema: ErrorBody } },
});

const routes = {
  state: createRoute({
    method: "get",
    path: "/payment-pin",
    tags,
    summary: "Is a payment PIN set, and is it locked",
    security,
    responses: {
      200: { description: "The state", content: { "application/json": { schema: PaymentPinState } } },
      401: problem("Not signed in"),
    },
  }),
  set: createRoute({
    method: "put",
    path: "/payment-pin",
    tags,
    summary: "Set or change the payment PIN",
    description:
      "4 digits, not an easy one like 1234 or 0000. Needs the password given in the last ten minutes, so it is also how a forgotten PIN is replaced. Clears wrong tries and any lock. The PIN is then sent in the X-Payment-Pin header to POST /v1/transfers, /v1/split-runs and /v1/wallet-moves; 5 wrong PINs in a row lock those for 30 minutes.",
    security,
    request: { body: { required: true, content: { "application/json": { schema: PaymentPinInput } } } },
    responses: {
      204: { description: "Saved" },
      400: problem("Not 4 digits, or too easy to guess"),
      401: problem("Not signed in"),
      403: problem("Password needed again"),
      429: problem("Too many tries"),
    },
  }),
};

export function paymentPinRoutes(services: Services | undefined) {
  const app = new OpenAPIHono<SessionEnv>({ defaultHook: validationHook });
  app.use("/payment-pin", requireSession(services));
  const pins = () => createPaymentPin(services as Services);
  return app
    .openapi(routes.state, async (c) => c.json(await pins().state(c.get("userId")), 200))
    .openapi(routes.set, async (c) => {
      const member = await (services as Services).getMember(c.get("userId"));
      if (!member) throw new AppError("UNAUTHENTICATED");
      await pins().set(member, c.get("session"), c.req.valid("json").pin);
      return c.body(null, 204);
    });
}
