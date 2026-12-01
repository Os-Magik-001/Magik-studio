import "server-only";

// Calls to Meta and Google. A failure becomes a ProviderError that says, in plain words, what
// the person can do about it; the provider's own message is kept for the server's log only.

export class ProviderError extends Error {
  // The sign-in itself no longer works: the person has to connect again.
  expired: boolean;
  // The provider asked us to slow down: try again later, nothing is wrong.
  busy: boolean;
  status: number;
  constructor(message: string, options: { expired?: boolean; busy?: boolean; status?: number } = {}) {
    super(message);
    this.name = "ProviderError";
    this.expired = !!options.expired;
    this.busy = !!options.busy;
    this.status = options.status ?? 0;
  }
}

// Local tests point the providers at a stand-in server. Never on the live site.
const standIn = () => (process.env.VERCEL ? null : process.env.ANALYTICS_STAND_IN || null);

export function providerUrl(host: string, path: string) {
  const base = standIn();
  return base ? `${base}/${host}${path}` : `https://${host}${path}`;
}

export async function call<T>(url: string, init: RequestInit & { timeout?: number } = {}): Promise<{ ok: boolean; status: number; body: T }> {
  const { timeout = 25_000, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, { ...rest, cache: "no-store", signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new ProviderError("The service didn't answer. Try again in a few minutes.", { busy: true });
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 300) };
  }
  return { ok: res.ok, status: res.status, body: body as T };
}

export const form = (fields: Record<string, string>) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

// Runs `work` over `items`, a few at a time.
export async function inBatches<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(work))));
  return out;
}

export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
