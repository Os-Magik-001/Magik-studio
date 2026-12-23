// The fonts and colors an editor picks for a video before launching its edit, the way a
// brand guide sets them: three typefaces with three jobs (titles, accent words, text) and
// five colors. The app lists the same ids (src/lib/typography.ts) and saves the choice on
// the video; every caption, title, card, the end card, the motion templates, the designed
// graphics and the thumbnails are drawn with it. Titles, accent words and highlighted words may
// be filled with a gradient; where one can't be drawn, their plain color stands.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { GlobalFonts, type CanvasGradient, type SKRSContext2D } from "@napi-rs/canvas";
import { z } from "zod";

const FONTS_DIR = fileURLToPath(new URL("../assets/fonts", import.meta.url));

// The canvas can't choose a weight inside a variable font, so each choice has a static file
// at the weight it's drawn in (instances of the variable fonts, made with fontTools). Text
// faces have a heavier cut for word-by-word captions.
// `stretch`: a wide cut, for the browser pages (the static file is already wide).
type Face = { family: string; file: string; weight: number; italic?: boolean; heavy?: string; stretch?: string };
export const TYPEFACES = {
  title: {
    anton: { family: "Anton", file: "Anton-Regular.ttf", weight: 400 },
    oswald: { family: "Oswald", file: "Oswald-Bold.ttf", weight: 700 },
    barlow: { family: "Barlow Condensed", file: "BarlowCondensed-ExtraBold.ttf", weight: 800 },
    bebas: { family: "Bebas Neue", file: "BebasNeue-Regular.ttf", weight: 400 },
    archivo: { family: "Archivo Black", file: "ArchivoBlack-Regular.ttf", weight: 400 },
    montserrat: { family: "Montserrat", file: "Montserrat-Black.ttf", weight: 900 },
    poppins: { family: "Poppins", file: "Poppins-Black.ttf", weight: 900 },
    unbounded: { family: "Unbounded", file: "Unbounded-ExtraBold.ttf", weight: 800 },
    wide: { family: "Archivo", file: "Archivo-ExpandedBlack.ttf", weight: 900, stretch: "125%" },
    montserratit: { family: "Montserrat", file: "Montserrat-BlackItalic.ttf", weight: 900, italic: true },
    kanit: { family: "Kanit", file: "Kanit-ExtraBoldItalic.ttf", weight: 800, italic: true },
    league: { family: "League Gothic", file: "LeagueGothic-Regular.ttf", weight: 400 },
    shoulders: { family: "Big Shoulders", file: "BigShoulders-Black.ttf", weight: 900 },
    sixcaps: { family: "Six Caps", file: "SixCaps-Regular.ttf", weight: 400 },
    outfit: { family: "Outfit", file: "Outfit-ExtraBold.ttf", weight: 800 },
    rubik: { family: "Rubik", file: "Rubik-Black.ttf", weight: 900 },
    bricolage: { family: "Bricolage Grotesque", file: "BricolageGrotesque-ExtraBold.ttf", weight: 800 },
    syne: { family: "Syne", file: "Syne-ExtraBold.ttf", weight: 800 },
    bowlby: { family: "Bowlby One SC", file: "BowlbyOneSC-Regular.ttf", weight: 400 },
    lilita: { family: "Lilita One", file: "LilitaOne-Regular.ttf", weight: 400 },
    shrikhand: { family: "Shrikhand", file: "Shrikhand-Regular.ttf", weight: 400 },
    alfaslab: { family: "Alfa Slab One", file: "AlfaSlabOne-Regular.ttf", weight: 400 },
    sancreek: { family: "Sancreek", file: "Sancreek-Regular.ttf", weight: 400 },
    playfair: { family: "Playfair Display", file: "PlayfairDisplay-Black.ttf", weight: 900 },
    abril: { family: "Abril Fatface", file: "AbrilFatface-Regular.ttf", weight: 400 },
    cinzel: { family: "Cinzel", file: "Cinzel-Bold.ttf", weight: 700 },
    italiana: { family: "Italiana", file: "Italiana-Regular.ttf", weight: 400 },
    limelight: { family: "Limelight", file: "Limelight-Regular.ttf", weight: 400 },
    monoton: { family: "Monoton", file: "Monoton-Regular.ttf", weight: 400 },
    orbitron: { family: "Orbitron", file: "Orbitron-ExtraBold.ttf", weight: 800 },
    spacemono: { family: "Space Mono", file: "SpaceMono-Bold.ttf", weight: 700 },
  },
  accent: {
    bodoni: { family: "Bodoni Moda", file: "BodoniModa-SemiBoldItalic.ttf", weight: 600, italic: true },
    playfair: { family: "Playfair Display", file: "PlayfairDisplay-BoldItalic.ttf", weight: 700, italic: true },
    dmserif: { family: "DM Serif Display", file: "DMSerifDisplay-Italic.ttf", weight: 400, italic: true },
    instrument: { family: "Instrument Serif", file: "InstrumentSerif-Italic.ttf", weight: 400, italic: true },
    cormorant: { family: "Cormorant Garamond", file: "CormorantGaramond-SemiBoldItalic.ttf", weight: 600, italic: true },
    playfairblack: { family: "Playfair Display", file: "PlayfairDisplay-BlackItalic.ttf", weight: 900, italic: true },
    fraunces: { family: "Fraunces", file: "Fraunces-SemiBoldItalic.ttf", weight: 600, italic: true },
    garamond: { family: "EB Garamond", file: "EBGaramond-MediumItalic.ttf", weight: 500, italic: true },
    vibes: { family: "Great Vibes", file: "GreatVibes-Regular.ttf", weight: 400 },
    sacramento: { family: "Sacramento", file: "Sacramento-Regular.ttf", weight: 400 },
    yellowtail: { family: "Yellowtail", file: "Yellowtail-Regular.ttf", weight: 400 },
    dafoe: { family: "Mr Dafoe", file: "MrDafoe-Regular.ttf", weight: 400 },
    kaushan: { family: "Kaushan Script", file: "KaushanScript-Regular.ttf", weight: 400 },
    pacifico: { family: "Pacifico", file: "Pacifico-Regular.ttf", weight: 400 },
    caveat: { family: "Caveat", file: "Caveat-Bold.ttf", weight: 700 },
    covered: { family: "Covered By Your Grace", file: "CoveredByYourGrace-Regular.ttf", weight: 400 },
    marker: { family: "Permanent Marker", file: "PermanentMarker-Regular.ttf", weight: 400 },
  },
  text: {
    montserrat: { family: "Montserrat", file: "Montserrat-SemiBold.ttf", heavy: "Montserrat-ExtraBold.ttf", weight: 600 },
    inter: { family: "Inter", file: "Inter-SemiBold.ttf", heavy: "Inter-ExtraBold.ttf", weight: 600 },
    poppins: { family: "Poppins", file: "Poppins-SemiBold.ttf", heavy: "Poppins-ExtraBold.ttf", weight: 600 },
    manrope: { family: "Manrope", file: "Manrope-Bold.ttf", heavy: "Manrope-ExtraBold.ttf", weight: 700 },
    space: { family: "Space Grotesk", file: "SpaceGrotesk-SemiBold.ttf", heavy: "SpaceGrotesk-Bold.ttf", weight: 600 },
    interlight: { family: "Inter", file: "Inter-Light.ttf", heavy: "Inter-Medium.ttf", weight: 300 },
    outfit: { family: "Outfit", file: "Outfit-SemiBold.ttf", heavy: "Outfit-ExtraBold.ttf", weight: 600 },
    jakarta: { family: "Plus Jakarta Sans", file: "PlusJakartaSans-Bold.ttf", heavy: "PlusJakartaSans-ExtraBold.ttf", weight: 700 },
    dmsans: { family: "DM Sans", file: "DMSans-SemiBold.ttf", heavy: "DMSans-ExtraBold.ttf", weight: 600 },
    figtree: { family: "Figtree", file: "Figtree-Bold.ttf", heavy: "Figtree-Black.ttf", weight: 700 },
    sora: { family: "Sora", file: "Sora-SemiBold.ttf", heavy: "Sora-ExtraBold.ttf", weight: 600 },
    lexend: { family: "Lexend", file: "Lexend-SemiBold.ttf", heavy: "Lexend-ExtraBold.ttf", weight: 600 },
    rubik: { family: "Rubik", file: "Rubik-SemiBold.ttf", heavy: "Rubik-ExtraBold.ttf", weight: 600 },
    nunito: { family: "Nunito", file: "Nunito-ExtraBold.ttf", heavy: "Nunito-Black.ttf", weight: 800 },
    barlow: { family: "Barlow", file: "Barlow-SemiBold.ttf", heavy: "Barlow-ExtraBold.ttf", weight: 600 },
    lora: { family: "Lora", file: "Lora-SemiBold.ttf", heavy: "Lora-Bold.ttf", weight: 600 },
    garamond: { family: "EB Garamond", file: "EBGaramond-SemiBold.ttf", heavy: "EBGaramond-ExtraBold.ttf", weight: 600 },
    dmserif: { family: "DM Serif Display", file: "DMSerifDisplay-Regular.ttf", weight: 400 },
    mono: { family: "JetBrains Mono", file: "JetBrainsMono-Bold.ttf", heavy: "JetBrainsMono-ExtraBold.ttf", weight: 700 },
  },
} satisfies Record<string, Record<string, Face>>;

