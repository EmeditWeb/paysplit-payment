import { createHmac } from "node:crypto";
import type { Services } from "../services.js";

const channel = (memberId: string) => `member:${memberId}`;
/** Hears about every member. Only staff are given an address for it. */
const staffChannel = "staff";
/** Every member listens here as well as to their own channel, so one message reaches them all. */
const everyoneChannel = "everyone";
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Ably: tells a member's open pages that something changed, so nothing has to poll. Messages carry no data; the page
 * reloads from the API. Browsers listen with the built-in EventSource, so no Ably library is needed.
 * Each member gets an hour-long token that can only listen, and only to their own channel and the shared one (staff: the staff channel).
 * Both sides give a client id, because an Ably app can be set to refuse anyone who doesn't.
 */
export function createAbly(opts: {
  key: string;
  fetch?: typeof fetch;
  now?: () => number;
}): Services["realtime"] {
  const http = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const split = opts.key.indexOf(":");
  const keyName = opts.key.slice(0, split);
  const secret = opts.key.slice(split + 1);

  const tell = async (name: string) => {
    const res = await http(`https://rest.ably.io/channels/${encodeURIComponent(name)}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(opts.key).toString("base64")}`,
        "Content-Type": "application/json",
        "X-Ably-ClientId": Buffer.from("paysplit-api").toString("base64"),
      },
      body: JSON.stringify({ name: "changed" }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Ably answered ${res.status}`);
  };

  return {
    async publish(memberId) {
      await Promise.all([tell(channel(memberId)), tell(staffChannel)]);
    },
    publishStaff: () => tell(staffChannel),
    publishEveryone: () => tell(everyoneChannel),

    async access(id, to = "member") {
      const names = to === "staff" ? [staffChannel] : [channel(id), everyoneChannel];
      const iat = Math.floor(now() / 1000);
      const unsigned = `${b64({ typ: "JWT", alg: "HS256", kid: keyName })}.${b64({
        iat,
        exp: iat + 3600,
        "x-ably-clientId": id,
        "x-ably-capability": JSON.stringify(Object.fromEntries(names.map((n) => [n, ["subscribe"]]))),
      })}`;
      const token = `${unsigned}.${createHmac("sha256", secret).update(unsigned).digest("base64url")}`;
      const query = new URLSearchParams({ channels: names.join(","), v: "1.2", accessToken: token });
      return { url: `https://realtime.ably.io/sse?${query}` };
    },
  };
}

/** Without a key, pages still update after the member's own actions; they just don't hear about anything else. */
export const noRealtime: Services["realtime"] = {
  publish: async () => {},
  publishStaff: async () => {},
  publishEveryone: async () => {},
  access: async () => null,
};
