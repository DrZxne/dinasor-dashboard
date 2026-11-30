export type Call = { url: string; method: string; body: unknown };
/** Fake fetch: each handler gets (url, init) and returns [status, json]. Records every call. */
export function fakeFetch(handler: (url: string, init: RequestInit) => [number, unknown]) {
  const calls: Call[] = [];
  const fn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    let body: unknown = init.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { /* form or text */ } }
    if (body instanceof URLSearchParams) body = Object.fromEntries(body);
    calls.push({ url, method: init.method ?? "GET", body });
    const [status, json] = handler(url, init);
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}
