import { l, type L, type T } from "@/lib/i18n";
import type { ClipSettings, Length } from "./settings";

// The words of the Mass clipping screens.

export const LENGTH_NAME: Record<Length, { name: L; line: L }> = {
  auto: { name: l("Whatever each idea needs", "Ce qu'il faut à chaque idée"), line: l("Most last 30 to 90 seconds", "La plupart durent de 30 à 90 secondes") },
  short: { name: l("Short", "Courts"), line: l("18 to 30 seconds", "18 à 30 secondes") },
  medium: { name: l("Medium", "Moyens"), line: l("35 to 55 seconds", "35 à 55 secondes") },
  long: { name: l("Long", "Longs"), line: l("1 to 2 minutes", "1 à 2 minutes") },
};

export const FRAMING_NAME: Record<ClipSettings["framing"], { name: L; line: L }> = {
  auto: { name: l("On its own", "Tout seul"), line: l("Follows whoever speaks", "Suit la personne qui parle") },
  speaker: { name: l("One person", "Une personne"), line: l("Always full screen", "Toujours en plein écran") },
  split: { name: l("Two people", "Deux personnes"), line: l("One above the other", "L'une au-dessus de l'autre") },
  window: { name: l("The whole picture", "L'image entière"), line: l("In a band, for screens and slides", "Dans une bande, pour les écrans et les diapos") },
};

// 42 s, 1:08
export const clockOf = (seconds: number) => (seconds < 60 ? `${Math.round(seconds)} s` : `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`);

// 1 h 24, 38 min
export function lastsOf(seconds: number) {
  const m = Math.max(1, Math.round(seconds / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}` : `${m} min`;
}

// Things the engine noticed about a clip (engine/src/clips/build.ts).
export const noteWords = (note: string, t: T): string | null =>
  ({
    tight_end: t("The end may be a little tight: listen to it", "La fin est peut-être un peu serrée : écoutez-la"),
    tight_cut: t("One cut is tight: listen to it", "Une coupe est serrée : écoutez-la"),
    best_there_was: t("The best there was, not a strong one: your call", "Le meilleur qu'il y avait, sans être fort : à vous de voir"),
    slow_start: t("The start may be slow: check it", "Le début est peut-être lent : vérifiez-le"),
    no_face: t("No face was found: check the framing", "Aucun visage trouvé : vérifiez le cadrage"),
  })[note] ?? null;
