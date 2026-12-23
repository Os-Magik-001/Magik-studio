// Fonts and colors for an edit: the editor picks them before launching it, the way a brand
// guide sets them (three typefaces with three jobs, the colors of each, a gradient where there
// is one, and how the captions are written). They're saved on the video, and the edit engine
// sets every caption, title, card, thumbnail and the end card in them (engine/src/typefaces.ts
// has the same ids, with the font files). The ready-made styles are in edit-styles.ts.

import { l, type L } from "./i18n.ts";

export const FONT_ROLES = [
  { id: "title", label: l("Titles", "Titres"), hint: l("Big headlines, always in capitals", "Grands titres, toujours en majuscules") },
  { id: "accent", label: l("Accent words", "Mots d'accent"), hint: l("A word or two of a title, in italic or by hand", "Un ou deux mots d'un titre, en italique ou à la main") },
  { id: "text", label: l("Text", "Texte"), hint: l("Captions and small text", "Sous-titres et petits textes") },
] as const;
export type FontRole = (typeof FONT_ROLES)[number]["id"];

// `stretch`: a wide cut of a font that has one (CSS font-stretch).
export type TypeFont = { id: string; name: string; weight: number; italic?: boolean; stretch?: string };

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
    { id: "wide", name: "Archivo Expanded", weight: 900, stretch: "125%" },
    { id: "montserratit", name: "Montserrat Italic", weight: 900, italic: true },
    { id: "kanit", name: "Kanit Italic", weight: 800, italic: true },
    { id: "league", name: "League Gothic", weight: 400 },
    { id: "shoulders", name: "Big Shoulders", weight: 900 },
    { id: "sixcaps", name: "Six Caps", weight: 400 },
    { id: "outfit", name: "Outfit", weight: 800 },
    { id: "rubik", name: "Rubik", weight: 900 },
    { id: "bricolage", name: "Bricolage Grotesque", weight: 800 },
    { id: "syne", name: "Syne", weight: 800 },
    { id: "bowlby", name: "Bowlby One SC", weight: 400 },
    { id: "lilita", name: "Lilita One", weight: 400 },
    { id: "shrikhand", name: "Shrikhand", weight: 400 },
    { id: "alfaslab", name: "Alfa Slab One", weight: 400 },
    { id: "sancreek", name: "Sancreek", weight: 400 },
    { id: "playfair", name: "Playfair Display", weight: 900 },
    { id: "abril", name: "Abril Fatface", weight: 400 },
    { id: "cinzel", name: "Cinzel", weight: 700 },
    { id: "italiana", name: "Italiana", weight: 400 },
    { id: "limelight", name: "Limelight", weight: 400 },
    { id: "monoton", name: "Monoton", weight: 400 },
    { id: "orbitron", name: "Orbitron", weight: 800 },
    { id: "spacemono", name: "Space Mono", weight: 700 },
  ],
  accent: [
    { id: "bodoni", name: "Bodoni Moda", weight: 600, italic: true },
    { id: "playfair", name: "Playfair Display", weight: 700, italic: true },
    { id: "dmserif", name: "DM Serif Display", weight: 400, italic: true },
    { id: "instrument", name: "Instrument Serif", weight: 400, italic: true },
    { id: "cormorant", name: "Cormorant Garamond", weight: 600, italic: true },
    { id: "playfairblack", name: "Playfair Display Black", weight: 900, italic: true },
    { id: "fraunces", name: "Fraunces", weight: 600, italic: true },
    { id: "garamond", name: "EB Garamond", weight: 500, italic: true },
    { id: "vibes", name: "Great Vibes", weight: 400 },
    { id: "sacramento", name: "Sacramento", weight: 400 },
    { id: "yellowtail", name: "Yellowtail", weight: 400 },
    { id: "dafoe", name: "Mr Dafoe", weight: 400 },
    { id: "kaushan", name: "Kaushan Script", weight: 400 },
    { id: "pacifico", name: "Pacifico", weight: 400 },
    { id: "caveat", name: "Caveat", weight: 700 },
    { id: "covered", name: "Covered By Your Grace", weight: 400 },
    { id: "marker", name: "Permanent Marker", weight: 400 },
  ],
  text: [
    { id: "montserrat", name: "Montserrat", weight: 600 },
    { id: "inter", name: "Inter", weight: 600 },
    { id: "poppins", name: "Poppins", weight: 600 },
    { id: "manrope", name: "Manrope", weight: 700 },
    { id: "space", name: "Space Grotesk", weight: 600 },
    { id: "interlight", name: "Inter Light", weight: 300 },
    { id: "outfit", name: "Outfit", weight: 600 },
    { id: "jakarta", name: "Plus Jakarta Sans", weight: 700 },
    { id: "dmsans", name: "DM Sans", weight: 600 },
    { id: "figtree", name: "Figtree", weight: 700 },
    { id: "sora", name: "Sora", weight: 600 },
    { id: "lexend", name: "Lexend", weight: 600 },
    { id: "rubik", name: "Rubik", weight: 600 },
    { id: "nunito", name: "Nunito", weight: 800 },
    { id: "barlow", name: "Barlow", weight: 600 },
    { id: "lora", name: "Lora", weight: 600 },
    { id: "garamond", name: "EB Garamond", weight: 600 },
    { id: "dmserif", name: "DM Serif Display", weight: 400 },
    { id: "mono", name: "JetBrains Mono", weight: 700 },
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

// Where a gradient can fill the letters. Captions keep one color, so they stay easy to read;
// their highlighted words can shine.
export const GRADIENT_ROLES = ["title", "accent", "highlight"] as const;
export type GradientRole = (typeof GRADIENT_ROLES)[number];
// Two to four colors and a direction in degrees, as in CSS (90 is left to right, 180 is down).
export type Gradient = { stops: string[]; angle: number };

// How the captions are written (the engine's caption presets). None chosen: the engine picks
// what suits the video.
export const WRITING = [
  { id: "bold_pop", label: l("Pop", "Pop") },
  { id: "subtitle", label: l("Subtitles", "Sous-titres") },
  { id: "minimal", label: l("Quiet", "Discret") },
  { id: "editorial", label: l("Magazine", "Magazine") },
  { id: "mixed_type", label: l("Mixed", "Mixte") },
  { id: "karaoke_box", label: l("Read along", "Karaoké") },
  { id: "classic", label: l("Box", "Encadré") },
] as const satisfies readonly { id: string; label: L }[];
export type Writing = (typeof WRITING)[number]["id"];

// Where a video's look comes from: the client's brand (it follows the brand), or a look picked
// for this one video.
export type StyleSource = "brand" | "video";

export type Typography = {
  fonts: Record<FontRole, string>;
  colors: Record<ColorRole, string>;
  gradients?: Partial<Record<GradientRole, Gradient>>;
  writing?: Writing;
  source?: StyleSource;
};

// The look a brand with nothing to go by starts from.
const BASE: Typography = {
  fonts: { title: "anton", accent: "bodoni", text: "montserrat" },
  colors: { title: "#FFFFFF", accent: "#FFFFFF", text: "#FFFFFF", highlight: "#F6D43A", background: "#141413" },
};

const HEX = /^#[0-9A-F]{6}$/;

const sameGradient = (a: Gradient | undefined, b: Gradient | undefined) => (!a && !b) || (!!a && !!b && a.angle === b.angle && a.stops.join() === b.stops.join());

export const sameColors = (a: Typography["colors"], b: Typography["colors"]) => COLOR_ROLES.every((r) => a[r.id] === b[r.id]);

// The same look, wherever it came from.
export function sameTypography(a: Typography, b: Typography) {
  return (
    FONT_ROLES.every((r) => a.fonts[r.id] === b.fonts[r.id]) &&
    sameColors(a.colors, b.colors) &&
    GRADIENT_ROLES.every((r) => sameGradient(a.gradients?.[r], b.gradients?.[r])) &&
    a.writing === b.writing
  );
}

export function parseGradient(value: unknown): Gradient | null {
  const v = value as { stops?: unknown; angle?: unknown } | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.stops) || v.stops.length < 2 || v.stops.length > 4) return null;
  const stops = v.stops.map((c) => String(c).toUpperCase());
  if (!stops.every((c) => HEX.test(c))) return null;
  const angle = typeof v.angle === "number" && Number.isFinite(v.angle) ? ((Math.round(v.angle) % 360) + 360) % 360 : 90;
  return { stops, angle };
}

