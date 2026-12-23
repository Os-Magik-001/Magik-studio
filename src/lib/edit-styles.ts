// Ready-made looks for an edit: how the words are written and colored in the reels the studio
// studied (its reference library, the engine's skills and learning reports), without the reels
// themselves. A style is a trio of fonts, a palette, sometimes a gradient, and a way of writing
// the captions. Every color of words here reads over footage (test/typefaces.test.ts checks it).

import { l, type L } from "./i18n.ts";
import type { Gradient, GradientRole, Typography, Writing } from "./typography.ts";

// ---------------------------------------------------------------- gradients

const G = {
  gold: { name: l("Gold", "Or"), stops: ["#FFF3B0", "#F2C230", "#C98A12"], angle: 180 },
  champagne: { name: l("Champagne", "Champagne"), stops: ["#FBF3DF", "#E7CFA0", "#BF9B5F"], angle: 180 },
  rosegold: { name: l("Rose gold", "Or rose"), stops: ["#FFE4DC", "#F0A899", "#D07F74"], angle: 180 },
  copper: { name: l("Copper", "Cuivre"), stops: ["#FFD9B8", "#E08D4F", "#C06A33"], angle: 180 },
  chrome: { name: l("Chrome", "Chrome"), stops: ["#FFFFFF", "#C9D2DC", "#8E9BAA"], angle: 180 },
  pearl: { name: l("Pearl", "Perle"), stops: ["#FFFFFF", "#E9DFD3"], angle: 180 },
  lemon: { name: l("Lemon", "Citron"), stops: ["#FFF7B0", "#FFE95E", "#FFCF1F"], angle: 180 },
  fire: { name: l("Fire", "Feu"), stops: ["#FFE45C", "#FF8A1F", "#FF4A36"], angle: 180 },
  sunset: { name: l("Sunset", "Coucher de soleil"), stops: ["#FFD66B", "#FF7A4D", "#FF4F8B"], angle: 90 },
  peach: { name: l("Peach", "Pêche"), stops: ["#FFE3B3", "#FF9E80"], angle: 90 },
  coral: { name: l("Coral reef", "Corail"), stops: ["#5FE1F2", "#FF8F7A"], angle: 90 },
  red: { name: l("Cherry", "Cerise"), stops: ["#FF9A8C", "#F5443A"], angle: 180 },
  berry: { name: l("Berry", "Framboise"), stops: ["#FFB3C6", "#F0508A"], angle: 90 },
  hotpink: { name: l("Hot pink", "Rose vif"), stops: ["#FFC2E8", "#FF4FB8"], angle: 90 },
  candy: { name: l("Candy", "Bonbon"), stops: ["#FF8AD4", "#FFB86B"], angle: 90 },
  violet: { name: l("Violet", "Violet"), stops: ["#C9A4FF", "#FF7AC8"], angle: 90 },
  grape: { name: l("Grape", "Raisin"), stops: ["#D2B0FF", "#8C8BFF"], angle: 90 },
  dusk: { name: l("Dusk", "Crépuscule"), stops: ["#FFC3A0", "#B39CFF"], angle: 90 },
  electric: { name: l("Electric", "Électrique"), stops: ["#A6CBFF", "#5B7CFF"], angle: 90 },
  sky: { name: l("Sky", "Ciel"), stops: ["#A9DDF7", "#3AA7E8"], angle: 90 },
  ocean: { name: l("Lagoon", "Lagon"), stops: ["#7CF1E6", "#2FA8FF"], angle: 90 },
  aqua: { name: l("Aqua", "Aqua"), stops: ["#C6FBFF", "#3CCBE6"], angle: 180 },
  ice: { name: l("Ice", "Glace"), stops: ["#FFFFFF", "#BFE4FF"], angle: 180 },
  mint: { name: l("Mint", "Menthe"), stops: ["#D3FFE9", "#3FE0A1"], angle: 90 },
  emerald: { name: l("Emerald", "Émeraude"), stops: ["#8FF0C8", "#12B886"], angle: 180 },
  lime: { name: l("Lime", "Lime"), stops: ["#F2FF8A", "#9BEA3B"], angle: 90 },
  sand: { name: l("Sand", "Sable"), stops: ["#FFF6E0", "#E6C79C"], angle: 180 },
  aurora: { name: l("Aurora", "Aurore"), stops: ["#7CFFCB", "#74A8FF", "#D08BFF"], angle: 90 },
  holo: { name: l("Holographic", "Holographique"), stops: ["#9BF6FF", "#CDB4FF", "#FFC6FF"], angle: 45 },
  tropic: { name: l("Tropic", "Tropiques"), stops: ["#FFE66D", "#4ECDC4"], angle: 90 },
} as const;
export type GradientId = keyof typeof G;
export const GRADIENTS = (Object.keys(G) as GradientId[]).map((id) => ({ id, name: G[id].name as L, gradient: { stops: [...G[id].stops], angle: G[id].angle } as Gradient }));
const gradientOf = (id: GradientId): Gradient => ({ stops: [...G[id].stops], angle: G[id].angle });

