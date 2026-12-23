import {
  Abril_Fatface,
  Alfa_Slab_One,
  Anton,
  Archivo,
  Archivo_Black,
  Barlow,
  Barlow_Condensed,
  Bebas_Neue,
  Big_Shoulders,
  Bodoni_Moda,
  Bowlby_One_SC,
  Bricolage_Grotesque,
  Caveat,
  Cinzel,
  Cormorant_Garamond,
  Covered_By_Your_Grace,
  DM_Sans,
  DM_Serif_Display,
  EB_Garamond,
  Figtree,
  Fraunces,
  Great_Vibes,
  Instrument_Serif,
  Inter,
  Italiana,
  JetBrains_Mono,
  Kanit,
  Kaushan_Script,
  League_Gothic,
  Lexend,
  Lilita_One,
  Limelight,
  Lora,
  Manrope,
  Monoton,
  Montserrat,
  Mr_Dafoe,
  Nunito,
  Orbitron,
  Oswald,
  Outfit,
  Pacifico,
  Permanent_Marker,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Rubik,
  Sacramento,
  Sancreek,
  Shrikhand,
  Six_Caps,
  Sora,
  Space_Grotesk,
  Space_Mono,
  Syne,
  Unbounded,
  Yellowtail,
} from "next/font/google";
import type { CSSProperties } from "react";
import { TYPE_FONTS, gradientCss, type FontRole, type GradientRole, type Typography } from "@/lib/typography";

// The edit fonts (TYPE_FONTS), self-hosted by next/font in the weight and style each is drawn in,
// so the picker and its preview show what the engine will draw. Nothing is preloaded: a font
// downloads when the picker first shows it.

