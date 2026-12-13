// Fonts and colors for an edit: the editor picks them before launching it, the way a brand
// guide sets them (three typefaces with three jobs, and the colors of each). They're saved on
// the video, and the edit engine sets every caption, title, card and the end card in them
// (engine/src/typefaces.ts has the same ids, with the font files).

import { l } from "@/lib/i18n";

export const FONT_ROLES = [
  { id: "title", label: l("Titles", "Titres"), hint: l("Big headlines, always in capitals", "Grands titres, toujours en majuscules") },
  { id: "accent", label: l("Accent words", "Mots d'accent"), hint: l("A word or two of a title, in italic", "Un ou deux mots d'un titre, en italique") },
  { id: "text", label: l("Text", "Texte"), hint: l("Captions and small text", "Sous-titres et petits textes") },
] as const;
export type FontRole = (typeof FONT_ROLES)[number]["id"];

export type TypeFont = { id: string; name: string; weight: number; italic?: boolean };

export const TYPE_FONTS: Record<FontRole, readonly TypeFont[]> = {
  title: [
    { id: "anton", name: "Anton", weight: 400 },
    { id: "oswald", name: "Oswald", weight: 700 },
    { id: "barlow", name: "Barlow Condensed", weight: 800 },
    { id: "bebas", name: "Bebas Neue", weight: 400 },
    { id: "archivo", name: "Archivo Black", weight: 400 },
    { id: "montserrat", name: "Montserrat", weight: 900 },
    { id: "poppins", name: "Poppins", weight: 900 },
    { id: "unbounded", name: "Unbounded", weight: 800 },
  ],
  accent: [
    { id: "bodoni", name: "Bodoni Moda", weight: 600, italic: true },
    { id: "playfair", name: "Playfair Display", weight: 700, italic: true },
    { id: "dmserif", name: "DM Serif Display", weight: 400, italic: true },
    { id: "instrument", name: "Instrument Serif", weight: 400, italic: true },
    { id: "cormorant", name: "Cormorant Garamond", weight: 600, italic: true },
  ],
  text: [
    { id: "montserrat", name: "Montserrat", weight: 600 },
    { id: "inter", name: "Inter", weight: 600 },
    { id: "poppins", name: "Poppins", weight: 600 },
    { id: "manrope", name: "Manrope", weight: 700 },
    { id: "space", name: "Space Grotesk", weight: 600 },
  ],
};

export const COLOR_ROLES = [
  { id: "title", label: l("Titles", "Titres") },
  { id: "accent", label: l("Accent words", "Mots d'accent") },
  { id: "text", label: l("Text", "Texte") },
  { id: "highlight", label: l("Highlight", "Surlignage"), hint: l("Highlighted words, lines, arrows", "Mots surlignés, lignes, flèches") },
  { id: "background", label: l("Background", "Fond"), hint: l("Boxes, cards, the end card", "Encadrés, cartes, carte de fin") },
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number]["id"];

export type Typography = { fonts: Record<FontRole, string>; colors: Record<ColorRole, string> };

export const TYPE_PRESETS: { id: string; name: string; typography: Typography }[] = [
  {
    id: "ocean",
    name: "Ocean",
    typography: {
      fonts: { title: "anton", accent: "bodoni", text: "montserrat" },
      colors: { title: "#168BDF", accent: "#F8F7F2", text: "#F8F7F2", highlight: "#FFD83D", background: "#103C62" },
    },
  },
  {
    id: "emerald",
    name: "Emerald",
    typography: {
      fonts: { title: "anton", accent: "playfair", text: "inter" },
      colors: { title: "#0FA67A", accent: "#FFFFFF", text: "#FFFFFF", highlight: "#0FA67A", background: "#083428" },
    },
  },
  {
    id: "gold",
    name: "Gold",
    typography: {
      fonts: { title: "bebas", accent: "dmserif", text: "poppins" },
      colors: { title: "#FFFFFF", accent: "#E9C46A", text: "#FFFFFF", highlight: "#E9C46A", background: "#141413" },
    },
  },
  {
    id: "punch",
    name: "Punch",
    typography: {
      fonts: { title: "archivo", accent: "instrument", text: "inter" },
      colors: { title: "#FFFFFF", accent: "#FFFFFF", text: "#FFFFFF", highlight: "#FF4D2E", background: "#111111" },
    },
  },
  {
    id: "blush",
    name: "Blush",
    typography: {
      fonts: { title: "montserrat", accent: "cormorant", text: "manrope" },
      colors: { title: "#F6E7D8", accent: "#F6E7D8", text: "#FFFFFF", highlight: "#E8A598", background: "#3B2A26" },
    },
  },
];

