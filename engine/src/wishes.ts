// What the team chose on the launch form (videos.edit_wishes, written by the app: src/lib/edit-wishes.ts
// there). Anything left on "auto" is the editor's call. The rest are orders: they are told to every
// agent of the edit, and what code can hold to, code holds to.

import { z } from "zod";
import type { EditPlan } from "./plan.ts";

const text = (max: number) => z.string().transform((s) => s.trim().slice(0, max)).catch("").default("");
export const Wishes = z.object({
  length: z.enum(["auto", "15-30", "30-60", "60-90", "90-180"]).catch("auto").default("auto"),
  graphics: z.enum(["auto", "none", "light", "full"]).catch("auto").default("auto"),
  captions: z.enum(["auto", "spoken", "fr", "en", "none"]).catch("auto").default("auto"),
  rhythm: z.enum(["auto", "calm", "natural", "fast"]).catch("auto").default("auto"),
  joins: z.enum(["auto", "cuts", "smooth"]).catch("auto").default("auto"),
  music: z.enum(["auto", "none"]).catch("auto").default("auto"),
  open: text(400),
  show: text(400),
  avoid: text(600),
});
export type Wishes = z.infer<typeof Wishes>;
export const NO_WISHES: Wishes = Wishes.parse({});

export const parseWishes = (raw: unknown): Wishes => Wishes.catch(NO_WISHES).parse(raw && typeof raw === "object" ? raw : {});

// The length asked for, in seconds.
export const lengthOf = (w: Wishes): [number, number] | null => (w.length === "auto" ? null : (w.length.split("-").map(Number) as [number, number]));

const SAID: { [K in "graphics" | "captions" | "rhythm" | "joins" | "music"]: Partial<Record<Wishes[K], string>> } = {
  graphics: {
    none: "No graphics: no titles, cards, stickers or motion graphics. Captions only.",
    light: "Light graphics: a title and a few well-placed words, nothing more.",
    full: "Rich, explanatory motion graphics all along: diagrams, steps, numbers and callouts that show what is being said, at the moment it is said, with the footage still visible around them.",
  },
  captions: {
    spoken: "Captions in the language spoken.",
    fr: "Captions in French (translate them if another language is spoken).",
    en: "Captions in English (translate them if another language is spoken).",
    none: "No captions at all.",
  },
  rhythm: {
    calm: "A calm rhythm: shots breathe, few punch-ins, no speed effects.",
    natural: "A natural rhythm: the pace of the conversation, dead air removed.",
    fast: "A fast rhythm: tight cuts, frequent changes of size, no idle second. Every word still heard whole.",
  },
  joins: {
    cuts: "Straight cuts only, no transitions.",
    smooth: "Smooth joins: no abrupt cut or sudden change between sequences. Each change of place, subject or question passes through a short soft transition (0.3 to 0.5 s), and shots of the same take join without a jump.",
  },
  music: { none: "No music." },
};

// The orders, as every agent reads them; null when everything was left open.
export function describeWishes(w: Wishes): string | null {
  const range = lengthOf(w);
  const lines = [
    range && `Length: between ${range[0]} and ${range[1]} seconds.`,
    SAID.graphics[w.graphics],
    SAID.captions[w.captions],
    SAID.rhythm[w.rhythm],
    SAID.joins[w.joins],
    SAID.music[w.music],
    w.open && `Open on: ${w.open}`,
    w.show && `Must be seen or heard: ${w.show}`,
    w.avoid && `Never: ${w.avoid}`,
  ].filter(Boolean);
  return lines.length ? `What the team chose for this video before launching. These are orders and win over every skill:\n${lines.map((l) => `- ${l}`).join("\n")}` : null;
}

const CIRCLE = /\b(circles?|cercles?|encercl\w*|entour\w*)\b/i;
const NOT = /\b(no|not|never|without|remove|delete|drop|sans|aucuns?|pas|jamais|enl[eè]ve\w*|retire\w*|supprim\w*|efface\w*)\b/i;
// Hand-drawn circles were sent back every time the engine added them by itself: they only go in
// when someone asks for them in so many words.
export const wantsCircles = (notes: string | null | undefined) => (notes ?? "").split(/[.\n;!?]+/).some((s) => CIRCLE.test(s) && !NOT.test(s));

// Holds a plan to what code can hold it to; says what it changed.
export function obey(plan: EditPlan, w: Wishes, circles: boolean): { plan: EditPlan; changed: string[] } {
  const changed: string[] = [];
  let next = plan;
  const put = (what: string, change: Partial<EditPlan>) => {
    next = { ...next, ...change };
    changed.push(what);
  };
  if (!circles && next.graphics.some((g) => g.kind === "circle")) put("took out the drawn circles nobody asked for", { graphics: next.graphics.filter((g) => g.kind !== "circle") });
  if (w.graphics === "none" && (next.graphics.length || next.motion.length || next.on_screen_text.some((t) => t.style !== "caption") || next.overlays.some((o) => o.kind === "card")))
    put("no graphics, as chosen", { graphics: [], motion: [], on_screen_text: next.on_screen_text.filter((t) => t.style === "caption"), overlays: next.overlays.filter((o) => o.kind !== "card") });
  if (w.captions === "none" && (next.captions.mode !== "off" || next.on_screen_text.some((t) => t.style === "caption")))
    put("no captions, as chosen", { captions: { ...next.captions, mode: "off" }, on_screen_text: next.on_screen_text.filter((t) => t.style !== "caption") });
  if (w.joins === "cuts" && next.segments.some((s) => s.transition_in.type !== "cut"))
    put("straight cuts only, as chosen", { segments: next.segments.map((s) => ({ ...s, transition_in: { type: "cut" as const, seconds: 0 } })) });
  if (w.music === "none" && next.music.track) put("no music, as chosen", { music: { ...next.music, track: null, sections: [] } });
  return { plan: next, changed };
}
