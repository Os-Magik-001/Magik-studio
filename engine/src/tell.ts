// The engine's notifications: each person reads them in the language they use the app in (French
// until they say otherwise), like the app's own (src/lib/notify.ts; the engine ships without it).
// Someone whose account is paused isn't told.

import { db, type Tables } from "./config.ts";
import { forTeam } from "./agency.ts";

export type Said = { en: string; fr: string };
type About = Pick<Tables["notifications"]["Insert"], "video_id" | "client_id"> & { kind: string };

export const langOf = (preferences: unknown): "en" | "fr" => ((preferences as { lang?: unknown } | null)?.lang === "en" ? "en" : "fr");

export async function tell(ids: Iterable<string>, about: About, title: Said, body?: Said) {
  const { data: people } = await db.from("profiles").select("id, preferences, paused_at").in("id", [...new Set(ids)]);
  const rows = (people ?? [])
    .filter((p) => !p.paused_at)
    .map((p) => {
      const lang = langOf(p.preferences);
      return { ...about, user_id: p.id, title: forTeam(title[lang]), body: body ? forTeam(body[lang]).slice(0, 280) : null };
    });
  if (rows.length) await db.from("notifications").insert(rows);
}

// 34.2 seconds, as each language writes it.
export const seconds = (n: number): Said => ({ en: `${n.toFixed(1)} seconds.`, fr: `${n.toFixed(1).replace(".", ",")} secondes.` });
