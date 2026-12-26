import { clock, partsIn, shortDay, weekdayShort } from "../analytics/time.ts";
import type { Lang, T } from "../i18n.ts";

// How the Trial reels app says a day, an hour, a start.

// "Mon, Dec 28 · around 6 pm" / "Lun. 28 déc. · vers 18 h", on the account's own clock.
export function sayWhen(at: string, zone: string, lang: Lang, exact = false) {
  const p = partsIn(at, zone);
  const day = `${weekdayShort(p.weekday, lang)}${lang === "fr" ? "" : ","} ${shortDay(p.day, lang)}`;
  const hour = clock(p.hour, p.minute, lang);
  return `${day} · ${exact ? hour : lang === "fr" ? `vers ${hour}` : `around ${hour}`}`;
}

// 0:04
export const mark = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function startName(start: "whole" | "start" | "moment", from: number | null, t: T) {
  if (start === "start") return t(`Starts at ${mark(from ?? 0)}`, `Commence à ${mark(from ?? 0)}`);
  if (start === "moment") return t(`Opens on ${mark(from ?? 0)}`, `S'ouvre sur ${mark(from ?? 0)}`);
  return t("The whole video", "La vidéo entière");
}

// The colour a start keeps, on its letter and its curve. Checked side by side on the windows' glass.
export const LETTER_COLOR: Record<string, string> = { A: "#338ced", B: "#e76624", C: "#00a888", D: "#9887ef" };
export const colorOf = (letter: string) => LETTER_COLOR[letter] ?? "#9887ef";
