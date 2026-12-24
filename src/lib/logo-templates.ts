// What a client's logo is made of. The logo agent (designLogo in @/lib/agents) picks a layout, a
// font and colors from here and draws the mark itself (@/lib/logo-art); the browser draws the
// whole on a canvas (@/components/logo/draw-logo) and saves it as a transparent PNG.

import { cleanArt, contrast, readsOnWhite, type LogoArt } from "./logo-art.ts";

export const LOGO_FONTS = [
  { id: "bebas", name: "Bebas Neue", weight: 400, feel: "bold, condensed, sporty, urban" },
  { id: "archivo", name: "Archivo Black", weight: 400, feel: "heavy, confident, modern" },
  { id: "montserrat", name: "Montserrat", weight: 800, feel: "clean, geometric, versatile" },
  { id: "space", name: "Space Grotesk", weight: 700, feel: "techy, modern, friendly" },
  { id: "unbounded", name: "Unbounded", weight: 700, feel: "wide, playful, contemporary" },
  { id: "syne", name: "Syne", weight: 800, feel: "artsy, editorial, distinctive" },
  { id: "poppins", name: "Poppins", weight: 600, feel: "rounded, warm, approachable" },
  { id: "playfair", name: "Playfair Display", weight: 700, feel: "elegant, premium, editorial serif" },
  { id: "dmserif", name: "DM Serif Display", weight: 400, feel: "classic, luxurious serif" },
  { id: "cormorant", name: "Cormorant Garamond", weight: 600, feel: "refined, delicate, high-end serif" },
] as const;

export const LOGO_TEMPLATES = [
  { id: "stacked", hint: "the mark above the name, the tagline under it" },
  { id: "wordmark", hint: "the mark beside the name; with no mark, the name on its own" },
  { id: "underline", hint: "the name over a short bar, the mark in the middle of the bar" },
  { id: "monogram-circle", hint: "the mark (or the initials) in a disc of accent color, the name beside it" },
  { id: "monogram-tile", hint: "the mark (or the initials) in a rounded square of accent color, the name under it" },
  { id: "emblem", hint: "a round seal: the name along the top, the tagline along the bottom, the mark (or the initials) in the middle" },
] as const;

export type LogoFontId = (typeof LOGO_FONTS)[number]["id"];
export type LogoTemplateId = (typeof LOGO_TEMPLATES)[number]["id"];

export type LogoSpec = {
  template: LogoTemplateId;
  // The brand name as it appears in the logo, and an optional line under it.
  name: string;
  tagline: string;
  // 1 to 3 letters, for the badge, tile and emblem without a mark.
  initials: string;
  font: LogoFontId;
  uppercase: boolean;
  // Letter spacing in em, -0.05 to 0.4.
  tracking: number;
  // #RRGGBB. primary: the name; accent: the mark, the bar, the badge; background: a solid
  // ground, or null for a transparent logo.
  colors: { primary: string; accent: string; background: string | null };
  // The mark drawn for this client, or null for a logo made of letters.
  art: LogoArt | null;
};

const HEX = /^#[0-9a-f]{6}$/i;

export function initialsOf(name: string) {
  const words = name
    .replace(/[^\p{L}\p{N}\s&-]/gu, " ")
    .split(/[\s&-]+/)
    .filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [...(words[0] ?? "M")].slice(0, 2);
  return letters.join("").toUpperCase() || "M";
}

// A logo from anywhere (the agent, the database) made safe to draw.
export function cleanSpec(raw: unknown, fallbackName: string): LogoSpec {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<LogoSpec>;
  const pick = <T extends { id: string }>(list: readonly T[], id: unknown, dflt: T["id"]) => (list.some((x) => x.id === id) ? id : dflt) as T["id"];
  const name = (typeof r.name === "string" && r.name.trim() ? r.name.trim() : fallbackName).slice(0, 40);
  const colors = r.colors ?? { primary: "", accent: "", background: null };
  const color = (hex: unknown, dflt: string) => (typeof hex === "string" && HEX.test(hex) ? hex.toUpperCase() : dflt);
  return {
    template: pick(LOGO_TEMPLATES, r.template, "stacked"),
    name,
    tagline: typeof r.tagline === "string" ? r.tagline.trim().slice(0, 48) : "",
    initials: (typeof r.initials === "string" && r.initials.trim() ? r.initials.trim() : initialsOf(name)).slice(0, 3).toUpperCase(),
    font: pick(LOGO_FONTS, r.font, "montserrat"),
    uppercase: typeof r.uppercase === "boolean" ? r.uppercase : true,
    tracking: typeof r.tracking === "number" && Number.isFinite(r.tracking) ? Math.max(-0.05, Math.min(0.4, r.tracking)) : 0.04,
    colors: { primary: color(colors.primary, "#111111"), accent: color(colors.accent, "#8A6D1D"), background: colors.background ? color(colors.background, "#FFFFFF") : null },
    art: cleanArt(r.art),
  };
}

// The name must read on white, and so must a mark that stands on it directly.
export function readableSpec(spec: LogoSpec): LogoSpec {
  const held = spec.template === "monogram-circle" || spec.template === "monogram-tile" || spec.template === "emblem";
  return { ...spec, colors: { ...spec.colors, primary: readsOnWhite(spec.colors.primary, 4.5), accent: held && contrast(spec.colors.accent, "#FFFFFF") >= 1.25 ? spec.colors.accent : readsOnWhite(spec.colors.accent, 2.4) } };
}
