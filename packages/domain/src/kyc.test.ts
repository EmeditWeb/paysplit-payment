import { describe, expect, it } from "vitest";
import {
  canSubmitIdentity,
  combineReading,
  decideLiveness,
  type FrameResult,
  followsPrompt,
  type LivenessReading,
  livenessPrompts,
  livenessRules,
  localNigerianPhone,
  maskIdNumber,
  maskPhone,
  moveKyc,
  namesMatch,
  newChallenge,
  normalizeNigerianPhone,
} from "./kyc.js";

describe("maskIdNumber", () => {
  it("keeps only the first 3 and last 4 digits", () => {
    expect(maskIdNumber("22222222222")).toBe("222****2222");
    expect(maskIdNumber("70123456789")).toBe("701****6789");
  });
  it("refuses anything that isn't 11 digits", () => {
    for (const bad of ["123", "2222222222a", "222222222222", ""]) expect(() => maskIdNumber(bad)).toThrow();
  });
});

describe("namesMatch", () => {
  const record = { firstName: "ADEBAYO", lastName: "Okafor", middleName: "Chukwuemeka" };
  it("matches regardless of case, order, accents and middle names", () => {
    expect(namesMatch({ firstName: "Adebayo", lastName: "Okafor" }, record)).toBe(true);
    expect(namesMatch({ firstName: "Okafor", lastName: "Adebayo" }, record)).toBe(true);
    expect(namesMatch({ firstName: "Chukwuemeka", lastName: "OKAFOR" }, record)).toBe(true);
    expect(namesMatch({ firstName: "Adébayo", lastName: "Okafor" }, record)).toBe(true);
    expect(
      namesMatch(
        { firstName: "Mary-Jane", lastName: "Okafor" },
        { firstName: "Mary", lastName: "Okafor", middleName: "Jane" },
      ),
    ).toBe(true);
  });
  it("does not match someone else, or half a name", () => {
    expect(namesMatch({ firstName: "Ada", lastName: "Okafor" }, record)).toBe(false);
    expect(namesMatch({ firstName: "Adebayo", lastName: "Musa" }, record)).toBe(false);
    expect(namesMatch({ firstName: "", lastName: "Okafor" }, record)).toBe(false);
  });
});

const reading = (o: Partial<LivenessReading> = {}): LivenessReading => ({
  faceDetected: true,
  multipleFaces: false,
  live: true,
  liveProbability: 98,
  smiling: false,
  mouthOpen: false,
  ...o,
});
const goodFrames = (confidence = 99): FrameResult[] => [
  { prompt: "smile", reading: reading({ smiling: true }), match: true, confidence },
  { prompt: "neutral", reading: reading(), match: true, confidence },
  { prompt: "mouth_open", reading: reading({ mouthOpen: true }), match: true, confidence },
];

describe("combineReading", () => {
  it("takes faces and expressions from the face reader and liveness from the live check", () => {
    expect(
      combineReading({ faceCount: 2, smiling: true, mouthOpen: false }, { live: true, liveProbability: 97 }),
    ).toEqual({
      faceDetected: true,
      multipleFaces: true,
      smiling: true,
      mouthOpen: false,
      live: true,
      liveProbability: 97,
    });
    expect(
      combineReading({ faceCount: 0, smiling: false, mouthOpen: false }, { live: false, liveProbability: 3 }),
    ).toMatchObject({
      faceDetected: false,
      multipleFaces: false,
    });
  });
});

describe("newChallenge", () => {
  it("asks for every prompt once, in a random order", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = newChallenge(Math.random);
      expect([...c].sort()).toEqual([...livenessPrompts].sort());
      seen.add(c.join(","));
    }
    expect(seen.size).toBe(6);
  });
});

