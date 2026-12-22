// Clients book their shoot: the hours a videographer opens to clients, cut into start times, minus
// what their calendar and their other shoots already hold. Pure: the same inputs always give the
// same times, so the client's page and the server agree on what is free.

import { l, type L } from "../i18n.ts";
import { freeSlots, type Busy } from "../crm/slots.ts";
import { readHours, type Hours } from "../crm/types.ts";

export const SHOOT_LENGTHS = [60, 90, 120, 180, 240, 360, 480] as const;
export const NOTICE_HOURS = [24, 48, 72, 168] as const;
export const DAYS_AHEAD = [14, 30, 45, 60, 90] as const;
// A shoot can start on the hour (or on the half hour when the day opens on one).
export const SLOT_STEP = 60;

export type ShootCalendar = { minutes: number; hours: Hours; timezone: string; noticeHours: number; daysAhead: number; active: boolean };

export const DEFAULT_SHOOT_CALENDAR: ShootCalendar = {
  minutes: 120,
  hours: { mon: [540, 1020], tue: [540, 1020], wed: [540, 1020], thu: [540, 1020], fri: [540, 1020] },
  timezone: "America/Toronto",
  noticeHours: 48,
  daysAhead: 30,
  active: false,
};

export function readShootCalendar(row: { minutes: number; hours: unknown; timezone: string; notice_hours: number; days_ahead: number; active: boolean }): ShootCalendar {
  return { minutes: row.minutes, hours: readHours(row.hours), timezone: row.timezone, noticeHours: row.notice_hours, daysAhead: row.days_ahead, active: row.active };
}

// "2 hours", "1 h 30".
export function lengthLabel(minutes: number): L {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m) return l(`${h} h ${m}`, `${h} h ${m}`);
  return l(`${h} hour${h > 1 ? "s" : ""}`, `${h} heure${h > 1 ? "s" : ""}`);
}

// Every free start time, as instants.
export function shootSlots(calendar: ShootCalendar, busy: Busy[], now: number): number[] {
  return freeSlots({ hours: calendar.hours, timezone: calendar.timezone, minutes: calendar.minutes, step: SLOT_STEP, noticeHours: calendar.noticeHours, daysAhead: calendar.daysAhead, busy, now }).flatMap((d) => d.slots);
}

// Whether one start is a real, free time right now (checked again when the client books it).
export const isFreeShoot = (start: number, calendar: ShootCalendar, busy: Busy[], now: number) => Number.isFinite(start) && shootSlots(calendar, busy, now).includes(start);

// A client can call off a shoot they booked until the videographer's notice.
export const canCancel = (start: number, noticeHours: number, now: number) => start - now >= noticeHours * 3_600_000;

// The time of a shoot, in words, on the videographer's clock: "mardi 5 janvier, 10 h".
export function whenText(start: number, timeZone: string, fr: boolean): string {
  return new Intl.DateTimeFormat(fr ? "fr-CA" : "en-CA", { timeZone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(start);
}

// What the videographer (and the studio managers) read when a client books or calls off a shoot.
export function bookingNotice(
  kind: "booked" | "cancelled",
  fr: boolean,
  facts: { client: string; when: string; titles: string[]; location?: string | null; note?: string | null },
): { title: string; body: string } {
  const n = facts.titles.length;
  const videos = fr ? `${n} vidéo${n > 1 ? "s" : ""} : ${facts.titles.join(" · ")}` : `${n} video${n > 1 ? "s" : ""}: ${facts.titles.join(" · ")}`;
  if (kind === "cancelled") {
    return {
      title: fr ? `Tournage annulé par ${facts.client} : ${facts.when}` : `${facts.client} called off the shoot: ${facts.when}`,
      body: videos.slice(0, 500),
    };
  }
  const parts = [videos];
  if (facts.location) parts.push(fr ? `Adresse : ${facts.location}` : `Address: ${facts.location}`);
  if (facts.note) parts.push(fr ? `Note du client : ${facts.note}` : `Client's note: ${facts.note}`);
  return {
    title: fr ? `Tournage réservé par ${facts.client} : ${facts.when}` : `${facts.client} booked a shoot: ${facts.when}`,
    body: parts.join(". ").slice(0, 500),
  };
}

// Clients book shoots only in a studio that works with videographers and shows their Shoots app.
export const bookingOpen = (brand: { crew: boolean; hiddenApps: string[] }) => brand.crew && !brand.hiddenApps.includes("shoots");
