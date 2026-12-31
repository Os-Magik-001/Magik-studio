import "server-only";
import type { Database, Json } from "@/lib/database.types";
import type { Db } from "@/lib/supabase/admin";
import { asCharte } from "@/lib/agent-types";
import { postedWishes } from "@/lib/edit-wishes";
import { parseBrandType, parseTypography, typographyFromBrand, type Typography } from "@/lib/typography";

// The look of a video: its fonts, colors, gradients and the way its captions are written. A
// client's videos all wear the client's brand. A look picked for one video stays on that video
// and never passes to the next one.

// A client's brand look, read each time so it follows the brand. `set`: there is a brand to go by
// (a saved look, the strategist's choice, or colors and fonts in the kit).
export async function brandLook(db: Db, clientId: string | null): Promise<{ look: Typography; set: boolean }> {
  if (!clientId) return { look: typographyFromBrand(null, null), set: false };
  const [{ data: kit }, { data: strategy }] = await Promise.all([
    db.from("brand_kits").select("fonts, colors, typography").eq("client_id", clientId).maybeSingle(),
    db.from("brand_strategies").select("charte").eq("client_id", clientId).maybeSingle(),
  ]);
  const type = parseBrandType(asCharte(strategy?.charte)?.type);
  return { look: typographyFromBrand(type, kit), set: !!type || !!kit?.typography || !!kit?.fonts.length || !!kit?.colors.length };
}

// The look a video's next edit gets: its own when one was picked for it, else the brand's.
export async function lookOf(db: Db, video: { client_id: string | null; typography: unknown }) {
  const own = parseTypography(video.typography);
  const brand = await brandLook(db, video.client_id);
  return { look: own && own.source !== "brand" ? { ...own, source: "video" as const } : brand.look, brand: brand.look, set: brand.set };
}

// The look a version was drawn in, as the engine noted it (nothing for older or uploaded ones).
export const wornLook = (preview: unknown) => parseTypography((preview as { look?: unknown } | null)?.look);

// The brands the team can dress a video in: every client's, with the look each one gives.
export async function brandChoices(db: Db): Promise<{ id: string; name: string; look: Typography }[]> {
  const { data } = await db.from("clients").select("id, name, brand_kits(fonts, colors, typography), brand_strategies(charte)").order("name").limit(200);
  return (data ?? []).flatMap((c) => {
    const kit = one(c.brand_kits);
    const type = parseBrandType(asCharte(one(c.brand_strategies)?.charte)?.type);
    if (!type && !kit?.typography && !kit?.fonts.length && !kit?.colors.length) return [];
    return [{ id: c.id, name: c.name, look: typographyFromBrand(type, kit) }];
  });
}
const one = <T>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

// Reads a posted look (the picker's hidden field). `asBrand`: keep it as the client's brand look.
export function postedLook(formData: FormData): { look: Typography; asBrand: boolean } | null {
  let raw: unknown = null;
  try {
    raw = JSON.parse(String(formData.get("typography") ?? ""));
  } catch {}
  const look = parseTypography(raw);
  return look && { look, asBrand: formData.get("asBrand") === "1" };
}

// Saves what the picker posted: on the video, or on the client's brand (then this video, like the
// next ones, follows the brand). False when it can't be saved.
export async function saveLook(db: Db, video: { id: string; client_id: string | null }, posted: { look: Typography; asBrand: boolean }) {
  if (posted.asBrand && video.client_id && !(await saveBrandLook(db, video.client_id, posted.look))) return false;
  const brand = posted.look.source === "brand" || (posted.asBrand && !!video.client_id);
  const look = brand ? (await brandLook(db, video.client_id)).look : { ...posted.look, source: "video" };
  const { error } = await db.from("videos").update({ typography: look as unknown as Json }).eq("id", video.id);
  return !error;
}

export async function saveBrandLook(db: Db, clientId: string, look: Typography | null) {
  const { source: _, ...kept } = look ?? ({} as Typography);
  const { error } = await db.from("brand_kits").upsert({ client_id: clientId, typography: (look ? kept : null) as unknown as Json });
  return !error;
}

// Saves what was chosen on the launch form (shape, length, graphics...). False when it can't be.
export async function saveWishes(db: Db, videoId: string, form: FormData) {
  const posted = postedWishes(form);
  if (!posted) return true;
  const { error } = await db.from("videos").update({ edit_wishes: posted.wishes as unknown as Json, ...(posted.shape && { aspect: posted.shape }) }).eq("id", videoId);
  return !error;
}

type EditJob = Database["public"]["Tables"]["edit_jobs"]["Insert"];

// Every edit is queued here, so each one starts in the right look: a video that wasn't given one
// of its own gets its client's brand as it is today.
export async function queueEdit(db: Db, job: EditJob) {
  const { data: video } = await db.from("videos").select("id, client_id, typography").eq("id", job.video_id).maybeSingle();
  if (video) {
    const { look } = await lookOf(db, video);
    if (JSON.stringify(look) !== JSON.stringify(parseTypography(video.typography))) await db.from("videos").update({ typography: look as unknown as Json }).eq("id", video.id);
  }
  return db.from("edit_jobs").insert(job);
}
