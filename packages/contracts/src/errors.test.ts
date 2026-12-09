import { describe, expect, it } from "vitest";
import { AppError, ERRORS, ErrorBody, errorCodes } from "./errors.js";

describe("error catalogue", () => {
  it("gives every code a real HTTP error status and a user-safe message", () => {
    for (const code of errorCodes) {
      const { status, message } = ERRORS[code];
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(600);
      expect(message.length).toBeGreaterThan(0);
      expect(message).not.toContain("—"); // house style: no em dashes
    }
  });

  it("uses the catalogue status and message by default", () => {
    const err = new AppError("NOT_FOUND");
    expect(err.status).toBe(404);
    expect(err.message).toBe(ERRORS.NOT_FOUND.message);
  });

  it("rejects error bodies with codes outside the catalogue", () => {
    const body = { error: { code: "SOMETHING_ELSE", message: "x", status: 500, requestId: "r" } };
    expect(ErrorBody.safeParse(body).success).toBe(false);
  });
});
