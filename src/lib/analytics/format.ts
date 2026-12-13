// Numbers as people read them, in English or in French (Québec: "1 284", "12,9 k", "12 %").

import { localeOf, type Lang } from "@/lib/i18n";

// A number with at most `digits` decimals, written the language's way.
const num = (n: number, digits: number, lang: Lang) => n.toLocaleString(localeOf(lang), { minimumFractionDigits: 0, maximumFractionDigits: digits });

// 1,284 / 12.9K / 4.2M (French: 1 284 / 12,9 k / 4,2 M)
export function compact(n: number, lang: Lang = "en") {
  const abs = Math.abs(n);
  if (abs < 10_000) return full(n, lang);
  const fr = lang === "fr";
  if (abs < 1_000_000) return `${num(n / 1000, abs < 100_000 ? 1 : 0, lang)}${fr ? "\u00a0k" : "K"}`;
  return `${num(n / 1_000_000, abs < 10_000_000 ? 1 : 0, lang)}${fr ? "\u00a0M" : "M"}`;
}

export const full = (n: number, lang: Lang = "en") => Math.round(n).toLocaleString(localeOf(lang));

// 0.1234 -> "12%"; with one digit under 10%: "3.4%". (French: "12 %", "3,4 %".)
export function pct(fraction: number, digits?: number, lang: Lang = "en") {
  const value = fraction * 100;
  const d = digits ?? (Math.abs(value) < 10 ? 1 : 0);
  return `${num(value, d, lang)}${lang === "fr" ? "\u00a0%" : "%"}`;
}

// +12% / -8%
export const signed = (fraction: number, lang: Lang = "en") => `${fraction >= 0 ? "+" : "−"}${pct(Math.abs(fraction), Math.abs(fraction) < 0.1 ? 1 : 0, lang)}`;

// 2.4x, written with a real multiplication sign.
export const times = (ratio: number, lang: Lang = "en") => `${ratio >= 10 ? num(Math.round(ratio), 0, lang) : num(ratio, 1, lang)}×`;

// 72 -> "1 min 12 s"; 8.4 -> "8.4 s"
export function duration(seconds: number, lang: Lang = "en") {
  if (seconds < 60) return `${seconds < 10 ? num(Math.round(seconds * 10) / 10, 1, lang) : Math.round(seconds)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : s ? `${m} min ${s} s` : `${m} min`;
}

// All of the above in one language: `const { compact, pct } = numbers(t.lang)`.
export const numbers = (lang: Lang) => ({
  compact: (n: number) => compact(n, lang),
  full: (n: number) => full(n, lang),
  pct: (fraction: number, digits?: number) => pct(fraction, digits, lang),
  signed: (fraction: number) => signed(fraction, lang),
  times: (ratio: number) => times(ratio, lang),
  duration: (seconds: number) => duration(seconds, lang),
  // A decimal such as an average position: "4.5" / "4,5".
  decimal: (n: number, digits = 1) => n.toLocaleString(localeOf(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }),
});

// A caption cut to a readable length, on a word.
export function excerpt(text: string | null | undefined, max = 60) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 15)).replace(/[\s,.;:!?-]+$/, "")}…`;
}
