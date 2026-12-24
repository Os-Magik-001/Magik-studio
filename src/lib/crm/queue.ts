// Whom to call, in what order. Someone who just filled in a form comes first (the sooner they are
// called, the likelier they answer), then the call-backs that are due, then the Meta leads still
// waiting, then the other new contacts. Pure: src/lib/crm/queue.test.ts.

import { OPEN, type Stage } from "./types.ts";

export type Waiting = { id: string; status: string; ownerId: string | null; followUpAt: string | null; lastContactAt: string | null; createdAt: string; source: string | null };
export type Section = "hot" | "due" | "meta" | "other";
// `at`: when they came in, or when they are to be called back. `late`: a call-back past its time.
export type Queued = { id: string; section: Section; meta: boolean; at: string; late: boolean };

const HOUR = 3_600_000;
// Someone who came in less than this long ago is hot.
export const HOT_MS = 24 * HOUR;
// A call-back due within this is today's.
const AHEAD_MS = 12 * HOUR;

const ORDER: Section[] = ["hot", "due", "meta", "other"];

// One seller's calls: their own contacts, and the ones nobody has taken. `forms`: when each
// contact last sent a Meta lead form. `later`: how many call-backs wait for another day.
export function callQueue(contacts: Waiting[], forms: Map<string, string>, viewerId: string, now: number): { queue: Queued[]; later: number } {
  const queue: Queued[] = [];
  let later = 0;
  for (const c of contacts) {
    if (!OPEN.includes(c.status as Stage) || (c.ownerId && c.ownerId !== viewerId)) continue;
    const form = forms.get(c.id) ?? null;
    const planned = c.followUpAt ? Date.parse(c.followUpAt) : null;
    // They sent a form since the last call: they wait for an answer, even if they were called
    // before. A call-back a seller planned for someone never called keeps its day.
    const asked = !!form && (c.lastContactAt ? Date.parse(form) > Date.parse(c.lastContactAt) && c.status === "contacted" : c.status === "new" && (planned === null || planned <= now + AHEAD_MS));
    const fresh = asked || (c.status === "new" && planned === null && !c.lastContactAt);
    if (fresh) {
      const at = asked ? form! : c.createdAt;
      const meta = asked || c.source === "meta_ads";
      queue.push({ id: c.id, section: now - Date.parse(at) <= HOT_MS ? "hot" : meta ? "meta" : "other", meta, at, late: false });
    } else if (planned !== null) {
      if (planned <= now + AHEAD_MS) queue.push({ id: c.id, section: "due", meta: !!form || c.source === "meta_ads", at: c.followUpAt!, late: planned < now - HOUR });
      else later++;
    }
  }
  // Call-backs by their hour; everyone else newest first.
  queue.sort((a, b) => ORDER.indexOf(a.section) - ORDER.indexOf(b.section) || (a.section === "due" ? Date.parse(a.at) - Date.parse(b.at) : Date.parse(b.at) - Date.parse(a.at)));
  return { queue, later };
}
