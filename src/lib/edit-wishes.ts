import { l, type L } from "./i18n";
import { ASPECTS } from "./workflow";

// What the team chooses before an edit starts, so the first version is the right one. Kept on the
// video (videos.edit_wishes): the form opens on it again, and every later version follows it. The
// engine reads the same shape (engine/src/wishes.ts). "auto" leaves the choice to the engine.

export const WISHES = {
  length: { auto: l("Auto", "Auto"), "15-30": l("15–30 s", "15–30 s"), "30-60": l("30–60 s", "30–60 s"), "60-90": l("60–90 s", "60–90 s"), "90-180": l("Longer", "Plus long") },
  graphics: { auto: l("Auto", "Auto"), none: l("None", "Aucun"), light: l("A few", "Quelques-uns"), full: l("Rich", "Riches") },
  captions: { auto: l("Auto", "Auto"), fr: l("French", "Français"), en: l("English", "Anglais"), none: l("None", "Aucun") },
  rhythm: { auto: l("Auto", "Auto"), calm: l("Calm", "Calme"), natural: l("Natural", "Naturel"), fast: l("Fast", "Rapide") },
  joins: { auto: l("Auto", "Auto"), cuts: l("Cuts", "Coupes"), smooth: l("Smooth", "Fluides") },
  music: { auto: l("Auto", "Auto"), none: l("None", "Aucune") },
} satisfies Record<string, Record<string, L>>;

type Picks = { [K in keyof typeof WISHES]: keyof (typeof WISHES)[K] & string };
export type EditWishes = Picks & { open: string; show: string; avoid: string };
export type Shape = (typeof ASPECTS)[number];

export const PICKS = Object.keys(WISHES) as (keyof Picks)[];
const TEXTS = { open: 400, show: 400, avoid: 600 } as const;

export function readWishes(raw: unknown): EditWishes {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const picks = Object.fromEntries(PICKS.map((k) => [k, typeof from[k] === "string" && Object.hasOwn(WISHES[k], from[k]) ? from[k] : "auto"])) as Picks;
  const texts = Object.fromEntries(Object.entries(TEXTS).map(([k, max]) => [k, typeof from[k] === "string" ? from[k].trim().slice(0, max) : ""])) as Record<keyof typeof TEXTS, string>;
  return { ...picks, ...texts };
}

// What the launch form posted, or null when it had no choices in it (an edit started elsewhere).
export function postedWishes(form: FormData): { wishes: EditWishes; shape: Shape | null } | null {
  if (!form.has("wish_length")) return null;
  const shape = String(form.get("shape") ?? "");
  return {
    wishes: readWishes(Object.fromEntries([...PICKS, ...Object.keys(TEXTS)].map((k) => [k, form.get(`wish_${k}`)]))),
    shape: ASPECTS.includes(shape as Shape) ? (shape as Shape) : null,
  };
}
