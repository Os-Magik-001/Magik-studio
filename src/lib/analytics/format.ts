// Numbers as people read them.

// 1,284 / 12.9K / 4.2M
export function compact(n: number) {
  const abs = Math.abs(n);
  if (abs < 10_000) return Math.round(n).toLocaleString("en-US");
  if (abs < 1_000_000) return `${(n / 1000).toFixed(abs < 100_000 ? 1 : 0).replace(/\.0$/, "")}K`;
  return `${(n / 1_000_000).toFixed(abs < 10_000_000 ? 1 : 0).replace(/\.0$/, "")}M`;
}

export const full = (n: number) => Math.round(n).toLocaleString("en-US");

// 0.1234 -> "12%"; with one digit under 10%: "3.4%".
export function pct(fraction: number, digits?: number) {
  const value = fraction * 100;
  const d = digits ?? (Math.abs(value) < 10 ? 1 : 0);
  return `${value.toFixed(d).replace(/\.0$/, "")}%`;
}

// +12% / -8%
export const signed = (fraction: number) => `${fraction >= 0 ? "+" : "−"}${pct(Math.abs(fraction), Math.abs(fraction) < 0.1 ? 1 : 0)}`;

// 2.4x, written with a real multiplication sign.
export const times = (ratio: number) => `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1).replace(/\.0$/, "")}×`;

// 72 -> "1 min 12 s"; 8.4 -> "8 s"
export function duration(seconds: number) {
  if (seconds < 60) return `${seconds < 10 ? Math.round(seconds * 10) / 10 : Math.round(seconds)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : s ? `${m} min ${s} s` : `${m} min`;
}

// A caption cut to a readable length, on a word.
export function excerpt(text: string | null | undefined, max = 60) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 15)).replace(/[\s,.;:!?-]+$/, "")}…`;
}
