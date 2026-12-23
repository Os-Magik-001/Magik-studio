import "server-only";
import type { Lang } from "@/lib/i18n";

// Calls to Meta and Google. A failure becomes a ProviderError that says, in plain words, what
// the person can do about it; the provider's own message is kept for the server's log only.
// Readings mostly run in the background (the daily round), so the message is written, and
// stored with the page, in English; readingNote() shows it in French.

const FRENCH: Record<string, string> = {
  "The service didn't answer. Try again in a few minutes.": "Le service n'a pas répondu. Réessayez dans quelques minutes.",
  "Google's access is missing. Connect Google again.": "L'accès Google manque. Connectez Google à nouveau.",
  "The studio's Google keys are missing. Add them again in Analytics, Pages.": "Les clés Google du studio manquent. Ajoutez-les à nouveau dans Statistiques, Pages.",
  "Meta's access is missing. Connect Instagram and Facebook again.": "L'accès Meta manque. Connectez Instagram et Facebook à nouveau.",
  "Couldn't read this page's numbers. It will be tried again.": "Impossible de lire les chiffres de cette page. Un nouvel essai suivra.",
  "Google didn't accept the sign-in. Try connecting again.": "Google n'a pas accepté la connexion. Réessayez de vous connecter.",
  "Google didn't give lasting access. Connect again and accept every permission it lists.": "Google n'a pas donné d'accès durable. Connectez-vous à nouveau et acceptez toutes les autorisations demandées.",
  "Google didn't say which account signed in. Try connecting again.": "Google n'a pas dit quel compte s'est connecté. Réessayez de vous connecter.",
  "Google's access ended (it was removed, or it expired). Connect Google again.": "L'accès Google a pris fin (retiré ou expiré). Connectez Google à nouveau.",
  "Google didn't answer. Try again in a few minutes.": "Google n'a pas répondu. Réessayez dans quelques minutes.",
  "Google's access ended. Connect Google again.": "L'accès Google a pris fin. Connectez Google à nouveau.",
  "Google asked us to slow down. The numbers will update later today.": "Google demande de ralentir. Les chiffres se mettront à jour plus tard aujourd'hui.",
  "Google didn't give access to this. Connect Google again and accept every permission, with an account that can see it.": "Google n'a pas donné accès à ceci. Connectez Google à nouveau et acceptez toutes les autorisations, avec un compte qui y a accès.",
  "Google couldn't give these numbers.": "Google n'a pas pu fournir ces chiffres.",
  "Meta didn't give access to this. Connect again, accept every permission, and use an account that manages the page.": "Meta n'a pas donné accès à ceci. Connectez-vous à nouveau, acceptez toutes les autorisations et utilisez un compte qui gère la page.",
  "Meta's access ended (the password changed, access was removed, or it expired). Connect Instagram and Facebook again.": "L'accès Meta a pris fin (mot de passe changé, accès retiré ou expiré). Connectez Instagram et Facebook à nouveau.",
  "Meta asked us to slow down. The numbers will update later today.": "Meta demande de ralentir. Les chiffres se mettront à jour plus tard aujourd'hui.",
  "Meta didn't answer. Try again in a few minutes.": "Meta n'a pas répondu. Réessayez dans quelques minutes.",
  "Meta couldn't give these numbers.": "Meta n'a pas pu fournir ces chiffres.",
  "Meta didn't accept the sign-in. Try connecting again.": "Meta n'a pas accepté la connexion. Réessayez de vous connecter.",
  "Meta didn't give lasting access. Try connecting again.": "Meta n'a pas donné d'accès durable. Réessayez de vous connecter.",
  "Meta didn't say which account signed in. Try connecting again.": "Meta n'a pas dit quel compte s'est connecté. Réessayez de vous connecter.",
  "Meta didn't give access to this Page's leads. Connect again for leads, accept every permission, and use an account that manages the Page and can advertise on it.": "Meta n'a pas donné accès aux leads de cette Page. Reconnectez-vous pour les leads, acceptez toutes les autorisations, et utilisez un compte qui gère la Page et peut y faire de la publicité.",
  "Couldn't read this Page's leads. It will be tried again.": "Impossible de lire les leads de cette Page. Un nouvel essai suivra.",
  "This Page's access is missing. Connect Instagram and Facebook again, and tick this Page.": "L'accès à cette Page manque. Connectez Instagram et Facebook à nouveau, et cochez cette Page.",
};

// A stored reading message (a page's warning, an ended sign-in) in the person's language.
export function readingNote(message: string, lang: Lang): string;
export function readingNote(message: string | null, lang: Lang): string | null;
export function readingNote(message: string | null, lang: Lang) {
  return message && lang === "fr" ? (FRENCH[message] ?? message) : message;
}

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
export const standIn = () => (process.env.VERCEL ? null : process.env.ANALYTICS_STAND_IN || null);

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