// A saved or posted choice, checked: known fonts and #RRGGBB colors only, else null. A gradient
// or a way of writing that can't be read is left out.
export function parseTypography(value: unknown): Typography | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { fonts?: Record<string, unknown>; colors?: Record<string, unknown>; gradients?: Record<string, unknown>; writing?: unknown; source?: unknown };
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
  const gradients: Typography["gradients"] = {};
  for (const r of GRADIENT_ROLES) {
    const g = parseGradient(v.gradients?.[r]);
    if (g) gradients[r] = g;
  }
  return {
    fonts,
    colors,
    ...(Object.keys(gradients).length ? { gradients } : {}),
    ...(WRITING.some((w) => w.id === v.writing) ? { writing: v.writing as Writing } : {}),
    ...(v.source === "brand" || v.source === "video" ? { source: v.source } : {}),
  };
}

export const gradientCss = (g: Gradient) => `linear-gradient(${g.angle}deg, ${g.stops.join(", ")})`;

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
  const base = BASE;
  const named = (role: FontRole) => {
    const names = (kit?.fonts ?? []).map((n) => n.trim().toLowerCase());
    // The brand strategist saves its three fonts in role order: title, accent, text.
    const at = names[FONT_ROLES.findIndex((r) => r.id === role)];
    const placed = at ? TYPE_FONTS[role].find((f) => f.name.toLowerCase() === at)?.id : undefined;
    return placed ?? TYPE_FONTS[role].find((f) => names.includes(f.name.toLowerCase()))?.id;
  };
  const colors = (kit?.colors ?? []).map((c) => c.trim().toUpperCase()).filter((c) => HEX.test(c));
  if (!colors.length && !named("title") && !named("accent") && !named("text")) {
    return { fonts: { ...base.fonts }, colors: { ...base.colors } };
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
    wide: "very wide and heavy, huge behind a person: fashion, real estate, agencies",
    montserratit: "geometric black in italic, fast and confident: sport, music, promotions",
    kanit: "slanted and sturdy, sporty: gyms, cars, delivery, events",
    league: "tall narrow poster gothic, classic headline: news, theatre, breweries",
    shoulders: "industrial condensed, city signage: construction, workshops, trades",
    sixcaps: "extremely tall and thin, fashion poster: galleries, perfume, fashion",
    outfit: "clean geometric bold, fresh and simple: clinics, apps, services",
    rubik: "chunky with soft corners, approachable: family businesses, delivery, retail",
    bricolage: "modern grotesque with character, hand-cut feel: studios, cafés, culture",
    syne: "wide art-school display, unexpected: art, architecture, creative agencies",
    bowlby: "fat poster capitals, loud and joyful: food, creators, promotions",
    lilita: "plump and playful: kids, ice cream, street food, games",
    shrikhand: "generous retro italic, sunny: restaurants, bakeries, summer events",
    alfaslab: "heavy slab serif, solid and proud: steakhouses, garages, breweries",
    sancreek: "western woodtype, festive: barbecue, rodeo, taquerias, saloons",
    playfair: "black editorial serif, magazine cover: weddings, interiors, fine food",
    abril: "fat fashion serif, dramatic contrast: beauty, magazines, boutiques",
    cinzel: "Roman inscription capitals, timeless prestige: law, jewellery, hotels, estates",
    italiana: "thin Italian display, quiet luxury: spas, couture, skincare",
    limelight: "art deco marquee: bars, theatres, cocktails, New Year",
    monoton: "neon tube lines: nightclubs, diners, retro events",
    orbitron: "squared futuristic: gaming, crypto, robotics",
    spacemono: "typewriter tech, raw: developers, archives, music",
  },
  accent: {
    bodoni: "high-contrast fashion serif italic, luxurious: fashion, jewellery, fine dining",
    playfair: "elegant editorial serif italic, refined: restaurants, weddings, interiors",
    dmserif: "warm display serif italic, friendly premium: bakeries, cafés, wellness",
    instrument: "thin refined italic, contemporary chic: design studios, skincare, galleries",
    cormorant: "classic Garamond italic, soft luxury: spas, florists, boutique hotels",
    playfairblack: "bold magazine italic, confident: restaurants, fashion, real estate",
    fraunces: "soft old-style italic, warm and crafted: bakeries, natural products",
    garamond: "bookish italic, discreet and cultured: law, education, wine",
    vibes: "formal calligraphy: weddings, perfumes, invitations",
    sacramento: "light monoline script, tender: florists, beauty, family",
    yellowtail: "retro brush script, lively: diners, real estate, testimonials",
    dafoe: "bold signature brush, energetic: music, sport, street food",
    kaushan: "rough brush script, dynamic: martial arts, food, adventure",
    pacifico: "round surf script, friendly: ice cream, beach, cafés",
    caveat: "neat handwriting, personal: coaches, teachers, creators",
    covered: "quick marker handwriting: creators, behind the scenes, tips",
    marker: "thick marker capitals, urgent: sales, street, workshops",
  },
  text: {
    montserrat: "geometric sans, modern and confident",
    inter: "neutral sans, very clear on small screens",
    poppins: "rounded geometric sans, friendly",
    manrope: "modern semi-rounded sans, calm and techy",
    space: "quirky grotesk, creative and distinctive",
    interlight: "very light sans, airy and premium",
    outfit: "simple geometric sans, fresh",
    jakarta: "contemporary sans, crisp and optimistic",
    dmsans: "low-contrast geometric sans, calm",
    figtree: "friendly clean sans, sunny",
    sora: "wide technical sans, digital",
    lexend: "extra legible sans, made for easy reading",
    rubik: "soft-cornered sans, approachable",
    nunito: "round sans, gentle and warm",
    barlow: "slightly condensed sans, road-sign clarity",
    lora: "sturdy text serif, warm and literary",
    garamond: "classic text serif, cultured",
    dmserif: "display serif in small sizes, cinematic subtitles",
    mono: "monospace, technical and precise",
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

// The brand's look for an edit: the one the studio saved as the client's brand, else the
// strategist's approved (or proposed) choice, else what the kit gives.
export function typographyFromBrand(type: BrandType | null, kit: { fonts: string[]; colors: string[]; typography?: unknown } | null): Typography {
  const saved = parseTypography(kit?.typography);
  const { source: _, ...look } = saved ?? (type ? { fonts: type.fonts, colors: type.colors } : typographyFromKit(kit));
  return { ...look, source: "brand" };
}
