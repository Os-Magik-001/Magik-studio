// The first studio's share of what a franchise is paid, and its monthly statements. The amounts
// are worked out in the database (close_franchise_month); here is what the screens and the timer
// make of them. Pure: tested in src/lib/franchise/share.test.ts.

import { l, type L, type Lang } from "../i18n.ts";
import { formatMoney } from "../onboarding.ts";
import { monthWord, shiftMonth } from "../report/month.ts";

export const DEFAULT_SHARE = 30;

export const shareOf = (cents: number, percent: number) => Math.round((Math.max(0, cents) * percent) / 100);

// "30" or "27,5", as typed. Null: not a share.
export function readShare(raw: string): number | null {
  const n = Number(raw.trim().replace(/\s*%$/, "").replace(",", "."));
  return raw.trim() && Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : null;
}
// An amount to read at a glance: no cents when there are none.
export const sayMoney = (cents: number, currency: string, lang: Lang) => formatMoney(cents, currency, lang).replace(/[.,]00(?=\D*$)/, "");

export const sayShare = (percent: number, lang: Lang) => `${new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 2 }).format(percent)}${lang === "fr" ? "\u00a0" : ""}%`;

export type StatementState = "due" | "late" | "sent" | "paid";
export const stateOf = (s: { paid_at: string | null; sent_at: string | null; due_on: string }, today: string): StatementState => (s.paid_at ? "paid" : s.sent_at ? "sent" : s.due_on < today ? "late" : "due");

export const STATE: Record<StatementState, { label: L; tone: "success" | "warning" | "danger" | "accent" }> = {
  due: { label: l("To pay", "À payer"), tone: "warning" },
  late: { label: l("Late", "En retard"), tone: "danger" },
  sent: { label: l("Payment sent", "Paiement envoyé"), tone: "accent" },
  paid: { label: l("Received", "Reçu"), tone: "success" },
};

// The months that are over and still to close, oldest first ("2026-11-01"): after the last one
// closed, or from the franchise's first day. `today` and `startsOn` are days in the studio's own
// time zone. A closed month takes in whatever was missed before it, so two years back is enough.
export function monthsToClose(startsOn: string | null, lastClosed: string | null, today: string): string[] {
  if (!startsOn) return [];
  const last = shiftMonth(today.slice(0, 7), -1);
  let at = lastClosed ? shiftMonth(lastClosed.slice(0, 7), 1) : startsOn.slice(0, 7);
  if (at < shiftMonth(last, -24)) at = shiftMonth(last, -24);
  const out: string[] = [];
  for (; at <= last; at = shiftMonth(at, 1)) out.push(`${at}-01`);
  return out;
}

export const lastMonths = (today: string, n: number) => Array.from({ length: n }, (_, i) => `${shiftMonth(today.slice(0, 7), i - n + 1)}-01`);

// "for October", "d'octobre", "de mars": how a sentence names the month a statement is about.
export function ofMonth(month: string, lang: Lang) {
  const word = monthWord(month.slice(0, 7), lang);
  return lang === "en" ? `for ${word}` : /^[aeiouéè]/.test(word) ? `d'${word}` : `de ${word}`;
}
