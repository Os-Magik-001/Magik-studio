// Which clients the studio should call now, and why. First the ones waiting for a call (they
// asked, they rang and nobody picked up, they sent a question, or a call back is due), then the
// ones worth a word before they have to ask. Pure: the same facts always give the same list
// (queue.test.ts).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const TOPICS = ["video", "shoot", "billing", "account", "other"] as const;
export type Topic = (typeof TOPICS)[number];
export const isTopic = (v: unknown): v is Topic => (TOPICS as readonly unknown[]).includes(v);

export const OUTCOMES = ["solved", "follow_up", "no_answer", "voicemail"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const isOutcome = (v: unknown): v is Outcome => (OUTCOMES as readonly unknown[]).includes(v);

// Waiting for a call, then worth one.
export const WAITING = ["asked", "missed", "question", "promised"] as const;
export const WORTH = ["unhappy", "shoot", "approval", "setup", "invoice", "delivered", "quiet"] as const;
export type Reason = (typeof WAITING)[number] | (typeof WORTH)[number];
// now: they wait. planned: the call has its time, later. hello: worth a word.
export type Section = "now" | "planned" | "hello";

// Everything the list goes by about one client; every time is an ISO instant.
export type Facts = {
  createdAt: string;
  // The one open call to make: asked by the client, or promised by the team.
  request: { source: string; callAt: string | null; createdAt: string } | null;
  // Their last call to the studio nobody picked up, when no one has called since.
  missed: string | null;
  // Their oldest question in Help nobody has answered or called about.
  question: string | null;
  // The last time someone talked with them, or said there was no need to.
  lastTalk: string | null;
  // What they said of their last shoot.
  rating: { at: string; overall: number | null; arrival: string | null } | null;
  nextShoot: string | null;
  // Since when a script or a cut waits for their word.
  approvalSince: string | null;
  // Since when their setup waits for them.
  setupSince: string | null;
  // The day an unpaid invoice was due.
  invoiceDue: string | null;
  // Their first delivered video, when it is the only one.
  firstDelivered: string | null;
};
export type Why = { reason: Reason; section: Section; at: string };

// A call planned within the next minutes is due.
const SOON = 10 * MINUTE;
// How long they may be left with something before a call helps.
const PATIENCE = 3 * DAY;
export const QUIET = 30 * DAY;
const RECENT = 14 * DAY;
const BEFORE_SHOOT = 36 * HOUR;

export function whyCall(f: Facts, now: number): Why | null {
  const r = f.request;
  const call = r && { reason: r.source === "client" ? ("asked" as const) : ("promised" as const), at: r.callAt ?? r.createdAt };
  if (call && (!r.callAt || Date.parse(r.callAt) <= now + SOON)) return { ...call, section: "now" };
  if (f.missed) return { reason: "missed", section: "now", at: f.missed };
  if (f.question) return { reason: "question", section: "now", at: f.question };
  if (call) return { ...call, section: "planned" };

  // Nothing they asked for. A reason counts once: a call after it settles it.
  const talked = f.lastTalk ? Date.parse(f.lastTalk) : 0;
  const worth = (reason: Reason, at: number): Why | null => (at <= now && at > talked ? { reason, section: "hello", at: new Date(at).toISOString() } : null);
  const time = (iso: string | null) => (iso ? Date.parse(iso) : NaN);

  const rated = f.rating && (f.rating.arrival === "very_late" || (f.rating.overall !== null && f.rating.overall <= 3)) ? time(f.rating.at) : NaN;
  const shoot = time(f.nextShoot);
  const delivered = time(f.firstDelivered);
  return (
    (now - rated <= RECENT ? worth("unhappy", rated) : null) ??
    (shoot > now ? worth("shoot", shoot - BEFORE_SHOOT) : null) ??
    worth("approval", time(f.approvalSince) + PATIENCE) ??
    worth("setup", time(f.setupSince) + PATIENCE) ??
    worth("invoice", time(f.invoiceDue) + DAY) ??
    (now - delivered <= RECENT ? worth("delivered", delivered) : null) ??
    worth("quiet", Math.max(talked, time(f.createdAt)) + QUIET)
  );
}

const PLACE: Record<Section, number> = { now: 0, planned: 1, hello: 2 };

// Who has waited the longest first; the next planned call first; then what matters the most.
export function byNeed(a: Why, b: Why) {
  if (a.section !== b.section) return PLACE[a.section] - PLACE[b.section];
  if (a.section === "hello" && a.reason !== b.reason) return WORTH.indexOf(a.reason as (typeof WORTH)[number]) - WORTH.indexOf(b.reason as (typeof WORTH)[number]);
  return a.at.localeCompare(b.at);
}

// Someone waiting for a call for more than four hours is a client who isn't being served.
export const isLate = (why: Why, now: number) => why.section === "now" && now - Date.parse(why.at) > 4 * HOUR;

// The holidays with a fixed date, month and day (New Year, Saint-Jean, Canada Day, Christmas).
const HOLIDAYS = ["1-1", "6-24", "7-1", "12-25"];

// The halves of a day a client can ask to be called in: this afternoon when it is still morning,
// then the next two working days. `now`: their own clock; the times are theirs too.
export type Slot = { at: Date; day: "today" | "tomorrow" | "later"; half: "morning" | "afternoon" };
export function slotsToAsk(now: Date): Slot[] {
  const at = (days: number, hour: number, minute: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
  const works = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !HOLIDAYS.includes(`${d.getMonth() + 1}-${d.getDate()}`);
  const out: Slot[] = [];
  if (works(now) && now.getHours() < 12) out.push({ at: at(0, 13, 30), day: "today", half: "afternoon" });
  let days = 0;
  for (let i = 1; i <= 7 && days < 2; i++) {
    if (!works(at(i, 9, 30))) continue;
    days++;
    const day = i === 1 ? "tomorrow" : "later";
    out.push({ at: at(i, 9, 30), day, half: "morning" }, { at: at(i, 13, 30), day, half: "afternoon" });
  }
  return out;
}
