import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { fixedAddressFetch } from "./fixed-address.js";

it("asks the proxy for the connection, with its password, and never goes direct when the proxy refuses", async () => {
  const asked: { target: string | undefined; auth: string | undefined }[] = [];
  const proxy = createServer();
  proxy.on("connect", (req, socket) => {
    asked.push({ target: req.url, auth: req.headers["proxy-authorization"] });
    socket.end("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n");
  });
  await new Promise<void>((ready) => proxy.listen(0, "127.0.0.1", ready));
  const { port } = proxy.address() as AddressInfo;
  try {
    const http = fixedAddressFetch(`http://user:pass@127.0.0.1:${port}`);
    await expect(
      http("https://payouts.invalid/v3/transfers", { method: "POST", body: "{}" }),
    ).rejects.toThrow();
    expect(asked[0]).toEqual({ target: "payouts.invalid:443", auth: `Basic ${btoa("user:pass")}` });
  } finally {
    proxy.close();
  }
});

it("refuses to send, without repeating the password, when the address is wrong", async () => {
  for (const wrong of [
    "203.0.113.7",
    "socks5://user:hunter2@proxy.example:1080",
    'http://user:hunter2@203.0.113.7:6540/" https://ipv4.webshare.io/',
  ]) {
    await expect(fixedAddressFetch(wrong)("https://payouts.invalid/v3/transfers")).rejects.toThrow(
      /^PAYOUT_PROXY is not a proxy address$/,
    );
  }
});
