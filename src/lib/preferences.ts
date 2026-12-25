// Each person's settings (profiles.preferences): the desktop's look, the notifications they
// muted, their calendar. Shared by the server (what to save, whom to notify) and the browser
// (what to apply).

import { l } from "@/lib/i18n";

export const DOCK_SIZES = ["large", "medium", "small"] as const;
export type DockSize = (typeof DOCK_SIZES)[number];

export const CALENDAR_VIEWS = ["month", "week", "day", "agenda"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export type Preferences = {
  wallpaper?: string;
  // How much the wallpaper is darkened, 0 to 60 (%).
  dim?: number;
  dock?: DockSize;
  // The app names under the Dock's icons.
  labels?: boolean;
  // "solid": windows without transparency.
  solid?: boolean;
  // Notification categories the person doesn't want.
  muted?: string[];
  // 0: weeks start on Sunday, 1: on Monday.
  weekStart?: 0 | 1;
  calendarView?: CalendarView;
  // The language they chose (the EN / FR switch); the cookie is what pages read.
  lang?: "en" | "fr";
};

export const NOTIFICATION_CATEGORIES = [
  { key: "videos", label: l("New versions and approvals", "Nouvelles versions et approbations"), hint: l("A cut is ready, sent, approved, or changes are asked", "Un montage est prêt, envoyé, approuvé, ou des changements sont demandés") },
  { key: "comments", label: l("Comments", "Commentaires"), hint: l("Someone comments on a video", "Quelqu'un commente une vidéo") },
  { key: "scripts", label: l("Scripts", "Scripts"), hint: l("A script is ready, approved, or changes are asked", "Un script est prêt, approuvé, ou des changements sont demandés") },
  { key: "shoots", label: l("Shoots and footage", "Tournages et images"), hint: l("A shoot is planned, booked or rated, footage arrives", "Un tournage est planifié, réservé ou évalué, des images arrivent") },
  { key: "production", label: l("Production news", "Nouvelles de production"), hint: l("Research, content plans, designs and music", "Recherche, plans de contenu, animations et musique") },
  { key: "onboarding", label: l("Onboarding", "Accueil client"), hint: l("A client opens their account, signs, finishes their setup", "Un client ouvre son compte, signe, termine sa configuration") },
  { key: "calendar", label: l("Calendar", "Calendrier"), hint: l("You're invited to an event", "Vous êtes invité à un événement") },
  { key: "leads", label: l("Leads", "Prospects"), hint: l("Someone finishes the studio's quiz", "Quelqu'un termine le quiz du studio") },
  { key: "support", label: l("Client service", "Service client"), hint: l("A client wants a call, or the studio tried to reach you", "Un client veut un appel, ou le studio a essayé de vous joindre") },
  { key: "referrals", label: l("Referrals and credits", "Parrainage et crédits"), hint: l("Someone you referred signs up, credits arrive", "Une personne parrainée s'inscrit, des crédits arrivent") },
  { key: "studio", label: l("Messages from the studio", "Messages du studio"), hint: l("Help answers, your website, account news", "Réponses de l'aide, votre site web, nouvelles du compte") },
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]["key"];

// The category a notification kind belongs to.
export function categoryOf(kind: string): NotificationCategory {
  if (kind === "comment") return "comments";
  if (kind.startsWith("script") || kind === "revise") return "scripts";
  if (kind.startsWith("shoot_") || kind === "footage_in" || kind.startsWith("film")) return "shoots";
  if (kind.startsWith("onboarding") || kind.startsWith("payment") || kind === "invoice" || kind === "client") return "onboarding";
  if (kind.startsWith("calendar")) return "calendar";
  if (kind.startsWith("lead") || kind.startsWith("crm")) return "leads";
  if (kind.startsWith("support")) return "support";
  if (kind.startsWith("referral") || kind.startsWith("credit")) return "referrals";
  if (kind.startsWith("help") || kind.startsWith("website") || kind.startsWith("account") || kind.startsWith("franchise")) return "studio";
  if (["production", "strategy", "plan", "design", "music", "sfx", "logos", "logo_request", "logo_ready", "adapt"].includes(kind)) return "production";
  return "videos";
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Whatever is stored, as clean preferences (unknown keys and bad values dropped).
export function readPreferences(raw: unknown): Preferences {
  if (!isRecord(raw)) return {};
  const p: Preferences = {};
  if (typeof raw.wallpaper === "string" && /^[a-z0-9-]{1,40}$/.test(raw.wallpaper)) p.wallpaper = raw.wallpaper;
  if (typeof raw.dim === "number" && Number.isFinite(raw.dim)) p.dim = Math.max(0, Math.min(60, Math.round(raw.dim)));
  if (typeof raw.dock === "string" && (DOCK_SIZES as readonly string[]).includes(raw.dock)) p.dock = raw.dock as DockSize;
  if (typeof raw.labels === "boolean") p.labels = raw.labels;
  if (typeof raw.solid === "boolean") p.solid = raw.solid;
  if (Array.isArray(raw.muted)) {
    const keys = NOTIFICATION_CATEGORIES.map((c) => c.key as string);
    p.muted = raw.muted.filter((m): m is string => typeof m === "string" && keys.includes(m));
  }
  if (raw.weekStart === 0 || raw.weekStart === 1) p.weekStart = raw.weekStart;
  if (typeof raw.calendarView === "string" && (CALENDAR_VIEWS as readonly string[]).includes(raw.calendarView)) p.calendarView = raw.calendarView as CalendarView;
  if (raw.lang === "en" || raw.lang === "fr") p.lang = raw.lang;
  return p;
}

// The desktop's look: the part of the preferences Settings > Appearance changes.
export type Look = Pick<Preferences, "wallpaper" | "dim" | "dock" | "labels" | "solid">;

export const lookOf = (p: Preferences): Look => ({ wallpaper: p.wallpaper, dim: p.dim, dock: p.dock, labels: p.labels, solid: p.solid });

export const hasLook = (l: Look) => Object.values(l).some((v) => v !== undefined);