const HEX = /^#[0-9A-F]{6}$/;

export function sameTypography(a: Typography, b: Typography) {
  return FONT_ROLES.every((r) => a.fonts[r.id] === b.fonts[r.id]) && COLOR_ROLES.every((r) => a.colors[r.id] === b.colors[r.id]);
}

// A saved or posted choice, checked: known fonts and #RRGGBB colors only, else null.
export function parseTypography(value: unknown): Typography | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { fonts?: Record<string, unknown>; colors?: Record<string, unknown> };
  const fonts = {} as Typography["fonts"];
  for (const r of FONT_ROLES) {
    const id = v.fonts?.[r.id];
    if (typeof id !== "string" || !TYPE_FONTS[r.id].some((f) => f.id === id)) return null;
    fonts[r.id] = id;
  }
  const colors = {} as Typography["colors"];
  for (const r of COLOR_ROLES) {
    const c = v.colors?.[r.id];
    if (typeof c !== "string" || !HEX.test(c.toUpperCase())) return null;
    colors[r.id] = c.toUpperCase();
  }
  return { fonts, colors };
}

// ---------------------------------------------------------------- from the brand kit

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lightness = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
};
const saturation = (hex: string) => {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
};
// A color mixed toward black: a deep shade of the brand color for boxes and cards.
const deepen = (hex: string, keep: number) =>
  `#${rgb(hex)
    .map((c) => Math.round(c * keep * 255).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();

// A first choice made from the client's brand kit: its fonts where they fit a role, its
// strongest color for titles and highlights, its darkest (or a deep shade) for backgrounds.
export function typographyFromKit(kit: { fonts: string[]; colors: string[] } | null): Typography {
  const base = TYPE_PRESETS[0].typography;
  const named = (role: FontRole) => {
    const names = (kit?.fonts ?? []).map((n) => n.trim().toLowerCase());
    // The brand strategist saves its three fonts in role order: title, accent, text.
    const at = names[FONT_ROLES.findIndex((r) => r.id === role)];
    const placed = at ? TYPE_FONTS[role].find((f) => f.name.toLowerCase() === at)?.id : undefined;
    return placed ?? TYPE_FONTS[role].find((f) => names.includes(f.name.toLowerCase()))?.id;
  };
  const colors = (kit?.colors ?? []).map((c) => c.trim().toUpperCase()).filter((c) => HEX.test(c));
  if (!colors.length && !named("title") && !named("accent") && !named("text")) {
    return { fonts: base.fonts, colors: { title: "#FFFFFF", accent: "#FFFFFF", text: "#FFFFFF", highlight: "#F6D43A", background: "#141413" } };
  }
  const vivid = [...colors].filter((c) => lightness(c) > 0.2 && lightness(c) < 0.9).sort((a, b) => saturation(b) - saturation(a));
  const main = vivid[0] ?? colors.find((c) => lightness(c) > 0.2) ?? "#FFFFFF";
  const dark = colors.filter((c) => lightness(c) <= 0.2).sort((a, b) => lightness(a) - lightness(b))[0];
  return {
    fonts: { title: named("title") ?? base.fonts.title, accent: named("accent") ?? base.fonts.accent, text: named("text") ?? base.fonts.text },
    colors: {
      title: main,
      accent: "#FFFFFF",
      text: "#FFFFFF",
      highlight: vivid.find((c) => c !== main && lightness(c) >= 0.45) ?? main,
      background: dark ?? (main === "#FFFFFF" ? "#141413" : deepen(main, 0.28)),
    },
  };
}

// ---------------------------------------------------------------- the brand's own type

// What each font is like, for the brand strategist choosing a brand's typography from the fonts
// the edit engine draws.
export const FONT_CHARACTER: Record<FontRole, Record<string, string>> = {
  title: {
    anton: "tall condensed grotesque, loud and urgent: news, sport, food trucks, gyms",
    oswald: "sturdy condensed sans, classic and dependable: trades, barbers, coaching",
    barlow: "condensed and technical, clean and modern: tech, automotive, architecture",
    bebas: "all-caps condensed, cinematic and clean: real estate, events, film-like brands",
    archivo: "heavy and wide, punchy street energy: streetwear, music, youth brands",
    montserrat: "geometric black, modern and premium: clinics, beauty, agencies, real estate",
    poppins: "rounded geometric black, friendly and warm: cafés, bakeries, kids, local shops",
    unbounded: "wide and futuristic, creative tech: startups, gaming, creators",
  },
  accent: {
    bodoni: "high-contrast fashion serif italic, luxurious: fashion, jewellery, fine dining",
    playfair: "elegant editorial serif italic, refined: restaurants, weddings, interiors",
    dmserif: "warm display serif italic, friendly premium: bakeries, cafés, wellness",
    instrument: "thin refined italic, contemporary chic: design studios, skincare, galleries",
    cormorant: "classic Garamond italic, soft luxury: spas, florists, boutique hotels",
  },
  text: {
    montserrat: "geometric sans, modern and confident",
    inter: "neutral sans, very clear on small screens",
    poppins: "rounded geometric sans, friendly",
    manrope: "modern semi-rounded sans, calm and techy",
    space: "quirky grotesk, creative and distinctive",
  },
};

export type FontTrio = Record<FontRole, string>;

// The typography the brand strategist proposes (brand_strategies.charte.type): three fonts with
// a job each, the colors of the text on video, why, other options to switch to, and whether the
// studio approved it.
export type BrandType = {
  fonts: FontTrio;
  colors: Typography["colors"];
  why: string;
  options: { fonts: FontTrio; mood: string }[];
  approved_at: string | null;
};

const trioOf = (v: unknown): FontTrio | null => {
  if (!v || typeof v !== "object") return null;
  const out = {} as FontTrio;
  for (const r of FONT_ROLES) {
    const id = (v as Record<string, unknown>)[r.id];
    if (typeof id !== "string" || !TYPE_FONTS[r.id].some((f) => f.id === id)) return null;
    out[r.id] = id;
  }
  return out;
};

export function parseBrandType(v: unknown): BrandType | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const fonts = trioOf(o.fonts);
  const typography = fonts && parseTypography({ fonts, colors: o.colors });
  if (!fonts || !typography) return null;
  const options = (Array.isArray(o.options) ? o.options : [])
    .map((x) => ({ fonts: trioOf((x as Record<string, unknown>)?.fonts), mood: String((x as Record<string, unknown>)?.mood ?? "") }))
    .filter((x): x is { fonts: FontTrio; mood: string } => !!x.fonts);
  return { fonts, colors: typography.colors, why: typeof o.why === "string" ? o.why : "", options, approved_at: typeof o.approved_at === "string" ? o.approved_at : null };
}

export const fontName = (role: FontRole, id: string) => TYPE_FONTS[role].find((f) => f.id === id)?.name ?? id;
export const sameTrio = (a: FontTrio, b: FontTrio) => FONT_ROLES.every((r) => a[r.id] === b[r.id]);

// WCAG contrast between two #RRGGBB colors, 1 to 21.
export function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = rgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Text colors that read on their background: anything under 3:1 (big type) becomes white or near
// black, whichever reads better.
export function readableColors(colors: Typography["colors"]): Typography["colors"] {
  const bg = colors.background;
  const fix = (c: string, min: number) => (contrast(c, bg) >= min ? c : contrast("#FFFFFF", bg) >= contrast("#111111", bg) ? "#FFFFFF" : "#111111");
  return { ...colors, title: fix(colors.title, 3), accent: fix(colors.accent, 3), text: fix(colors.text, 4.5), highlight: fix(colors.highlight, 3) };
}

// The brand's typography for an edit: the approved (or proposed) choice, else what the kit gives.
export function typographyFromBrand(type: BrandType | null, kit: { fonts: string[]; colors: string[] } | null): Typography {
  return type ? { fonts: type.fonts, colors: type.colors } : typographyFromKit(kit);
}
