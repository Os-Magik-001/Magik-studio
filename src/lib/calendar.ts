// The calendar's events: what the person put in it, plus what the studio already knows, each
// in its own calendar: shoots, posting dates, deadlines, invoices due. Shared by the Calendar app
// (browser) and the server (which reads them, the feed for Google and Apple Calendar).

import { l, type L } from "@/lib/i18n";

export const EVENT_COLORS = ["gold", "blue", "green", "red", "purple", "orange", "pink", "graphite"] as const;
export type EventColor = (typeof EVENT_COLORS)[number];

export const COLOR_HEX: Record<EventColor, string> = {
  gold: "#f6d43a",
  blue: "#0a84ff",
  green: "#30d158",
  red: "#ff453a",
  purple: "#bf5af2",
  orange: "#ff9f0a",
  pink: "#ff375f",
  graphite: "#8e8e93",
};

export type CalendarSource = "event" | "shoot" | "post" | "due" | "invoice" | "google";

export const SOURCES: { key: CalendarSource; label: L; color: EventColor }[] = [
  { key: "event", label: l("My events", "Mes événements"), color: "blue" },
  { key: "shoot", label: l("Shoots", "Tournages"), color: "orange" },
  { key: "post", label: l("Posting dates", "Dates de publication"), color: "gold" },
  { key: "due", label: l("Deadlines", "Échéances"), color: "red" },
  { key: "invoice", label: l("Invoices due", "Factures à payer"), color: "graphite" },
  // The person's own Google Calendar, once connected (lib/google-calendar.ts).
  { key: "google", label: l("Google Calendar", "Google Agenda"), color: "green" },
];

// A person's Google Calendar link, as the Calendar app and Settings show it.
export type GoogleLink = {
  // The studio entered its Google keys (Analytics, Pages, Set up): people can connect.
  ready: boolean;
  connected: boolean;
  email: string | null;
  showGoogle: boolean;
  syncedAt: string | null;
  // What went wrong last, as a code (GOOGLE_PROBLEMS).
  problem: GoogleProblem | null;
};

export type GoogleProblem = "ended" | "api-off" | "scopes" | "busy" | "keys" | "failed";

export const GOOGLE_PROBLEMS: Record<GoogleProblem, L> = {
  ended: l("Google's access ended. Connect again.", "L'accès Google a pris fin. Connectez-vous à nouveau."),
  "api-off": l("The studio's Google project needs the Google Calendar API turned on.", "Le projet Google du studio doit activer l'API Google Calendar."),
  scopes: l("Google wasn't given every permission. Connect again and tick both boxes.", "Google n'a pas reçu toutes les autorisations. Connectez-vous à nouveau et cochez les deux cases."),
  busy: l("Google is busy. It will try again soon.", "Google est occupé. Nouvel essai bientôt."),
  keys: l("The studio's Google keys are missing.", "Les clés Google du studio manquent."),
  failed: l("Couldn't reach Google Calendar. It will try again.", "Impossible de joindre Google Agenda. Nouvel essai bientôt."),
};

export type CalEvent = {
  // "ev:<id>", "shoot:<id>", "post:<videoId>", "due:<videoId>", "inv:<invoiceId>", "g:<googleId>"
  id: string;
  source: CalendarSource;
  title: string;
  // ISO times. All-day events run from the first day's midnight (UTC) to the day after the last.
  start: string;
  end: string;
  allDay: boolean;
  color: EventColor;
  location: string | null;
  description: string | null;
  // Where it leads in Magik OS (or, for a Google event, in Google Calendar: `external`).
  href: string | null;
  external?: boolean;
  // The person can move or edit it.
  editable: boolean;
  owner: string | null;
  attendees: { id: string; name: string }[];
  client: { id: string; name: string } | null;
  videoId: string | null;
  platforms?: string[];
};

export type Person = { id: string; name: string; role: string };

export const POST_PLATFORMS = ["Instagram", "TikTok", "YouTube", "Facebook", "LinkedIn", "X"] as const;

// A calendar date (YYYY-MM-DD) as the all-day instant it starts at.
export const dayStart = (date: string) => `${date}T00:00:00.000Z`;
export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
