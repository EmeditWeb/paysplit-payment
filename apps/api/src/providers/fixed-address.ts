import { ProxyAgent, fetch as proxyFetch } from "undici";

/**
 * A fetch that leaves from a fixed internet address, through a proxy. Flutterwave only accepts payouts
 * from addresses on its list, and Vercel's change. The connection is encrypted end to end, so the proxy can't read it.
 */
export function fixedAddressFetch(proxyUrl: string): typeof fetch {
  const dispatcher = new ProxyAgent(proxyUrl);
  // undici's own fetch: Node's built-in one may be a different version and refuse this dispatcher.
  return ((url: string, init?: RequestInit) =>
    proxyFetch(url, { ...(init as object), dispatcher })) as unknown as typeof fetch;
}
