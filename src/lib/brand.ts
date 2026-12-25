import { z } from "zod";

// The brand an agency's people see: the app's name, the studio's name, its logos, its accent
// colour and its default wallpaper. Nothing a user reads or looks at names a studio directly;
// it all comes from here (resolved per request in @/lib/brand-server, shared with client
// components through @/components/brand).

export type Brand = {
  slug: string;
  // The app's name: "Magik OS".
  product: string;
  // The name set in capitals in the menu bar; the second part takes the accent colour.
  wordmark: [string, string];
  // The business: "Magik Studio".
  studio: string;
  // The name in a sentence: "your website with Magik".
  short: string;
  // What the studio belongs to, when it says so ("Magik Management").
  parent: string | null;
  // Addresses of the logo files. Without a mark, the studio's initials are drawn instead.
  logos: { mark: string | null; horizontal: string | null; horizontalDark: string | null };
  // The browser tab's icon. Without one, the studio's initials are drawn (/brand-icon.svg).
  icon: string | null;
  appleIcon: string | null;
  // The system accent, #RRGGBB.
  accent: string;
  // The wallpaper before a person picks one (an id of @/lib/wallpapers).
  wallpaper: string;
  // Motchi, the desktop's assistant.
  mascot: boolean;
  // How the desktop is drawn: "classic" (glass icons, the greeting in full), "simple" (line
  // icons in the accent colour, a plain greeting, calmer panels) or "glass" (Apple's Liquid Glass:
  // clear glass icons, floating glass bars and controls, calm large type).
  look: "classic" | "simple" | "glass";
  // Apps this studio doesn't use (ids of @/lib/apps): out of the Dock, and their pages closed.
  hiddenApps: string[];
  // A videographer and booked shoots. Off: the studio films itself, so a video goes from its
  // approved script straight to its footage (no shoot to schedule, no videographer to pick).
  crew: boolean;
  // A franchise that works under the first studio's name, logos and colours.
  under: boolean;
};

export const MAGIK: Brand = {
  slug: "magik",
  product: "Magik OS",
  wordmark: ["MAGIK", "OS"],
  studio: "Magik Studio",
  short: "Magik",
  parent: "Magik Management",
  logos: {
    mark: "/brand/magik-monogram.svg",
    horizontal: "/brand/magik-horizontal.svg",
    horizontalDark: "/brand/magik-horizontal-dark.svg",
  },
  icon: "/brand/magik-icon.png",
  appleIcon: "/brand/magik-apple-icon.png",
  accent: "#f6d43a",
  wallpaper: "magik",
  mascot: true,
  look: "classic",
  hiddenApps: [],
  crew: true,
  under: false,
};

const HEX = /^#[0-9a-fA-F]{6}$/;
// A file of the app (/brand/...) or one stored for the agency (https, or the local stack).
const FILE = z.string().regex(/^(\/|https:\/\/|http:\/\/127\.0\.0\.1:)[^\s"'()<>]+$/).max(500);
const NAME = z.string().trim().min(1).max(60);

// What an agency's record may set (agencies.brand). Anything left out is worked out from its name.
export const BrandRecord = z
  .object({
    product: NAME,
    wordmark: z.tuple([z.string().trim().max(24), z.string().trim().max(12)]),
    studio: NAME,
    short: NAME,
    parent: NAME.nullable(),
    logos: z.object({ mark: FILE.nullable(), horizontal: FILE.nullable(), horizontalDark: FILE.nullable() }).partial(),
    icon: FILE.nullable(),
    appleIcon: FILE.nullable(),
    accent: z.string().regex(HEX),
    wallpaper: z.string().regex(/^[a-z0-9-]{1,30}$/),
    mascot: z.boolean(),
    look: z.enum(["classic", "simple", "glass"]),
    hiddenApps: z.array(z.string().regex(/^[a-z-]{1,30}$/)).max(30),
    crew: z.boolean(),
    under: z.boolean(),
  })
  .partial();

// A franchise's name under the first studio's: "Magik Two Fennec".
export const underName = (name: string, house: Brand = MAGIK) => (name.toLowerCase().includes(house.short.toLowerCase()) ? name : `${house.short} ${name}`);

// Whether an agency's record says it works under the first studio's name.
export const isUnder = (agency: { slug: string; brand: unknown }) => agency.slug !== MAGIK.slug && BrandRecord.safeParse(agency.brand ?? {}).data?.under === true;

// An agency's brand: its record over plain defaults built from its name. The first agency keeps
// Magik's own brand underneath, and a franchise under its name takes that brand whole (`house`),
// but for how its own desktop is set. What the franchise's record says stays there, for the day it
// goes back to its own name.
export function brandFrom(agency: { slug: string; name: string; brand: unknown }, house: Brand = MAGIK): Brand {
  const parsed = BrandRecord.safeParse(agency.brand ?? {});
  const set = parsed.success ? parsed.data : {};
  if (isUnder(agency)) return { ...house, slug: agency.slug, studio: underName(agency.name, house), look: set.look ?? house.look, hiddenApps: set.hiddenApps ?? [], crew: set.crew ?? true, under: true };
  const base: Brand =
    agency.slug === MAGIK.slug
      ? MAGIK
      : {
          slug: agency.slug,
          product: `${agency.name} OS`,
          wordmark: [agency.name.toUpperCase(), "OS"],
          studio: agency.name,
          short: agency.name,
          parent: null,
          logos: { mark: null, horizontal: null, horizontalDark: null },
          icon: null,
          appleIcon: null,
          accent: "#0a84ff",
          wallpaper: "graphite",
          mascot: false,
          look: "classic",
          hiddenApps: [],
          crew: true,
          under: false,
        };
  return { ...base, ...set, slug: agency.slug, under: false, logos: { ...base.logos, ...set.logos } };
}

const channels = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

// "246 212 58": for rgb(var(--accent-rgb) / 0.2) in the CSS.
export const accentRgb = (brand: Brand) => channels(brand.accent).join(" ");

// Text set on the accent, by its contrast: white where white reads (3:1 or better, as on a
// deep blue), black everywhere else. A mid-light colour such as rose gold gets black: white on
// it is 2.6:1, black is 8:1.
export function accentInk(brand: Brand) {
  const [r, g, b] = channels(brand.accent).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 3 ? "#ffffff" : "#000000";
}

// The variables the CSS draws the brand from, set on <html>.
export function brandVars(brand: Brand): Record<string, string> {
  return {
    "--accent": brand.accent,
    "--accent-rgb": accentRgb(brand),
    "--accent-ink": accentInk(brand),
    "--wall-default": `url("/wallpapers/${brand.wallpaper}.webp")`,
  };
}

// Which AI and which services run the agents is the first studio's business: its own team reads
// their names, every other studio's team reads "the AI" and "the edit engine" (the engine does
// the same with what it writes: engine/src/agency.ts).
export const namesTools = (brand: Brand) => brand.slug === MAGIK.slug;

// What a button that needs the agents says when they have no key at all.
export const notConnected = (brand: Brand) => (namesTools(brand) ? "The agents aren't connected yet: ANTHROPIC_API_KEY is missing." : "The agents aren't connected yet.");

// The letters drawn when a studio has no logo yet.
export const brandInitials = (brand: Brand) =>
  brand.short
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// Sentences written once for every studio: {product}, {studio} and {short} take its names.
export const brandText = (text: string, brand: Brand) =>
  text.replaceAll("{product}", brand.product).replaceAll("{studio}", brand.studio).replaceAll("{short}", brand.short);
