// The logo creator's building blocks: a client without a brand builds a logo from these
// templates in the setup assistant. Suggestions (written by Claude when it's connected, from
// these lists) and the client's edits are all LogoSpecs; the browser draws them on a canvas
// and saves a transparent PNG as the brand's logo. Names and hints are in both languages.

import { l, type L } from "@/lib/i18n";

export const LOGO_FONTS = [
  { id: "bebas", name: "Bebas Neue", weight: 400, feel: l("bold, condensed, sporty, urban", "audacieuse, condensée, sportive, urbaine") },
  { id: "archivo", name: "Archivo Black", weight: 400, feel: l("heavy, confident, modern", "épaisse, assurée, moderne") },
  { id: "montserrat", name: "Montserrat", weight: 800, feel: l("clean, geometric, versatile", "nette, géométrique, polyvalente") },
  { id: "space", name: "Space Grotesk", weight: 700, feel: l("techy, modern, friendly", "techno, moderne, conviviale") },
  { id: "unbounded", name: "Unbounded", weight: 700, feel: l("wide, playful, contemporary", "large, ludique, contemporaine") },
  { id: "syne", name: "Syne", weight: 800, feel: l("artsy, editorial, distinctive", "artistique, éditoriale, singulière") },
  { id: "poppins", name: "Poppins", weight: 600, feel: l("rounded, warm, approachable", "arrondie, chaleureuse, accessible") },
  { id: "playfair", name: "Playfair Display", weight: 700, feel: l("elegant, premium, editorial serif", "élégante, haut de gamme, à empattements") },
  { id: "dmserif", name: "DM Serif Display", weight: 400, feel: l("classic, luxurious serif", "classique, luxueuse, à empattements") },
  { id: "cormorant", name: "Cormorant Garamond", weight: 600, feel: l("refined, delicate, high-end serif", "raffinée, délicate, à empattements") },
] as const;

export const LOGO_TEMPLATES = [
  { id: "wordmark", name: l("Wordmark", "Logotype"), hint: l("The name on its own, with an optional tagline under it", "Le nom seul, avec un slogan facultatif dessous") },
  { id: "underline", name: l("Underline", "Souligné"), hint: l("The name over a short accent bar", "Le nom sur une courte barre d'accent") },
  { id: "monogram-circle", name: l("Badge", "Badge"), hint: l("Initials in a circle, the name beside it", "Les initiales dans un cercle, le nom à côté") },
  { id: "monogram-tile", name: l("Tile", "Tuile"), hint: l("Initials in a rounded square, the name under it", "Les initiales dans un carré arrondi, le nom dessous") },
  { id: "stacked", name: l("Stacked", "Empilé"), hint: l("A symbol above the name and the tagline", "Un symbole au-dessus du nom et du slogan") },
  { id: "emblem", name: l("Emblem", "Emblème"), hint: l("A round seal: the name along the top, the tagline along the bottom", "Un sceau rond : le nom en haut, le slogan en bas") },
] as const;

export const LOGO_SYMBOLS = [
  { id: "none", name: l("None", "Aucun") },
  { id: "spark", name: l("Spark", "Étincelle") },
  { id: "star", name: l("Star", "Étoile") },
  { id: "diamond", name: l("Diamond", "Diamant") },
  { id: "circle", name: l("Ring", "Anneau") },
  { id: "bolt", name: l("Bolt", "Éclair") },
  { id: "leaf", name: l("Leaf", "Feuille") },
  { id: "wave", name: l("Wave", "Vague") },
  { id: "crown", name: l("Crown", "Couronne") },
  { id: "heart", name: l("Heart", "Cœur") },
  { id: "scissors", name: l("Scissors", "Ciseaux") },
  { id: "camera", name: l("Camera", "Caméra") },
  { id: "coffee", name: l("Cup", "Tasse") },
  { id: "home", name: l("House", "Maison") },
] as const;

export type LogoFontId = (typeof LOGO_FONTS)[number]["id"];
export type LogoTemplateId = (typeof LOGO_TEMPLATES)[number]["id"];
export type LogoSymbolId = (typeof LOGO_SYMBOLS)[number]["id"];

export type LogoSpec = {
  template: LogoTemplateId;
  // The brand name as it appears in the logo, and an optional line under it.
  name: string;
  tagline: string;
  // 1 to 3 letters, for the badge, tile and emblem templates.
  initials: string;
  font: LogoFontId;
  uppercase: boolean;
  // Letter spacing in em, -0.05 to 0.4.
  tracking: number;
  // #RRGGBB. primary: the name; accent: symbol, bar, badge; background: a solid ground, or
  // null for a transparent logo.
  colors: { primary: string; accent: string; background: string | null };
  symbol: LogoSymbolId;
};