describe("decideLiveness", () => {
  it("approves when every frame is live, follows its prompt and matches the ID photo", () => {
    expect(decideLiveness(goodFrames(), 1)).toEqual({ status: "approved", reason: null, lowestMatch: 99 });
  });

  it("refuses a frame that doesn't show what it was asked for", () => {
    const frames = goodFrames();
    frames[0] = { ...(frames[0] as FrameResult), reading: reading({ smiling: false }) };
    expect(decideLiveness(frames, 1)).toMatchObject({ status: "action_required", reason: /instruction/ });
  });

  it("refuses a still photo held up to the camera (not live), two faces, or no face", () => {
    for (const bad of [
      reading({ live: false }),
      reading({ liveProbability: 60 }),
      reading({ multipleFaces: true }),
      reading({ faceDetected: false }),
    ]) {
      const frames = goodFrames();
      frames[1] = { ...(frames[1] as FrameResult), reading: bad };
      expect(decideLiveness(frames, 1).status).toBe("action_required");
    }
  });

  it("needs every frame to match, so one stranger's frame fails the set", () => {
    const frames = goodFrames();
    frames[2] = { ...(frames[2] as FrameResult), match: false, confidence: 20 };
    expect(decideLiveness(frames, 1)).toMatchObject({ status: "action_required", reason: /didn't match/ });
  });

  it("sends a near miss to a person, and a third failed try too", () => {
    expect(decideLiveness(goodFrames(80), 1).status).toBe("pending_review");
    const frames = goodFrames();
    frames[0] = { ...(frames[0] as FrameResult), reading: reading({ live: false }) };
    expect(decideLiveness(frames, livenessRules.maxAttempts).status).toBe("pending_review");
  });

  it("tells the reviewer which instruction wasn't seen on the last try", () => {
    const frames = goodFrames().map((f) =>
      f.prompt === "smile" ? { ...f, reading: { ...f.reading, smiling: false } } : f,
    );
    expect(decideLiveness(frames, livenessRules.maxAttempts)).toMatchObject({
      status: "pending_review",
      reason: expect.stringContaining("not seen: a smile"),
    });
  });

  it("checks the expressions both ways", () => {
    expect(followsPrompt("neutral", reading({ smiling: true }))).toBe(false);
    expect(followsPrompt("smile", reading({ smiling: true }))).toBe(true);
    expect(followsPrompt("mouth_open", reading())).toBe(false);
  });

  it("refuses the wrong number of frames", () => {
    expect(() => decideLiveness(goodFrames().slice(1), 1)).toThrow(/frames/);
  });
});

describe("kyc statuses", () => {
  it("allows the real journey and blocks shortcuts", () => {
    expect(moveKyc("not_started", "in_progress")).toBe("in_progress");
    expect(moveKyc("in_progress", "approved")).toBe("approved");
    expect(() => moveKyc("not_started", "approved")).toThrow(/cannot go/);
    expect(() => moveKyc("rejected", "in_progress")).toThrow();
    expect(() => moveKyc("approved", "in_progress")).toThrow();
  });
  it("only accepts a new ID number when the member is expected to give one", () => {
    expect(canSubmitIdentity("not_started")).toBe(true);
    expect(canSubmitIdentity("action_required")).toBe(true);
    expect(canSubmitIdentity("approved")).toBe(false);
    expect(canSubmitIdentity("pending_review")).toBe(false);
    expect(canSubmitIdentity("rejected")).toBe(false);
  });
});

describe("Nigerian phone numbers", () => {
  it("accepts every common way of writing the same number", () => {
    for (const n of [
      "08031234567",
      "8031234567",
      "2348031234567",
      "+2348031234567",
      "+234 803 123 4567",
      "0803-123-4567",
    ])
      expect(normalizeNigerianPhone(n)).toBe("+2348031234567");
    expect(localNigerianPhone("+2348031234567")).toBe("08031234567");
    expect(maskPhone("+2348031234567")).toBe("••••••••67");
  });
  it("refuses landlines, short numbers and letters", () => {
    for (const n of [
      "0123456789",
      "080312345",
      "0803123456789",
      "0803abc4567",
      "+44 7911 123456",
      "06031234567",
    ])
      expect(normalizeNigerianPhone(n)).toBeNull();
  });
});