export type FontRole = keyof typeof TYPEFACES;
export const COLOR_ROLES = ["title", "accent", "text", "highlight", "background"] as const;
export const GRADIENT_ROLES = ["title", "accent", "highlight"] as const;
export type GradientRole = (typeof GRADIENT_ROLES)[number];
// Two to four colors and a direction in degrees, as in CSS (90 is left to right, 180 is down).
export type Gradient = { stops: string[]; angle: number };
// The caption presets the app offers as ways of writing (plan.ts has the same names).
export const WRITING = ["bold_pop", "subtitle", "minimal", "editorial", "mixed_type", "karaoke_box", "classic"] as const;
export type Writing = (typeof WRITING)[number];
export type Typography = {
  fonts: Record<FontRole, string>;
  colors: Record<(typeof COLOR_ROLES)[number], string>;
  gradients?: Partial<Record<GradientRole, Gradient>>;
  writing?: Writing;
  // Whose look it is: the client's brand, or one picked for this video.
  source?: "brand" | "video";
};

const face = (role: FontRole, id: string): Face => (TYPEFACES[role] as Record<string, Face>)[id];
const alias = (role: FontRole, id: string, heavy = false) => `Magik ${role} ${id}${heavy ? " heavy" : ""}`;

for (const role of Object.keys(TYPEFACES) as FontRole[]) {
  for (const [id, f] of Object.entries(TYPEFACES[role]) as [string, Face][]) {
    GlobalFonts.registerFromPath(path.join(FONTS_DIR, f.file), alias(role, id));
    if (f.heavy) GlobalFonts.registerFromPath(path.join(FONTS_DIR, f.heavy), alias(role, id, true));
  }
}