// Ready-made color pairs the creator offers next to the color pickers.
export const LOGO_PALETTES: { name: L; primary: string; accent: string }[] = [
  { name: l("Black & gold", "Noir et or"), primary: "#111111", accent: "#F6D43A" },
  { name: l("Ink & red", "Encre et rouge"), primary: "#141414", accent: "#E0222B" },
  { name: l("Navy & gold", "Marine et or"), primary: "#14213D", accent: "#FCA311" },
  { name: l("Forest", "Forêt"), primary: "#1B4332", accent: "#95D5B2" },
  { name: l("Terracotta", "Terracotta"), primary: "#3D2C29", accent: "#E07A5F" },
  { name: l("Blush", "Rose poudré"), primary: "#4A2C3A", accent: "#F4A6B8" },
  { name: l("Ocean", "Océan"), primary: "#0B2545", accent: "#13C4A3" },
  { name: l("Violet", "Violet"), primary: "#231942", accent: "#9F86C0" },
  { name: l("Mono", "Mono"), primary: "#111111", accent: "#8A8A8A" },
  { name: l("White on black", "Blanc sur noir"), primary: "#FFFFFF", accent: "#F6D43A" },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function initialsOf(name: string) {
  const words = name
    .replace(/[^\p{L}\p{N}\s&-]/gu, " ")
    .split(/[\s&-]+/)
    .filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [...(words[0] ?? "M")].slice(0, 2);
  return letters.join("").toUpperCase() || "M";
}

// A spec from anywhere (Claude, a saved logo, the editor) made safe to draw.
export function cleanSpec(raw: Partial<LogoSpec> | null | undefined, fallbackName: string): LogoSpec {
  const r = raw ?? {};
  const pick = <T extends { id: string }>(list: readonly T[], id: unknown, dflt: T["id"]) =>
    (list.some((x) => x.id === id) ? id : dflt) as T["id"];
  const name = (typeof r.name === "string" && r.name.trim() ? r.name.trim() : fallbackName).slice(0, 40);
  const colors = r.colors ?? { primary: "#111111", accent: "#F6D43A", background: null };
  return {
    template: pick(LOGO_TEMPLATES, r.template, "wordmark"),
    name,
    tagline: typeof r.tagline === "string" ? r.tagline.trim().slice(0, 48) : "",
    initials: (typeof r.initials === "string" && r.initials.trim() ? r.initials.trim() : initialsOf(name)).slice(0, 3).toUpperCase(),
    font: pick(LOGO_FONTS, r.font, "montserrat"),
    uppercase: typeof r.uppercase === "boolean" ? r.uppercase : true,
    tracking: typeof r.tracking === "number" && Number.isFinite(r.tracking) ? Math.max(-0.05, Math.min(0.4, r.tracking)) : 0.04,
    colors: {
      primary: HEX.test(colors.primary ?? "") ? colors.primary.toUpperCase() : "#111111",
      accent: HEX.test(colors.accent ?? "") ? colors.accent.toUpperCase() : "#F6D43A",
      background: colors.background && HEX.test(colors.background) ? colors.background.toUpperCase() : null,
    },
    symbol: pick(LOGO_SYMBOLS, r.symbol, "none"),
  };
}

// Suggestions without Claude: the six templates, each with a font and palette that suit the
// client's personality words. Deterministic, so the same answers give the same ideas.
export function suggestLogos(name: string, tone = ""): LogoSpec[] {
  const t = tone.toLowerCase();
  const premium = /premium|luxe|lux|elegant|élégant|classy|chic|haut|high/.test(t);
  const playful = /fun|playful|drôle|funny|young|jeune|friendly|warm|chaleur/.test(t);
  const bold = /bold|audac|strong|fort|street|urban|sport|energ/.test(t);
  const fonts: LogoFontId[] = premium
    ? ["playfair", "cormorant", "dmserif", "montserrat", "syne", "bebas"]
    : playful
      ? ["unbounded", "poppins", "syne", "space", "bebas", "playfair"]
      : bold
        ? ["bebas", "archivo", "unbounded", "montserrat", "space", "dmserif"]
        : ["montserrat", "bebas", "playfair", "space", "archivo", "dmserif"];
  const palettes = premium ? [2, 0, 7, 4, 8, 1] : playful ? [5, 6, 0, 3, 4, 2] : [0, 1, 2, 6, 3, 8];
  const symbols: LogoSymbolId[] = ["none", "none", "spark", "none", "star", "none"];
  return LOGO_TEMPLATES.map((tpl, i) => {
    const p = LOGO_PALETTES[palettes[i % palettes.length]];
    return cleanSpec(
      {
        template: tpl.id,
        name,
        tagline: "",
        font: fonts[i % fonts.length],
        uppercase: !["playfair", "cormorant", "dmserif"].includes(fonts[i % fonts.length]),
        tracking: ["bebas", "montserrat", "space"].includes(fonts[i % fonts.length]) ? 0.08 : 0.02,
        colors: { primary: p.primary, accent: p.accent, background: null },
        symbol: tpl.id === "stacked" ? "spark" : symbols[i],
      },
      name,
    );
  });
}