const abril = Abril_Fatface({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const alfaslab = Alfa_Slab_One({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const anton = Anton({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const archivo = Archivo_Black({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const wide = Archivo({ axes: ["wdth"], subsets: ["latin"], display: "swap", preload: false });
const barlow = Barlow_Condensed({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const barlowText = Barlow({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const bebas = Bebas_Neue({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const bodoni = Bodoni_Moda({ weight: "600", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const bowlby = Bowlby_One_SC({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const bricolage = Bricolage_Grotesque({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const caveat = Caveat({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const cinzel = Cinzel({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const cormorant = Cormorant_Garamond({ weight: "600", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const covered = Covered_By_Your_Grace({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const dafoe = Mr_Dafoe({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const dmsans = DM_Sans({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const dmserif = DM_Serif_Display({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], display: "swap", preload: false });
const figtree = Figtree({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const fraunces = Fraunces({ weight: "600", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const garamond = EB_Garamond({ weight: "500", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const garamondText = EB_Garamond({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const instrument = Instrument_Serif({ weight: "400", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const inter = Inter({ weight: ["300", "600"], subsets: ["latin"], display: "swap", preload: false });
const italiana = Italiana({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const jakarta = Plus_Jakarta_Sans({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const kanit = Kanit({ weight: "800", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const kaushan = Kaushan_Script({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const league = League_Gothic({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const lexend = Lexend({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const lilita = Lilita_One({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const limelight = Limelight({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const lora = Lora({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const manrope = Manrope({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const marker = Permanent_Marker({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const mono = JetBrains_Mono({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const monoton = Monoton({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const montserrat = Montserrat({ weight: ["600", "900"], subsets: ["latin"], display: "swap", preload: false });
const montserratit = Montserrat({ weight: "900", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const nunito = Nunito({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const orbitron = Orbitron({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const oswald = Oswald({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const outfit = Outfit({ weight: ["600", "800"], subsets: ["latin"], display: "swap", preload: false });
const pacifico = Pacifico({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ weight: ["700", "900"], style: "italic", subsets: ["latin"], display: "swap", preload: false });
const playfairTitle = Playfair_Display({ weight: "900", subsets: ["latin"], display: "swap", preload: false });
const poppins = Poppins({ weight: ["600", "900"], subsets: ["latin"], display: "swap", preload: false });
const rubik = Rubik({ weight: ["600", "900"], subsets: ["latin"], display: "swap", preload: false });
const sacramento = Sacramento({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const sancreek = Sancreek({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const shoulders = Big_Shoulders({ weight: "900", subsets: ["latin"], display: "swap", preload: false, adjustFontFallback: false });
const shrikhand = Shrikhand({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const sixcaps = Six_Caps({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const sora = Sora({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const space = Space_Grotesk({ weight: "600", subsets: ["latin"], display: "swap", preload: false });
const spacemono = Space_Mono({ weight: "700", subsets: ["latin"], display: "swap", preload: false });
const syne = Syne({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const unbounded = Unbounded({ weight: "800", subsets: ["latin"], display: "swap", preload: false });
const vibes = Great_Vibes({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const yellowtail = Yellowtail({ weight: "400", subsets: ["latin"], display: "swap", preload: false });

type Face = { style: { fontFamily: string } };
const FACES: Record<FontRole, Record<string, Face>> = {
  title: {
    anton, oswald, barlow, bebas, archivo, montserrat, poppins, unbounded, wide, montserratit, kanit, league, shoulders, sixcaps, outfit, rubik,
    bricolage, syne, bowlby, lilita, shrikhand, alfaslab, sancreek, playfair: playfairTitle, abril, cinzel, italiana, limelight, monoton, orbitron, spacemono,
  },
  accent: { bodoni, playfair, dmserif, instrument, cormorant, playfairblack: playfair, fraunces, garamond, vibes, sacramento, yellowtail, dafoe, kaushan, pacifico, caveat, covered, marker },
  text: {
    montserrat, inter, poppins, manrope, space, interlight: inter, outfit, jakarta, dmsans, figtree, sora, lexend, rubik, nunito,
    barlow: barlowText, lora, garamond: garamondText, dmserif, mono,
  },
};

// How wide a letter is in each font, on average, in ems (capitals for titles): what sizes a sample
// so it fills its box and never spills, before the font has even loaded.
const WIDTH: Record<FontRole, Record<string, number>> = {
  title: { anton: 0.42, oswald: 0.47, barlow: 0.43, bebas: 0.35, archivo: 0.69, montserrat: 0.65, poppins: 0.59, unbounded: 0.77, wide: 0.81, montserratit: 0.65, kanit: 0.55, league: 0.32, shoulders: 0.42, sixcaps: 0.21, outfit: 0.58, rubik: 0.62, bricolage: 0.52, syne: 1.03, bowlby: 0.66, lilita: 0.52, shrikhand: 0.64, alfaslab: 0.7, sancreek: 0.5, playfair: 0.62, abril: 0.59, cinzel: 0.63, italiana: 0.52, limelight: 0.6, monoton: 0.66, orbitron: 0.71, spacemono: 0.61 },
  accent: { bodoni: 0.44, playfair: 0.45, dmserif: 0.42, instrument: 0.35, cormorant: 0.35, playfairblack: 0.47, fraunces: 0.47, garamond: 0.38, vibes: 0.27, sacramento: 0.3, yellowtail: 0.32, dafoe: 0.36, kaushan: 0.4, pacifico: 0.41, caveat: 0.35, covered: 0.39, marker: 0.51 },
  text: { montserrat: 0.53, inter: 0.46, poppins: 0.52, manrope: 0.49, space: 0.49, interlight: 0.47, outfit: 0.46, jakarta: 0.49, dmsans: 0.5, figtree: 0.47, sora: 0.52, lexend: 0.51, rubik: 0.5, nunito: 0.48, barlow: 0.44, lora: 0.48, garamond: 0.41, dmserif: 0.45, mono: 0.6 },
};

// The size, in cqw of the box around it, at which `text` is `width` cqw wide, at most `max`.
export const fitUnit = (role: FontRole, id: string, text: string, width: number, max: number) => Math.min(max, width / (Math.max(1, text.length) * (WIDTH[role][id] ?? 0.55) * 1.04));
export const fitText = (role: FontRole, id: string, text: string, width: number, max: number) => `${fitUnit(role, id, text, width, max).toFixed(2)}cqw`;

// CSS for text set in a role's font, as the engine draws it.
export function typeFontStyle(role: FontRole, id: string) {
  const font = TYPE_FONTS[role].find((f) => f.id === id) ?? TYPE_FONTS[role][0];
  return {
    fontFamily: FACES[role][font.id].style.fontFamily,
    fontWeight: font.weight,
    fontStyle: font.italic ? "italic" : "normal",
    ...(font.stretch ? { fontStretch: font.stretch } : {}),
  } as const;
}

// CSS that fills letters with a role's color, or with its gradient. The padding keeps swashes
// and slanted letters inside the painted box.
export function inkStyle(t: Typography, role: GradientRole): CSSProperties {
  const g = t.gradients?.[role];
  if (!g) return { color: t.colors[role] };
  return { backgroundImage: gradientCss(g), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent", padding: "0 0.08em", margin: "0 -0.08em", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" };
}
