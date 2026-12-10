/** The proxy address is fine only with a user, a host and nothing after it. Never repeat it: it holds a password. */
export function isProxyAddress(value: string) {
  const url = URL.parse(value);
  return !!url && /^https?:$/.test(url.protocol) && url.pathname === "/" && !/\s/.test(value);
}

/**
 * A fetch that leaves from a fixed internet address, through a proxy. Flutterwave only accepts payouts
 * from addresses on its list, and Vercel's change. The connection is encrypted end to end, so the proxy can't read it.
 * If the proxy can't be used the request fails; it never goes direct.
 */
export function fixedAddressFetch(proxyUrl: string): typeof fetch {
  // Loaded on the first payout, so nothing here can stop the API from starting.
  let ready: Promise<{ send: typeof import("undici").fetch; dispatcher: import("undici").ProxyAgent }>;
  const connect = async () => {
    if (!isProxyAddress(proxyUrl)) throw new Error("PAYOUT_PROXY is not a proxy address");
    // undici's own fetch: Node's built-in one may be a different version and refuse this dispatcher.
    const { ProxyAgent, fetch: send } = await import("undici");
    return { send, dispatcher: new ProxyAgent(proxyUrl) };
  };
  return (async (url: string, init?: RequestInit) => {
    ready ??= connect();
    const { send, dispatcher } = await ready;
    return send(url, { ...(init as object), dispatcher });
  }) as unknown as typeof fetch;
}
