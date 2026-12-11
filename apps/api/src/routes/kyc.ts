import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  AppError,
  ErrorBody,
  KycIdentityInput,
  KycProfileInput,
  KycState,
  SalaryAccountView,
  selfieLimits,
} from "@paysplit/contracts";
import { livenessPrompts, livenessRules } from "@paysplit/domain";
import { bodyLimit } from "hono/body-limit";
import { validationHook } from "../errors.js";
import { normalizeFrame } from "../images.js";
import { createKyc } from "../kyc.js";
import type { Services } from "../services.js";
import { loadMember, type MemberEnv, requireMember, requireVerified } from "./session.js";

const errors = (codes: Record<number, string>) =>
  Object.fromEntries(
    Object.entries(codes).map(([status, description]) => [
      status,
      { description, content: { "application/json": { schema: ErrorBody } } },
    ]),
  );
const security = [{ bearer: [] }];
const tags = ["KYC"];
const state = {
  200: { description: "Where the member is now", content: { "application/json": { schema: KycState } } },
};
const json = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});

export const livenessPath = "/v1/kyc/liveness";
/** Three phone camera frames, already shrunk in the browser, fit easily; Vercel's own cap is 4.5 MB. */
const livenessMaxBytes = 4 * 1024 * 1024;

const Challenge = z.object({
  prompts: z.array(z.object({ key: z.enum(livenessPrompts), text: z.string() })),
  expiresAt: z.iso.datetime(),
});

const routes = {
  get: createRoute({
    method: "get",
    path: "/kyc",
    tags,
    summary: "Verification status and next step",
    security,
    responses: { ...state, ...errors({ 401: "Not signed in" }) },
  }),
  profile: createRoute({
    method: "put",
    path: "/kyc/profile",
    tags,
    summary: "Country and phone number (step 1)",
    description: "Nigeria only for now. The phone number is normalised to +234 form.",
    security,
    request: json(KycProfileInput),
    responses: {
      ...state,
      ...errors({
        400: "Not a Nigerian mobile number",
        401: "Not signed in",
        409: "Country not supported, or already verified",
      }),
    },
  }),
  identity: createRoute({
    method: "post",
    path: "/kyc/identity",
    tags,
    summary: "Look up a BVN or NIN (step 2)",
    description:
      "The number is looked up with the identity provider. It is stored encrypted, shown masked, and never logged. " +
      "A missing record, a name that doesn't match the profile, or a number already verified on another account " +
      "returns status `action_required` with a reason. Five attempts a day.",
    security,
    request: json(KycIdentityInput),
    responses: {
      ...state,
      ...errors({
        400: "Not 11 digits",
        401: "Not signed in",
        409: "Phone missing, or not expected now",
        429: "Too many attempts today",
        503: "Identity provider unavailable",
      }),
    },
  }),
  challenge: createRoute({
    method: "post",
    path: "/kyc/liveness/challenge",
    tags,
    summary: "Start a live face check (step 3)",
    description: `Returns the instructions to follow, in a random order. Valid for ${livenessRules.challengeSeconds} seconds and one use.`,
    security,
    responses: {
      200: { description: "The instructions", content: { "application/json": { schema: Challenge } } },
      ...errors({ 401: "Not signed in", 409: "ID number not verified yet" }),
    },
  }),
  liveness: createRoute({
    method: "post",
    path: "/kyc/liveness",
    tags,
    summary: "Send the live frames",
    description:
      "Multipart with one `frame` file per instruction, in the order given. Each frame must hold one live face, show " +
      "the expression asked for, and match the photo on the BVN or NIN record. Frames are checked and discarded.",
    security,
    request: {
      body: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: z.object({ frame: z.array(z.any().openapi({ type: "string", format: "binary" })) }),
          },
        },
      },
    },
    responses: {
      ...state,
      ...errors({
        400: "Wrong number of frames",
        401: "Not signed in",
        409: "Challenge missing, used or expired",
        413: "Frames too large",
        415: "Not a JPEG, PNG or WebP",
        503: "Identity provider unavailable",
      }),
    },
  }),
  retryAccount: createRoute({
    method: "post",
    path: "/kyc/salary-account",
    tags,
    summary: "Create the salary account if approval happened while the provider was down",
    security,
    responses: {
      ...state,
      ...errors({ 401: "Not signed in", 403: "Not verified", 503: "Provider unavailable" }),
    },
  }),
  account: createRoute({
    method: "get",
    path: "/salary-account",
    tags: ["Salary account"],
    summary: "The verified member's salary account",
    security,
    responses: {
      200: { description: "The account", content: { "application/json": { schema: SalaryAccountView } } },
      ...errors({ 401: "Not signed in", 403: "Not verified", 404: "Being created" }),
    },
  }),
};

export function kycRoutes(
  services: Services | undefined,
  opts: { onAccountError?: (err: unknown) => void } = {},
) {
  const app = new OpenAPIHono<MemberEnv>({ defaultHook: validationHook });
  const member = requireMember(services);
  app.use("/kyc", member);
  app.use("/kyc/*", member);
  app.use("/salary-account", requireVerified(services), async (c, next) => {
    c.set("member", await loadMember(services as Services, c.get("userId")));
    await next();
  });
  app.use(
    "/kyc/liveness",
    bodyLimit({
      maxSize: livenessMaxBytes,
      onError: () => {
        throw new AppError("PAYLOAD_TOO_LARGE");
      },
    }),
  );
  // Built per request only after the guards ran, so services are known to exist here.
  const kyc = () => createKyc(services as Services, opts);

  return app
    .openapi(routes.get, async (c) => c.json(await kyc().state(c.get("member")), 200))
    .openapi(routes.profile, async (c) =>
      c.json(await kyc().saveProfile(c.get("member"), c.req.valid("json")), 200),
    )
    .openapi(routes.identity, async (c) =>
      c.json(await kyc().submitIdentity(c.get("member"), c.req.valid("json")), 200),
    )
    .openapi(routes.challenge, async (c) => c.json(await kyc().startLiveness(c.get("member")), 200))
    .openapi(routes.liveness, async (c) => {
      const form = await c.req.parseBody({ all: true }).catch(() => {
        throw new AppError("MALFORMED_REQUEST");
      });
      const raw = form.frame;
      const files = (Array.isArray(raw) ? raw : [raw]).filter((f): f is File => f instanceof File);
      if (files.length === 0)
        throw new AppError("VALIDATION_FAILED", {
          details: [{ field: "frame", message: "Send the camera frames." }],
        });
      for (const f of files)
        if (!(selfieLimits.contentTypes as readonly string[]).includes(f.type))
          throw new AppError("UNSUPPORTED_MEDIA_TYPE");
      const frames = await Promise.all(
        files.map(async (f) => normalizeFrame(Buffer.from(await f.arrayBuffer()))),
      );
      return c.json(await kyc().submitLiveness(c.get("member"), frames), 200);
    })
    .openapi(routes.retryAccount, async (c) => c.json(await kyc().ensureSalaryAccount(c.get("member")), 200))
    .openapi(routes.account, async (c) => {
      const { salaryAccount } = await kyc().state(c.get("member"));
      if (!salaryAccount)
        throw new AppError("NOT_FOUND", { message: "Your salary account is being created." });
      return c.json(salaryAccount, 200);
    });
}
