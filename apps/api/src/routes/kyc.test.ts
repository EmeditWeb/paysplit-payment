import type { KycState } from "@paysplit/contracts";
import type { LivenessPrompt } from "@paysplit/domain";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { identityAttemptsPerDay } from "../kyc.js";
import { createLogger } from "../logger.js";
import { fakeServices, liveReading, testIds } from "../test-fakes.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
const logger = createLogger("silent");
const auth = (token = "good") => ({ Authorization: `Bearer ${token}` });
const jsonHeaders = (token?: string) => ({ ...auth(token), "Content-Type": "application/json" });

let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
const setup = (opts: { enforcesNames?: boolean } = {}) => {
  fake = fakeServices(opts);
  app = createApp({ env, logger, services: fake.services });
};
beforeEach(() => setup());

const get = async (token?: string) =>
  (await app.request("/v1/kyc", { headers: auth(token) })).json() as Promise<KycState>;
const profile = (body: unknown, token?: string) =>
  app.request("/v1/kyc/profile", { method: "PUT", headers: jsonHeaders(token), body: JSON.stringify(body) });
const identity = (body: unknown, token?: string) =>
  app.request("/v1/kyc/identity", {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(body),
  });
const challenge = (token?: string) =>
  app.request("/v1/kyc/liveness/challenge", { method: "POST", headers: auth(token) });

const frame = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: "#c08060" } })
    .jpeg()
    .toBuffer();
const sendFrames = async (count: number, token?: string, type = "image/jpeg") => {
  const form = new FormData();
  for (let i = 0; i < count; i++)
    form.append("frame", new File([new Uint8Array(await frame())], `f${i}.jpg`, { type }));
  return app.request("/v1/kyc/liveness", { method: "POST", headers: auth(token), body: form });
};
/** Queues what the fake provider will say about each frame: the expression each prompt asks for. */
const followPrompts = (prompts: LivenessPrompt[]) =>
  fake.readings.push(
    ...prompts.map((p) => liveReading({ smiling: p === "smile", mouthOpen: p === "mouth_open" })),
  );
const startChallenge = async (token?: string) => {
  const res = await challenge(token);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { prompts: { key: LivenessPrompt }[] };
  return body.prompts.map((p) => p.key);
};
const toIdentityStep = async (token?: string) =>
  expect((await profile({ country: "NG", phoneNumber: "0803 123 4567" }, token)).status).toBe(200);
const toFaceStep = async (token?: string, number: string = testIds.bvn) => {
  await toIdentityStep(token);
  const res = await identity({ method: "bvn", number }, token);
  expect(((await res.json()) as KycState).nextStep).toBe("selfie");
};

/** A mail server that hasn't answered; call the result to let it answer. */
function stallMail() {
  let answer = () => {};
  fake.emails.stalled = new Promise<void>((resolve) => {
    answer = resolve;
  });
  return () => {
    fake.emails.stalled = null;
    answer();
  };
}

