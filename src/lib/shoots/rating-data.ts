import "server-only";
import { displayName } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { isArrival, shootsToRate, ASK_FOR, type Rating, type ToRate } from "@/lib/shoots/rating";

// The ratings of the shoots, read with the server's key after the caller was checked.

// "Alex", the way the client met them. An account with no name is just the videographer.
const firstName = (fullName: string | null) => fullName?.trim().split(/\s+/)[0] || null;

// What to ask this client about: their shoots of the last two weeks, and the one ending today.
export async function pendingRatings(db: Db, clientId: string, now = Date.now()): Promise<ToRate[]> {
  const since = new Date(now - ASK_FOR - 24 * 3_600_000).toISOString();
  const [{ data: shoots }, { data: answered }] = await Promise.all([
    db
      .from("shoots")
      .select("starts_at, ends_at, videos!inner(title, client_id, internal, videographer:profiles!videos_videographer_id_fkey(id, full_name))")
      .eq("videos.client_id", clientId)
      .eq("videos.internal", false)
      .not("videos.videographer_id", "is", null)
      .gte("starts_at", since)
      .lte("starts_at", new Date(now + 24 * 3_600_000).toISOString())
      .order("starts_at")
      .limit(500),
    db.from("shoot_ratings").select("videographer_id, starts_at").eq("client_id", clientId).gte("starts_at", since),
  ]);
  return shootsToRate(
    (shoots ?? []).map((s) => ({
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      videographerId: s.videos?.videographer?.id ?? null,
      name: firstName(s.videos?.videographer?.full_name ?? null) ?? "",
      title: s.videos?.title ?? "",
    })),
    (answered ?? []).map((a) => ({ videographerId: a.videographer_id, startsAt: a.starts_at })),
    now,
  );
}

export type RatingRow = Rating & { id: string; clientId: string; client: string; videographerId: string; startsAt: string; comment: string | null };

const COLUMNS = "id, client_id, videographer_id, starts_at, held, arrival, attitude, direction, preparation, overall, comment, client:clients(name), videographer:profiles!shoot_ratings_videographer_id_fkey(full_name, email)";

// Every answer of the studio's clients, the latest first, and the name of each videographer.
export async function allRatings(db: Db): Promise<{ rows: RatingRow[]; names: Map<string, string> }> {
  const { data } = await db.from("shoot_ratings").select(COLUMNS).order("created_at", { ascending: false }).limit(1000);
  const names = new Map<string, string>();
  const rows = (data ?? []).map((r) => {
    if (r.videographer) names.set(r.videographer_id, displayName(r.videographer));
    return {
      id: r.id,
      clientId: r.client_id,
      client: r.client?.name ?? "",
      videographerId: r.videographer_id,
      startsAt: r.starts_at,
      held: r.held,
      arrival: isArrival(r.arrival) ? r.arrival : null,
      attitude: r.attitude,
      direction: r.direction,
      preparation: r.preparation,
      overall: r.overall,
      comment: r.comment,
    };
  });
  return { rows, names };
}
