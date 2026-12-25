// The CRM's vocabulary: where a contact stands, how a call went, and a seller's booking hours.
// Plain data, shared by the screens, the public booking page and the server. Names are in
// English and French (an L): the screens show them with t().

import { l, type L } from "../i18n.ts";
import { e164 } from "../phone/number.ts";

// Where a contact stands (the lead's status): the pipeline's columns, in order.
export const STAGES = [
  { id: "new", name: l("New", "Nouveau"), hint: l("Not reached yet", "Pas encore joint") },
  { id: "contacted", name: l("Contacted", "Contacté"), hint: l("In conversation", "En discussion") },
  { id: "call_booked", name: l("Meeting booked", "Rendez-vous fixé"), hint: l("A time is set", "Une heure est fixée") },
  { id: "quote", name: l("Quote", "Soumission"), hint: l("A quote went out", "Une soumission est envoyée") },
  { id: "won", name: l("Won", "Gagné"), hint: l("Became a client", "Devenu client") },
  { id: "lost", name: l("Lost", "Perdu"), hint: l("Not going ahead", "Ne donne pas suite") },
  { id: "unqualified", name: l("Not qualified", "Non qualifié"), hint: l("Not a fit", "Ne correspond pas") },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export const isStage = (v: string): v is Stage => STAGES.some((s) => s.id === v);
export const stageName = (id: string): L => STAGES.find((s) => s.id === id)?.name ?? l(id, id);
// Still being worked: these are the ones a seller calls.
export const OPEN: Stage[] = ["new", "contacted", "call_booked", "quote"];
// Settled: nobody needs to call them again.
export const CLOSED: Stage[] = ["won", "lost", "unqualified"];
export const isClosed = (stage: string) => (CLOSED as string[]).includes(stage);

// How a call went, and what it does to the contact.
export const OUTCOMES = [
  { id: "no_answer", name: l("No answer", "Pas de réponse"), stage: "contacted", again: true },
  { id: "voicemail", name: l("Left a voicemail", "Message laissé"), stage: "contacted", again: true },
  { id: "call_back", name: l("Call back later", "Rappeler plus tard"), stage: "contacted", again: true },
  { id: "talked", name: l("Talked", "On s'est parlé"), stage: "contacted", again: true },
  { id: "booked", name: l("Booked a meeting", "Rendez-vous fixé"), stage: "call_booked", again: false },
  { id: "not_interested", name: l("Not interested", "Pas intéressé"), stage: "lost", again: false },
  { id: "not_qualified", name: l("Not qualified", "Pas qualifié"), stage: "unqualified", again: false },
  { id: "wrong_number", name: l("Wrong number", "Mauvais numéro"), stage: null, again: false },
] as const;
export type Outcome = (typeof OUTCOMES)[number]["id"];
export const isOutcome = (v: string): v is Outcome => OUTCOMES.some((o) => o.id === v);
export const outcomeName = (id: string): L => OUTCOMES.find((o) => o.id === id)?.name ?? l(id, id);
// The person picked up.
export const REACHED: Outcome[] = ["talked", "booked", "not_interested", "not_qualified", "call_back"];

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_NAME: Record<Day, L> = {
  mon: l("Monday", "Lundi"),
  tue: l("Tuesday", "Mardi"),
  wed: l("Wednesday", "Mercredi"),
  thu: l("Thursday", "Jeudi"),
  fri: l("Friday", "Vendredi"),
  sat: l("Saturday", "Samedi"),
  sun: l("Sunday", "Dimanche"),
};
// From and to, in minutes after midnight, for each day a seller takes calls.
export type Hours = Partial<Record<Day, [number, number]>>;
export const LENGTHS = [15, 20, 30, 45, 60] as const;

export type BookingCalendar = { slug: string; title: string; minutes: number; hours: Hours; timezone: string; noticeHours: number; daysAhead: number; active: boolean };

export function readHours(raw: unknown): Hours {
  const out: Hours = {};
  if (!raw || typeof raw !== "object") return out;
  for (const day of DAYS) {
    const pair = (raw as Record<string, unknown>)[day];
    if (Array.isArray(pair) && pair.length === 2) {
      const from = Math.round(Number(pair[0]));
      const to = Math.round(Number(pair[1]));
      if (Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to <= 1440 && to - from >= 15) out[day] = [from, to];
    }
  }
  return out;
}

export const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
};

// A contact's name as one line.
export const fullName = (c: { first_name: string; last_name?: string | null }) => [c.first_name, c.last_name].filter(Boolean).join(" ");

// A phone number as a link the device can dial.
export const dialable = (phone: string | null | undefined) => {
  const known = e164(phone);
  if (known) return known;
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? digits : null;
};