// ---------------------------------------------------------------- palettes

// Titles, accent words, text, highlight, background.
const P = {
  ocean: ["#168BDF", "#F8F7F2", "#F8F7F2", "#FFD83D", "#103C62"],
  emerald: ["#0FA67A", "#FFFFFF", "#FFFFFF", "#0FA67A", "#083428"],
  gold: ["#FFFFFF", "#E9C46A", "#FFFFFF", "#E9C46A", "#141413"],
  punch: ["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FF4D2E", "#111111"],
  blush: ["#F6E7D8", "#F6E7D8", "#FFFFFF", "#E8A598", "#3B2A26"],
  white: ["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF", "#101012"],
  sunny: ["#F5E21A", "#FFF6C9", "#FFF6C9", "#F5E21A", "#17150A"],
  taxi: ["#FFD935", "#FFFFFF", "#FFFFFF", "#FFD935", "#141414"],
  cream: ["#F3E9D2", "#E8C872", "#F3E9D2", "#E8C872", "#2B241A"],
  paper: ["#F2F0E6", "#F0CC48", "#F2F0E6", "#F0CC48", "#3A2516"],
  burgundy: ["#FFFFFF", "#E9C46A", "#FFF4E6", "#E9C46A", "#5E1224"],
  wine: ["#F7DCE1", "#F2B5C0", "#FFFFFF", "#F06C86", "#3A0D1B"],
  electric: ["#FFFFFF", "#8FB4FF", "#FFFFFF", "#6C8CFF", "#050B2E"],
  sky: ["#FFFFFF", "#A9DDF7", "#FFFFFF", "#5CBDF2", "#0B3B5E"],
  slate: ["#FFFFFF", "#C7D3DE", "#FFFFFF", "#9FB6C9", "#2C3540"],
  coralsky: ["#FFFFFF", "#FF9C8F", "#FFFFFF", "#FF8A80", "#0A4F85"],
  redink: ["#FFFFFF", "#FF5A4D", "#FFFFFF", "#FF7A6B", "#2A0E0C"],
  hotpink: ["#FFFFFF", "#FF8FD2", "#FFFFFF", "#FF5FBE", "#2A0A22"],
  lilac: ["#FFFFFF", "#C9A4FF", "#FFFFFF", "#B79BFF", "#2A1B4A"],
  teal: ["#FFFFFF", "#7FE3EA", "#FFFFFF", "#36C4D4", "#073B42"],
  forest: ["#F4F1E4", "#BFD8A8", "#F4F1E4", "#9CCB7A", "#1E3324"],
  olive: ["#F5F1DE", "#D9CF8E", "#F5F1DE", "#C9C06A", "#33341C"],
  terracotta: ["#FFF3E6", "#F0A987", "#FFF3E6", "#E88A62", "#4A2115"],
  mustard: ["#FFF7E3", "#F0B93A", "#FFF7E3", "#F0B93A", "#3B2A08"],
  chili: ["#FFF0DE", "#FFC24A", "#FFF0DE", "#FF6A3D", "#4A0F0A"],
  sorbet: ["#FFFFFF", "#FFB8A0", "#FFFFFF", "#FFC76B", "#7A2E4B"],
  mintcream: ["#EFFFF7", "#9BF0CC", "#FFFFFF", "#5FE3AE", "#0E3B30"],
  limeink: ["#D8FF3E", "#FFFFFF", "#FFFFFF", "#D8FF3E", "#12140A"],
  orange: ["#FF8A3D", "#FFFFFF", "#FFFFFF", "#FF8A3D", "#1B120C"],
  neon: ["#7CF9FF", "#FF7AE3", "#FFFFFF", "#7CF9FF", "#0B0620"],
  acid: ["#FFFFFF", "#B8FF5C", "#FFFFFF", "#B8FF5C", "#0A1204"],
  steel: ["#F4F7FA", "#B8C6D4", "#F4F7FA", "#FFB020", "#1C2329"],
  champagne: ["#F8EFDD", "#E3C48F", "#FFFFFF", "#E3C48F", "#1D1A16"],
  marble: ["#FFFFFF", "#D9CBB8", "#FFFFFF", "#CDB793", "#4A443C"],
  navy: ["#FFFFFF", "#D8BE82", "#FFFFFF", "#D8BE82", "#0F1F3D"],
  clinic: ["#FFFFFF", "#A5E3E0", "#FFFFFF", "#6FD0CB", "#0F4A52"],
} as const;
export type PaletteId = keyof typeof P;
const colorsOf = (id: PaletteId): Typography["colors"] => {
  const [title, accent, text, highlight, background] = P[id];
  return { title, accent, text, highlight, background };
};
export const PALETTES = (Object.keys(P) as PaletteId[]).map((id) => ({ id, colors: colorsOf(id) }));

