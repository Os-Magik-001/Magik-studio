"use server";

import { refresh } from "next/cache";
import { displayName, requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { deliver } from "@/lib/notify";
import { readPreferences } from "@/lib/preferences";
import { agencyDb } from "@/lib/supabase/agency";
import { bookingOpen, whenText } from "@/lib/shoots/booking";
import { shootCalendar } from "@/lib/shoots/booking-data";
import { isArrival, isStar, ratingNotice, shootKey, type Rating } from "@/lib/shoots/rating";
import { pendingRatings } from "@/lib/shoots/rating-data";

export type Answers = { held: false } | { held: true; arrival: string; attitude: number; direction: number; preparation: number; overall: number; comment: string };

// A client says how their shoot went. The shoot is looked up again here: theirs, over, and not
// answered yet. The studio's managers are told, each in their own language.
export async function rateShoot(shoot: { videographerId: string; startsAt: string }, answers: Answers): Promise<{ error?: string }> {
  const viewer = await requireRole("client");
  const t = await getT();
  const failed = { error: t("Couldn't send your answer. Try again.", "Impossible d'envoyer votre réponse. Réessayez.") };
  if (!viewer.clientId || !bookingOpen(await getBrand()) || typeof shoot?.videographerId !== "string" || typeof shoot.startsAt !== "string") return failed;
  const db = await agencyDb();
  const now = Date.now();
  const known = (await pendingRatings(db, viewer.clientId, now)).find((s) => shootKey(s) === shootKey(shoot));
  // Answered a moment ago, by them or by someone else of the same company: nothing left to ask.
  if (!known) {
    refresh();
    return {};
  }
  if (known.endsAt > now) return failed;

  let rating: Rating = { held: false, arrival: null, attitude: null, direction: null, preparation: null, overall: null };
  let comment: string | null = null;
  if (answers.held) {
    const { arrival, attitude, direction, preparation, overall } = answers;
    if (!isArrival(arrival) || ![attitude, direction, preparation, overall].every(isStar)) return failed;
    rating = { held: true, arrival, attitude, direction, preparation, overall };
    comment = (typeof answers.comment === "string" && answers.comment.trim().slice(0, 1000)) || null;
  }
  const { error } = await db.from("shoot_ratings").insert({ client_id: viewer.clientId, videographer_id: known.videographerId, starts_at: known.startsAt, rated_by: viewer.id, comment, ...rating });
  if (error && error.code !== "23505") {
    console.error("[shoot rating]", error.message);
    return failed;
  }
  if (!error) {
    const [{ data: admins }, { data: client }, { data: crew }, calendar] = await Promise.all([
      db.from("profiles").select("id, preferences").eq("role", "admin"),
      db.from("clients").select("name").eq("id", viewer.clientId).maybeSingle(),
      db.from("profiles").select("full_name, email").eq("id", known.videographerId).maybeSingle(),
      shootCalendar(db, known.videographerId),
    ]);
    await deliver(
      (admins ?? []).map((p) => {
        const fr = (readPreferences(p.preferences).lang ?? "fr") === "fr";
        const say = ratingNotice(fr, {
          client: client?.name ?? "",
          videographer: crew ? displayName(crew) : known.name,
          when: whenText(Date.parse(known.startsAt), calendar?.timezone ?? "America/Toronto", fr),
          rating,
          comment,
        });
        return { user_id: p.id, client_id: viewer.clientId, video_id: null, kind: "shoot_rated", title: say.title, body: say.body };
      }),
    ).catch((e) => console.error("[shoot rating] notify", e));
  }
  refresh();
  return {};
}
