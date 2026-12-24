import { l, type L, type Lang } from "../i18n.ts";

// What the card payments decide without asking anyone: which key can be used, what a client
// accepts, when the next month is due, and what a refusal means in plain words.

// ---------------------------------------------------------------- the studio's key

// What was pasted: a key that can be used, and its mode, or what to paste instead.
export function readKey(key: string): { live: boolean } | { problem: L } {
  if (/^pk_/.test(key)) return { problem: l("That's the publishable key. The one to paste is the new key you just created: it starts with rk_.", "C'est la clé publique. Collez plutôt la nouvelle clé que vous venez de créer : elle commence par rk_.") };
  if (/^whsec_/.test(key)) return { problem: l("That's a webhook secret. Paste the key you created: it starts with rk_.", "C'est un secret de webhook. Collez la clé que vous avez créée : elle commence par rk_.") };
  if (/^sk_live_/.test(key)) return { problem: l("This key can do anything in your account, even send money out. Create one with “Full access (except sensitive permissions)”: it starts with rk_.", "Cette clé peut tout faire dans votre compte, même en sortir de l'argent. Créez-en une avec « Full access (except sensitive permissions) » : elle commence par rk_.") };
  if (/^(rk|sk)_test_[A-Za-z0-9_]{10,}$/.test(key)) return { live: false };
  if (/^rk_live_[A-Za-z0-9_]{10,}$/.test(key)) return { live: true };
  return { problem: l("This doesn't look like a Stripe key. Copy all of it: it starts with rk_.", "Ceci ne ressemble pas à une clé Stripe. Copiez-la en entier : elle commence par rk_.") };
}

// ---------------------------------------------------------------- what the client accepts

// Shown above the button, and kept with their name, the date and where they were.
export const agreement = (studio: string): L =>
  l(
    `I authorize ${studio} to charge my invoices to this card as they are issued, including my monthly plan. I see each invoice in Documents, and I can change or remove my card there at any time.`,
    `J'autorise ${studio} à prélever mes factures sur cette carte lorsqu'elles sont émises, y compris mon forfait mensuel. Je vois chaque facture dans Documents, et je peux y changer ou retirer ma carte en tout temps.`,
  );

// ---------------------------------------------------------------- the card

export type CardLook = { brand: string | null; last4: string | null; exp_month: number | null; exp_year: number | null };

const BRANDS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay", interac: "Interac", link: "Link" };
export const brandName = (brand: string | null, lang: Lang) => BRANDS[brand ?? ""] ?? (lang === "fr" ? "Carte" : "Card");
export const cardName = (card: CardLook, lang: Lang) => `${brandName(card.brand, lang)} •••• ${card.last4 ?? "••••"}`;

// A card works until the end of the month printed on it. "soon": it ends this month or the next.
export function cardAge(card: CardLook, today: string): "ok" | "soon" | "expired" {
  if (!card.exp_month || !card.exp_year) return "ok";
  const [y, m] = today.split("-").map(Number);
  const left = (card.exp_year - y) * 12 + (card.exp_month - m);
  return left < 0 ? "expired" : left < 2 ? "soon" : "ok";
}

// ---------------------------------------------------------------- the month

const pad = (n: number) => String(n).padStart(2, "0");

// The studio's day (Montréal), whatever the server's clock says.
export const studioDay = (at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(at);
export const studioHour = (at = new Date()) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(at));

// The same day of the next month; the 31st falls on the last day of a shorter one, then comes back.
export function nextMonth(date: string, day: number) {
  const [y, m] = date.split("-").map(Number);
  const year = m === 12 ? y + 1 : y;
  const month = m === 12 ? 1 : m + 1;
  return `${year}-${pad(month)}-${pad(Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()))}`;
}

// "1 janvier" is written "1er janvier"; `day` starts with the day, as dates do in French.
export const frenchDay = (day: string) => day.replace(/^1(?=\s)/, "1er");

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function dayAfter(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- refusals

// Stripe takes no card payment under 50 cents.
export const SMALLEST = 50;

const WHY: Record<string, L> = {
  insufficient_funds: l("Not enough money on the card.", "Fonds insuffisants sur la carte."),
  expired_card: l("The card has expired.", "La carte est expirée."),
  authentication_required: l("The bank wants the client to confirm this payment themselves.", "La banque demande que le client confirme lui-même ce paiement."),
  limit: l("The card has reached its limit.", "La carte a atteint sa limite."),
  later: l("The bank didn't answer. Try again in a few minutes.", "La banque n'a pas répondu. Réessayez dans quelques minutes."),
  declined: l("The bank declined the card.", "La banque a refusé la carte."),
  key: l("Stripe no longer accepts the studio's key. Link Stripe again.", "Stripe n'accepte plus la clé du studio. Reliez Stripe à nouveau."),
  refused: l("Stripe refused this payment. Look at it in your Stripe account.", "Stripe a refusé ce paiement. Regardez-le dans votre compte Stripe."),
  unreachable: l("Stripe couldn't be reached. Nothing was charged.", "Stripe est resté injoignable. Rien n'a été prélevé."),
};
const SAME: Record<string, string> = {
  authentication_not_handled: "authentication_required",
  card_velocity_exceeded: "limit",
  withdrawal_count_limit_exceeded: "limit",
  processing_error: "later",
  issuer_not_available: "later",
  try_again_later: "later",
  reenter_transaction: "later",
};
// Why a payment failed. A card reported lost or stolen reads as any refusal, as Stripe asks.
export const whyFailed = (problem: string | null): L => WHY[SAME[problem ?? ""] ?? problem ?? ""] ?? WHY.declined;