// ---------------------------------------------------------------- styles

export const STYLE_MOODS = [
  { id: "bold", label: l("Bold", "Percutant") },
  { id: "gradient", label: l("Gradient", "Dégradé") },
  { id: "luxury", label: l("Luxury", "Luxe") },
  { id: "clean", label: l("Clean", "Épuré") },
  { id: "editorial", label: l("Magazine", "Magazine") },
  { id: "warm", label: l("Warm", "Chaleureux") },
  { id: "fun", label: l("Fun", "Joyeux") },
  { id: "night", label: l("Night", "Nuit") },
] as const;
export type StyleMood = (typeof STYLE_MOODS)[number]["id"];

export type EditStyle = { id: string; name: L; mood: StyleMood; typography: Typography };

type Fills = Partial<Record<GradientRole, GradientId>>;
function style(id: string, name: L, mood: StyleMood, [title, accent, text]: [string, string, string], palette: PaletteId, writing?: Writing, fills?: Fills): EditStyle {
  const gradients = Object.fromEntries(Object.entries(fills ?? {}).map(([role, g]) => [role, gradientOf(g)])) as Typography["gradients"];
  return { id, name, mood, typography: { fonts: { title, accent, text }, colors: colorsOf(palette), ...(fills ? { gradients } : {}), ...(writing ? { writing } : {}) } };
}

