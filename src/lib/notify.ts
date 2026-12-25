import "server-only";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import type { Database } from "@/lib/database.types";
import { categoryOf, readPreferences } from "@/lib/preferences";
import { friendlyError } from "@/lib/errors";
import { createPlatformClient } from "@/lib/supabase/admin";
import type { L } from "@/lib/i18n";

// The words of a notification: a pair, l("New comment", "Nouveau commentaire"), or a text that
// reads the same in both languages (a name, what someone typed).
type Said = string | L;
type NotificationRow = Omit<Database["public"]["Tables"]["notifications"]["Insert"], "title" | "body"> & { title: Said; body?: Said | null };

// The language someone reads the app in; French until they say otherwise.
export const langOf = (preferences: unknown) => readPreferences(preferences).lang ?? "fr";

// Sends notifications, each in the language of the person who gets it, except to the people who
// muted that kind in their settings.
export async function deliver(rows: NotificationRow[]) {
  if (!rows.length) return;
  const admin = await agencyDb();
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: people } = await admin.from("profiles").select("id, preferences, paused_at").in("id", ids);
  const muted = new Map((people ?? []).map((p) => [p.id, new Set(readPreferences(p.preferences).muted ?? [])]));
  const langs = new Map((people ?? []).map((p) => [p.id, langOf(p.preferences)]));
  const paused = new Set((people ?? []).filter((p) => p.paused_at).map((p) => p.id));
  const keep = rows.filter((r) => !paused.has(r.user_id) && !muted.get(r.user_id)?.has(categoryOf(r.kind)));
  const written = keep.map((r) => {
    const lang = langs.get(r.user_id) ?? "fr";
    const say = (text: Said) => (typeof text === "string" ? text : text[lang]);
    return { ...r, title: say(r.title), body: r.body ? friendlyError(say(r.body), lang) : null };
  });
  if (written.length) await admin.from("notifications").insert(written);
}

type Audience = {
  videoId: string;
  // Who on the video to tell. Admins are always included for staff events.
  editor?: boolean;
  videographer?: boolean;
  clients?: boolean;
  admins?: boolean;
  exclude?: string;
};

export async function notify(
  audience: Audience,
  message: { kind: string; title: Said; body?: Said },
) {
  const admin = await agencyDb();
  const { data: video } = await admin
    .from("videos")
    .select("id, client_id, internal, editor_id, videographer_id, agency_id")
    .eq("id", audience.videoId)
    .single();
  if (!video) return;

  const ids = new Set<string>();
  if (audience.editor && video.editor_id) ids.add(video.editor_id);
  // A studio that films itself (brand.crew off) has no videographer to tell.
  if (audience.videographer && video.videographer_id) {
    const { data: agency } = await createPlatformClient().from("agencies").select("brand").eq("id", video.agency_id).maybeSingle();
    if ((agency?.brand as { crew?: boolean } | null)?.crew !== false) ids.add(video.videographer_id);
  }

  // Videos made in Make a video are the team's only: their clients never hear of them.
  if (audience.clients && video.client_id && !video.internal) {
    const { data } = await admin.from("profiles").select("id").eq("client_id", video.client_id);
    data?.forEach((p) => ids.add(p.id));
  }
  if (audience.admins) {
    const { data } = await admin.from("profiles").select("id").eq("role", "admin");
    data?.forEach((p) => ids.add(p.id));
  }
  if (audience.exclude) ids.delete(audience.exclude);
  if (ids.size === 0) return;

  await deliver(
    [...ids].map((user_id) => ({
      user_id,
      video_id: video.id,
      kind: message.kind,
      title: message.title,
      body: message.body ?? null,
    })),
  );
}

// Onboarding news (an account opened, a contract signed, a setup finished) for the client's
// seller and the studio managers. Not tied to a video.
export async function notifySales(clientId: string, message: { kind: string; title: Said; body?: Said }) {
  const admin = await agencyDb();
  const [{ data: client }, { data: admins }] = await Promise.all([
    admin.from("clients").select("seller_id").eq("id", clientId).maybeSingle(),
    admin.from("profiles").select("id").eq("role", "admin"),
  ]);
  const ids = new Set((admins ?? []).map((a) => a.id));
  if (client?.seller_id) ids.add(client.seller_id);
  if (ids.size === 0) return;
  await deliver([...ids].map((user_id) => ({ user_id, video_id: null, client_id: clientId, kind: message.kind, title: message.title, body: message.body ?? null })));
}

// ---------------------------------------------------------------- each in their own language

export type Words = (fr: boolean) => { title: string; body: string };

// Written for each person in the language they use the app in. `db`: the studio's own client, so a
// timer can send them too.
export async function tell(db: Db, people: { id: string; preferences: unknown; paused_at: string | null }[] | null, row: { kind: string; client_id: string | null; video_id?: string }, words: Words) {
  const ready = (people ?? []).filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf(row.kind)));
  if (!ready.length) return;
  const { error } = await db.from("notifications").insert(
    ready.map((p) => {
      const { title, body } = words(langOf(p.preferences) === "fr");
      return { video_id: null, ...row, user_id: p.id, title: title.slice(0, 200), body: body.slice(0, 300) };
    }),
  );
  if (error) console.error("[notify]", error.message);
}