const HEX = /^#[0-9a-f]{6}$/i;
const Stored = z.object({
  fonts: z.object({ title: z.string(), accent: z.string(), text: z.string() }),
  colors: z.object(Object.fromEntries(COLOR_ROLES.map((r) => [r, z.string().regex(HEX)])) as Record<(typeof COLOR_ROLES)[number], z.ZodString>),
  gradients: z.record(z.string(), z.unknown()).optional().catch(undefined),
  writing: z.enum(WRITING).optional().catch(undefined),
  source: z.enum(["brand", "video"]).optional().catch(undefined),
});
const StoredGradient = z.object({ stops: z.array(z.string().regex(HEX)).min(2).max(4), angle: z.number() });

// The video's saved choice, or null when the editor didn't make one (the engine then styles the
// edit itself, as before). A font this engine doesn't have yet falls back to its role's first.
export function parseTypography(raw: unknown, warn?: (msg: string) => void): Typography | null {
  if (raw == null) return null;
  const parsed = Stored.safeParse(raw);
  if (!parsed.success) {
    warn?.("fonts and colors: unreadable, the engine styles the edit itself");
    return null;
  }
  const fonts = { ...parsed.data.fonts };
  for (const role of Object.keys(TYPEFACES) as FontRole[]) {
    if (face(role, fonts[role])) continue;
    const first = Object.keys(TYPEFACES[role])[0];
    warn?.(`fonts and colors: no ${role} font "${fonts[role]}" here, using ${first}`);
    fonts[role] = first;
  }
  // A gradient that can't be read leaves the role's plain color.
  const gradients: Typography["gradients"] = {};
  for (const role of GRADIENT_ROLES) {
    const g = StoredGradient.safeParse(parsed.data.gradients?.[role]);
    if (g.success) gradients[role] = g.data;
  }
  return {
    fonts,
    colors: { ...parsed.data.colors },
    ...(Object.keys(gradients).length ? { gradients } : {}),
    ...(parsed.data.writing ? { writing: parsed.data.writing } : {}),
    ...(parsed.data.source ? { source: parsed.data.source } : {}),
  };
}