export const EDIT_STYLES: EditStyle[] = [
  // Big words that carry the hook.
  style("behind", l("Big White", "Grand blanc"), "bold", ["wide", "yellowtail", "inter"], "white", "minimal"),
  style("punch", l("Punch", "Punch"), "bold", ["archivo", "instrument", "inter"], "punch", "bold_pop"),
  style("yellowserif", l("Yellow Press", "Presse jaune"), "bold", ["bebas", "playfair", "dmserif"], "sunny", "editorial"),
  style("sunblock", l("Sun Block", "Plein soleil"), "bold", ["bowlby", "covered", "lora"], "taxi", "subtitle"),
  style("ocean", l("Ocean", "Océan"), "bold", ["anton", "bodoni", "montserrat"], "ocean"),
  style("headline", l("Headline", "À la une"), "bold", ["league", "playfairblack", "dmsans"], "taxi", "bold_pop"),
  style("sprint", l("Sprint", "Sprint"), "bold", ["kanit", "kaushan", "barlow"], "limeink", "bold_pop"),
  style("workshop", l("Workshop", "Atelier"), "bold", ["shoulders", "marker", "barlow"], "steel", "classic"),
  style("arena", l("Arena", "Aréna"), "bold", ["montserratit", "dafoe", "montserrat"], "redink", "bold_pop"),
  style("amber", l("High Vis", "Haute visibilité"), "bold", ["barlow", "caveat", "manrope"], "orange", "bold_pop"),

  // Letters filled with color.
  style("hotline", l("Hot Line", "Ligne chaude"), "gradient", ["poppins", "instrument", "interlight"], "hotpink", "minimal", { title: "hotpink", highlight: "hotpink" }),
  style("clearsky", l("Clear Sky", "Ciel clair"), "gradient", ["poppins", "playfairblack", "poppins"], "sky", "mixed_type", { title: "sky", highlight: "sky" }),
  style("sunsetdrive", l("Sunset Drive", "Fin de journée"), "gradient", ["montserratit", "yellowtail", "montserrat"], "sorbet", "bold_pop", { title: "sunset", highlight: "peach" }),
  style("auroranight", l("Aurora", "Aurore"), "gradient", ["unbounded", "instrument", "space"], "electric", "mixed_type", { title: "aurora", highlight: "aurora" }),
  style("violethour", l("Violet Hour", "Heure violette"), "gradient", ["outfit", "bodoni", "outfit"], "lilac", "mixed_type", { title: "violet", accent: "grape", highlight: "violet" }),
  style("liquidgold", l("Liquid Gold", "Or liquide"), "gradient", ["anton", "playfair", "montserrat"], "gold", "bold_pop", { title: "gold", highlight: "gold" }),
  style("reef", l("Reef", "Récif"), "gradient", ["wide", "instrument", "jakarta"], "teal", "mixed_type", { title: "coral", highlight: "coral" }),
  style("firecracker", l("Firecracker", "Pétard"), "gradient", ["bowlby", "marker", "rubik"], "chili", "bold_pop", { title: "fire", highlight: "lemon" }),
  style("lagoon", l("Lagoon", "Lagon"), "gradient", ["syne", "fraunces", "sora"], "teal", "subtitle", { title: "ocean", highlight: "ocean" }),
  style("chromeheart", l("Chrome", "Chrome"), "gradient", ["archivo", "dafoe", "inter"], "slate", "minimal", { title: "chrome" }),
  style("holo", l("Holo", "Holo"), "gradient", ["bricolage", "sacramento", "figtree"], "lilac", "bold_pop", { title: "holo", highlight: "holo" }),
  style("limelight", l("Lime Juice", "Jus de lime"), "gradient", ["kanit", "caveat", "lexend"], "acid", "bold_pop", { title: "lime", highlight: "lime" }),

  // Quiet money.
  style("gold", l("Gold", "Or"), "luxury", ["bebas", "dmserif", "poppins"], "gold", "subtitle"),
  style("maison", l("Maison", "Maison"), "luxury", ["italiana", "cormorant", "interlight"], "champagne", "minimal", { title: "champagne" }),
  style("empire", l("Empire", "Empire"), "luxury", ["cinzel", "garamond", "garamond"], "navy", "subtitle", { title: "champagne" }),
  style("burgundy", l("Burgundy", "Bourgogne"), "luxury", ["abril", "vibes", "lora"], "burgundy", "editorial", { accent: "gold" }),
  style("rosesalon", l("Rose Salon", "Salon rose"), "luxury", ["playfair", "sacramento", "dmsans"], "blush", "minimal", { title: "rosegold" }),
  style("marble", l("Marble", "Marbre"), "luxury", ["cinzel", "vibes", "jakarta"], "marble", "subtitle"),
  style("penthouse", l("Penthouse", "Penthouse"), "luxury", ["bebas", "bodoni", "interlight"], "champagne", "minimal", { accent: "champagne" }),

  // Nothing in the way.
  style("whisper", l("Whisper", "Murmure"), "clean", ["outfit", "instrument", "interlight"], "white", "minimal"),
  style("clinic", l("Clinic", "Clinique"), "clean", ["montserrat", "playfair", "montserrat"], "clinic", "subtitle"),
  style("emerald", l("Emerald", "Émeraude"), "clean", ["anton", "playfair", "inter"], "emerald", "subtitle"),
  style("slate", l("Slate", "Ardoise"), "clean", ["archivo", "instrument", "inter"], "slate", "subtitle"),
  style("daylight", l("Daylight", "Plein jour"), "clean", ["outfit", "fraunces", "figtree"], "sky", "subtitle"),
  style("startup", l("Launch", "Lancement"), "clean", ["bricolage", "instrument", "dmsans"], "electric", "karaoke_box"),
  style("minty", l("Fresh Mint", "Menthe fraîche"), "clean", ["poppins", "dmserif", "poppins"], "mintcream", "subtitle", { highlight: "mint" }),

  // Set like a cover.
  style("blush", l("Blush", "Blush"), "editorial", ["montserrat", "cormorant", "manrope"], "blush"),
  style("covergirl", l("Front Cover", "Couverture"), "editorial", ["abril", "bodoni", "dmsans"], "white", "editorial"),
  style("redink", l("Red Ink", "Encre rouge"), "editorial", ["poppins", "yellowtail", "poppins"], "redink", "mixed_type"),
  style("paperroom", l("Paper Room", "Papier"), "editorial", ["anton", "playfair", "mono"], "paper", "editorial"),
  style("runway", l("Runway", "Défilé"), "editorial", ["sixcaps", "bodoni", "interlight"], "white", "minimal"),
  style("columnist", l("Columnist", "Chronique"), "editorial", ["playfair", "playfairblack", "lora"], "cream", "editorial"),
  style("gallery", l("Gallery", "Galerie"), "editorial", ["syne", "garamond", "space"], "wine", "minimal"),

  // Food, home, family.
  style("bakery", l("Bakery", "Boulangerie"), "warm", ["lilita", "fraunces", "nunito"], "cream", "subtitle"),
  style("terracotta", l("Terracotta", "Terracotta"), "warm", ["bricolage", "fraunces", "dmsans"], "terracotta", "subtitle"),
  style("harvest", l("Harvest", "Récolte"), "warm", ["alfaslab", "caveat", "lora"], "mustard", "classic"),
  style("garden", l("Garden", "Jardin"), "warm", ["playfair", "sacramento", "figtree"], "forest", "subtitle"),
  style("smokehouse", l("Smokehouse", "Fumoir"), "warm", ["sancreek", "kaushan", "barlow"], "chili", "bold_pop"),
  style("olivegrove", l("Olive Grove", "Oliveraie"), "warm", ["oswald", "garamond", "manrope"], "olive", "subtitle"),

  // A smile.
  style("scoop", l("Scoop", "Cornet"), "fun", ["lilita", "pacifico", "nunito"], "sorbet", "bold_pop", { title: "candy" }),
  style("retrosun", l("Retro Sun", "Soleil rétro"), "fun", ["shrikhand", "pacifico", "poppins"], "mustard", "bold_pop", { title: "peach" }),
  style("diary", l("Diary", "Journal"), "fun", ["rubik", "caveat", "rubik"], "coralsky", "subtitle"),
  style("sticker", l("Sticker", "Autocollant"), "fun", ["bowlby", "covered", "nunito"], "hotpink", "bold_pop"),
  style("tropic", l("Tropic", "Tropiques"), "fun", ["shrikhand", "caveat", "figtree"], "teal", "bold_pop", { title: "tropic" }),

  // After dark.
  style("electric", l("Electric", "Électrique"), "night", ["wide", "instrument", "sora"], "electric", "karaoke_box", { highlight: "electric" }),
  style("neon", l("Neon Sign", "Néon"), "night", ["monoton", "dafoe", "outfit"], "neon", "bold_pop"),
  style("marquee", l("Marquee", "Marquise"), "night", ["limelight", "vibes", "dmsans"], "gold", "subtitle", { title: "gold" }),
  style("arcade", l("Arcade", "Arcade"), "night", ["orbitron", "marker", "mono"], "acid", "karaoke_box", { title: "aqua" }),
  style("terminal", l("Terminal", "Terminal"), "night", ["spacemono", "instrument", "mono"], "limeink", "karaoke_box"),
];

export const styleById = (id: string) => EDIT_STYLES.find((s) => s.id === id) ?? null;