describe("KYC", () => {
  it("needs a session", async () => {
    expect((await app.request("/v1/kyc")).status).toBe(401);
    expect((await app.request("/v1/kyc", { headers: auth("forged") })).status).toBe(401);
  });

  it("starts at the profile step", async () => {
    expect(await get()).toMatchObject({ status: "not_started", nextStep: "profile", salaryAccount: null });
  });

  describe("profile step", () => {
    it("normalises and masks the phone number", async () => {
      const res = await profile({ country: "ng", phoneNumber: "+234 803 123 4567" });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        nextStep: "identity",
        country: "NG",
        maskedPhone: "••••••••67",
      });
      expect(fake.members.get("user_1")?.phoneNumber).toBe("+2348031234567");
    });

    it("refuses a number that isn't a Nigerian mobile, and other countries for now", async () => {
      const bad = await profile({ country: "NG", phoneNumber: "0123456789" });
      expect(bad.status).toBe(400);
      expect(await bad.json()).toMatchObject({
        error: { code: "VALIDATION_FAILED", details: [{ field: "phoneNumber" }] },
      });
      expect((await profile({ country: "GB", phoneNumber: "07911123456" })).status).toBe(409);
    });
  });

  describe("identity step", () => {
    it("can't be skipped to", async () => {
      expect((await identity({ method: "bvn", number: testIds.bvn })).status).toBe(409);
    });

    it("refuses anything but 11 digits before calling the provider", async () => {
      await toIdentityStep();
      expect((await identity({ method: "bvn", number: "1234" })).status).toBe(400);
      expect(fake.calls.lookup).toBe(0);
    });

    it("stores the number encrypted and masked, and never sends it back", async () => {
      await toIdentityStep();
      const res = await identity({ method: "nin", number: testIds.nin });
      const text = await res.text();
      expect(text).not.toContain(testIds.nin);
      expect(JSON.parse(text)).toMatchObject({
        status: "in_progress",
        nextStep: "selfie",
        method: "nin",
        maskedIdNumber: "701****6789",
      });
      const check = fake.checks[0];
      expect(check?.idNumberEncrypted).not.toContain(testIds.nin);
      expect(fake.services.idSecrets.decrypt(check?.idNumberEncrypted ?? "")).toBe(testIds.nin);
    });

    it("asks the member to act when the number isn't found", async () => {
      await toIdentityStep();
      const res = await identity({ method: "bvn", number: "12345678901" });
      expect(await res.json()).toMatchObject({
        status: "action_required",
        nextStep: "identity",
        reason: /couldn't find that BVN/,
      });
    });

    it("refuses a name that doesn't match, unless the provider is a sandbox", async () => {
      fake.control.record = { ...fake.control.record, firstName: "John", lastName: "Adamu" };
      await toIdentityStep();
      expect(await (await identity({ method: "bvn", number: testIds.bvn })).json()).toMatchObject({
        status: "action_required",
        reason: /doesn't match your profile name/,
      });

      setup({ enforcesNames: false });
      fake.control.record = { ...fake.control.record, firstName: "John", lastName: "Adamu" };
      await toIdentityStep();
      expect(await (await identity({ method: "bvn", number: testIds.bvn })).json()).toMatchObject({
        status: "in_progress",
        sandbox: true,
      });
    });

    it("limits lookups per day", async () => {
      await toIdentityStep();
      for (let i = 0; i < identityAttemptsPerDay; i++)
        await identity({ method: "bvn", number: "12345678901" });
      fake.counts.clear(); // a day passes slower than this test
      const res = await identity({ method: "bvn", number: testIds.bvn });
      expect(res.status).toBe(429);
      expect(fake.calls.lookup).toBe(identityAttemptsPerDay);
    });
  });

  describe("live face check", () => {
    it("can't start before the ID number is verified", async () => {
      await toIdentityStep();
      expect((await challenge()).status).toBe(409);
    });

    it("gives every instruction once, in an order that changes", async () => {
      await toFaceStep();
      const orders = new Set<string>();
      for (let i = 0; i < 30; i++) {
        fake.counts.clear();
        orders.add((await startChallenge()).join(","));
      }
      expect(orders.size).toBeGreaterThan(1);
      for (const o of orders) expect(o.split(",").sort()).toEqual(["mouth_open", "neutral", "smile"]);
    });

    it("approves a live person who follows every instruction and matches the ID photo, then opens a salary account", async () => {
      await toFaceStep();
      followPrompts(await startChallenge());
      const res = await sendFrames(3);
      expect(res.status).toBe(200);
      const state = (await res.json()) as KycState;
      expect(state).toMatchObject({ status: "approved", nextStep: "approved", reason: null });
      expect(state.salaryAccount).toMatchObject({
        provider: "simulated",
        accountName: "PaySplit/Ada Okafor",
      });
      expect(fake.calls).toMatchObject({ faceRead: 3, liveness: 3, match: 3, createAccount: 1 });
      expect(fake.onboarding.get("user_1")).toBe("setup");
      // The member's bell and the activity log both say so, as well as the email.
      await fake.settle();
      expect(fake.money.notifications.map((n) => n.title)).toContain("Identity verified");
      expect(fake.audit).toEqual(
        expect.arrayContaining([expect.objectContaining({ action: "kyc_approved", memberId: "user_1" })]),
      );
      const account = await app.request("/v1/salary-account", { headers: auth() });
      expect(await account.json()).toEqual(state.salaryAccount);
    });

    it("refuses frames that don't follow their instruction", async () => {
      await toFaceStep();
      await startChallenge();
      fake.readings.push(liveReading(), liveReading(), liveReading()); // no smile, no open mouth
      expect(await (await sendFrames(3)).json()).toMatchObject({
        status: "action_required",
        nextStep: "selfie",
        reason: /instruction/,
      });
      expect(fake.onboarding.get("user_1")).toBeUndefined();
    });

    it("refuses a photo held up to the camera", async () => {
      await toFaceStep();
      const prompts = await startChallenge();
      followPrompts(prompts);
      fake.readings[1] = liveReading({ live: false, liveProbability: 12 });
      expect(await (await sendFrames(3)).json()).toMatchObject({
        status: "action_required",
        reason: /live person/,
      });
    });

    it("refuses someone whose face doesn't match the ID photo", async () => {
      fake.control.matchConfidence = 30;
      await toFaceStep();
      followPrompts(await startChallenge());
      expect(await (await sendFrames(3)).json()).toMatchObject({
        status: "action_required",
        reason: /didn't match/,
      });
      expect(fake.calls.createAccount).toBe(0);
    });

    it("uses a challenge once, refuses an expired one, and checks the frame count", async () => {
      await toFaceStep();
      expect((await sendFrames(3)).status).toBe(409); // none issued

      followPrompts(await startChallenge());
      expect((await sendFrames(2)).status).toBe(400); // wrong count uses up the challenge too
      expect((await sendFrames(3)).status).toBe(409);

      await startChallenge();
      const check = fake.checks[0];
      if (check) check.livenessChallengeExpiresAt = new Date(Date.now() - 1000);
      expect((await sendFrames(3)).status).toBe(409);
      expect(fake.calls.liveness).toBe(0);
    });

    it("lets only one of two simultaneous submissions use the challenge", async () => {
      await toFaceStep();
      followPrompts(await startChallenge());
      const statuses = (await Promise.all([sendFrames(3), sendFrames(3)])).map((r) => r.status).sort();
      expect(statuses).toEqual([200, 409]);
    });

    it("refuses files that aren't images", async () => {
      await toFaceStep();
      await startChallenge();
      expect((await sendFrames(3, "good", "application/pdf")).status).toBe(415);
    });

    it("answers the last try without waiting for the email to be sent", async () => {
      await toFaceStep();
      const answer = stallMail();
      for (let i = 0; i < 3; i++) {
        await startChallenge();
        fake.readings.push(
          liveReading({ live: false }),
          liveReading({ live: false }),
          liveReading({ live: false }),
        );
        expect((await sendFrames(3)).status).toBe(200);
      }
      expect(await get()).toMatchObject({ status: "pending_review", nextStep: "review" });
      expect(fake.emails.sent).toEqual([]);
      answer();
      await fake.settle();
      expect(fake.emails.sent.map((e) => e.subject)).toEqual(["Your verification is being reviewed"]);
    });

    it("hands over to a person after the third failed try", async () => {
      await toFaceStep();
      for (let i = 0; i < 3; i++) {
        await startChallenge();
        fake.readings.push(
          liveReading({ live: false }),
          liveReading({ live: false }),
          liveReading({ live: false }),
        );
        await sendFrames(3);
      }
      const state = await get();
      expect(state).toMatchObject({ status: "pending_review", nextStep: "review" });
      await fake.settle();
      expect(fake.audit.filter((e) => e.action === "kyc_review_needed")).toHaveLength(1);
      expect((await identity({ method: "bvn", number: testIds.bvn })).status).toBe(409);
    });
  });

  describe("one ID number, one member", () => {
    const approve = async (token: string) => {
      await toFaceStep(token);
      followPrompts(await startChallenge(token));
      await sendFrames(3, token);
      expect(await get(token)).toMatchObject({ status: "approved" });
    };

    it("lets everyone use the sandbox's own test number, only on sandbox keys", async () => {
      setup({ enforcesNames: false });
      await approve("good");
      await approve("other");
    });

    it("still limits any other number to one account on sandbox keys", async () => {
      setup({ enforcesNames: false });
      const real = { method: "bvn", number: "22345678901" };
      await toIdentityStep("good");
      await identity(real, "good");
      const check = fake.checks.at(-1);
      if (check) check.status = "approved";
      await toIdentityStep("other");
      expect(await (await identity(real, "other")).json()).toMatchObject({
        reason: expect.stringMatching(/already verified on another/),
      });
    });

    it("won't verify a second account with the same BVN", async () => {
      await toFaceStep("good");
      followPrompts(await startChallenge("good"));
      await sendFrames(3, "good");

      fake.control.record = { ...fake.control.record, firstName: "Bola", lastName: "Ade" };
      await toIdentityStep("other");
      const res = await identity({ method: "bvn", number: testIds.bvn }, "other");
      expect(await res.json()).toMatchObject({
        status: "action_required",
        reason: /already verified on another/,
      });
    });
  });

  describe("salary account", () => {
    it("is only for verified members (the backend guard)", async () => {
      expect((await app.request("/v1/salary-account", { headers: auth() })).status).toBe(403);
      await toFaceStep();
      expect((await app.request("/v1/salary-account", { headers: auth() })).status).toBe(403);
      expect((await app.request("/v1/kyc/salary-account", { method: "POST", headers: auth() })).status).toBe(
        403,
      );
    });

    it("keeps the member verified when the provider is down, and is created on retry exactly once", async () => {
      fake.control.accountProviderDown = true;
      await toFaceStep();
      followPrompts(await startChallenge());
      expect(await (await sendFrames(3)).json()).toMatchObject({ status: "approved", salaryAccount: null });
      expect((await app.request("/v1/salary-account", { headers: auth() })).status).toBe(404);

      fake.control.accountProviderDown = false;
      const retry = await app.request("/v1/kyc/salary-account", { method: "POST", headers: auth() });
      expect(((await retry.json()) as KycState).salaryAccount).not.toBeNull();
      await app.request("/v1/kyc/salary-account", { method: "POST", headers: auth() });
      expect(fake.calls.createAccount).toBe(2); // one failed, one succeeded; the third call found the account
    });
  });

  it("uses the standard error shape for a malformed ID number", async () => {
    await toIdentityStep();
    const res = await identity({ method: "bvn", number: "123" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED", details: [{ field: "number" }] },
    });
  });

  it("issues the member's card on approval", async () => {
    await toFaceStep();
    followPrompts(await startChallenge());
    expect((await sendFrames(3)).status).toBe(200);
    expect(fake.cards.get("user_1")).toMatchObject({ brand: "mastercard", provider: "test" });
  });
});