// The paint for a role's letters inside a box: its gradient across the box (the corners get the
// first and last colors, as in CSS), or its plain color.
export function inkFill(ctx: SKRSContext2D, t: Typography, role: GradientRole, box: { x: number; y: number; w: number; h: number }): string | CanvasGradient {
  const g = t.gradients?.[role];
  return g ? gradientFill(ctx, g, box) : t.colors[role];
}
export function gradientFill(ctx: SKRSContext2D, g: Gradient, box: { x: number; y: number; w: number; h: number }): CanvasGradient {
  const a = (g.angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const half = (Math.abs(dx) * box.w + Math.abs(dy) * box.h) / 2;
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const fill = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  g.stops.forEach((c, i) => fill.addColorStop(i / (g.stops.length - 1), c));
  return fill;
}
export const gradientCss = (g: Gradient) => `linear-gradient(${g.angle}deg, ${g.stops.join(", ")})`;

// A canvas font string in the chosen face of a role.
export function canvasFont(t: Typography, role: FontRole, size: number, heavy = false) {
  const id = t.fonts[role];
  const f = face(role, id);
  return `${Math.round(size)}px "${alias(role, id, heavy && !!f.heavy)}", "Apple Color Emoji", sans-serif`;
}

// For the people writing about the edit (planner, motion designer): the faces by name.
export function describeTypography(t: Typography) {
  const f = (role: FontRole) => face(role, t.fonts[role]);
  const cut = (role: FontRole) => `${f(role).family}${f(role).stretch ? " Expanded" : ""}${f(role).italic ? " italic" : ""} ${f(role).weight}`;
  const paint = (role: GradientRole) => (t.gradients?.[role] ? `filled with the gradient ${gradientCss(t.gradients[role])} (plain ${t.colors[role]} where a gradient can't be drawn)` : `in ${t.colors[role]}`);
  return [
    `Titles: ${cut("title")}, always in capitals, ${paint("title")}.`,
    `Accent words (one or two words of a title, for emotion): ${cut("accent")}, ${paint("accent")}.`,
    `Text (captions, subtitles, small text): ${cut("text")}, in ${t.colors.text}.`,
    `Highlight (highlighted words, lines, underlines, arrows, circles): ${t.gradients?.highlight ? paint("highlight") : t.colors.highlight}.`,
    `Background (boxes, cards, the end card): ${t.colors.background}.`,
    t.writing && `Captions: the ${t.writing} preset.`,
  ]
    .filter(Boolean)
    .join("\n");
}

// The choice as the browser pages get it: each role's family, weight, style, color and gradient
// (a CSS linear-gradient, or null).
export function pageTypography(t: Typography) {
  const css = (r: GradientRole) => (t.gradients?.[r] ? gradientCss(t.gradients[r]) : null);
  const role = (r: FontRole, color: string) => {
    const f = face(r, t.fonts[r]);
    return { family: f.family, weight: f.weight, style: f.italic ? "italic" : "normal", stretch: f.stretch ?? "normal", color, gradient: r === "text" ? null : css(r) };
  };
  return {
    title: role("title", t.colors.title),
    accent: role("accent", t.colors.accent),
    text: role("text", t.colors.text),
    highlight: t.colors.highlight,
    highlightGradient: css("highlight"),
    background: t.colors.background,
  };
}

// @font-face rules that point the motion templates' own families at the chosen faces. They use
// the same descriptors as the defaults in motion/index.html, and the last rule wins. The
// templates set headlines in heavy Magik Sans (800), so heavy weights take the title face.
export function motionFaces(t: Typography) {
  const title = face("title", t.fonts.title);
  const accent = face("accent", t.fonts.accent);
  const text = face("text", t.fonts.text);
  const rule = (family: string, file: string, extra = "") => `@font-face { font-family: "${family}"; src: url("/fonts/${file}");${extra} }`;
  return [
    rule("Magik Heavy", title.file),
    rule("Magik Display", title.file),
    ...[500, 600].map((w) => rule("Magik Sans", text.file, ` font-weight: ${w};`)),
    ...[800, 900].map((w) => rule("Magik Sans", title.file, ` font-weight: ${w};`)),
    rule("Magik Serif", accent.file),
    rule("Magik Elegant", accent.file),
    rule("Magik Elegant", accent.file, " font-style: italic;"),
  ].join("\n");
}

// A change of look asked for in the notes of an edit ("captions in yellow", "another font"),
// as the editor puts it in its plan (plan.ts `restyle`). Null leaves a part as it is.
export type Restyle = {
  title_font?: string | null;
  accent_font?: string | null;
  text_font?: string | null;
  title_color?: string | null;
  accent_color?: string | null;
  text_color?: string | null;
  highlight_color?: string | null;
  background_color?: string | null;
  gradients?: { role: string; stops: string[]; angle: number }[] | null;
  captions?: string | null;
};

// The look with the asked changes, or null when nothing in it changes. A new plain color takes
// away the gradient it replaces. Unknown fonts and unreadable colors are left out.
export function applyRestyle(t: Typography, r: Restyle | null | undefined, warn: (msg: string) => void = () => {}): Typography | null {
  if (!r) return null;
  const next: Typography = { fonts: { ...t.fonts }, colors: { ...t.colors }, gradients: { ...t.gradients }, ...(t.writing ? { writing: t.writing } : {}), source: "video" };
  for (const role of ["title", "accent", "text"] as const) {
    const id = r[`${role}_font`]?.trim().toLowerCase();
    if (!id) continue;
    if (id in TYPEFACES[role]) next.fonts[role] = id;
    else warn(`asked for an unknown ${role} font (${id})`);
  }
  for (const role of COLOR_ROLES) {
    const c = r[`${role}_color`]?.trim();
    if (!c) continue;
    if (!HEX.test(c)) {
      warn(`asked for an unreadable ${role} color (${c})`);
      continue;
    }
    if (c.toUpperCase() === t.colors[role].toUpperCase()) continue;
    next.colors[role] = c.toUpperCase();
    if (role !== "text" && role !== "background") delete next.gradients![role];
  }
  for (const g of r.gradients ?? []) {
    const role = GRADIENT_ROLES.find((x) => x === g.role);
    const parsed = StoredGradient.safeParse(g);
    if (role && parsed.success) next.gradients![role] = { stops: parsed.data.stops.map((c) => c.toUpperCase()), angle: parsed.data.angle };
  }
  const writing = WRITING.find((w) => w === r.captions);
  if (writing) next.writing = writing;
  if (!Object.keys(next.gradients!).length) delete next.gradients;
  const same = JSON.stringify([next.fonts, next.colors, next.gradients ?? {}, next.writing ?? null]) === JSON.stringify([t.fonts, t.colors, t.gradients ?? {}, t.writing ?? null]);
  return same ? null : next;
}

// Text that reads on a background: the wanted color when it contrasts enough, else black or white.
export function readableOn(background: string, wanted: string) {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  if (!HEX.test(background) || !HEX.test(wanted)) return wanted;
  const [a, b] = [lum(background), lum(wanted)].sort((x, y) => y - x);
  if ((a + 0.05) / (b + 0.05) >= 3) return wanted;
  return lum(background) > 0.4 ? "#141413" : "#FFFFFF";
}
