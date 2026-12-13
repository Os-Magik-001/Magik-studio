"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { parseCreatorQuery, parseVideoLink, profileUrl, validHandle, type CreatorHit, type InspirationPlatform } from "@/lib/inspiration/links";
import { findInstagram, followTikTok, instagramDetails, tiktokDetails } from "@/lib/inspiration/lookup";

// A client's inspiration: the creators they like and the videos they love. The client keeps
// their own (Settings > Inspiration); the studio's managers and the client's editors can add
// and remove too (the client's page). Written as the signed-in person: RLS checks it again.

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Who may change this client's list: the client themselves, or the team that works on them.
async function access(clientId: string) {
  const viewer = await getViewer();
  const t = await getT();
  const supabase = await createClient();
  let ok = false;
  if (UUID.test(clientId)) {
    if (viewer.role === "client") ok = viewer.clientId === clientId;
    else if (viewer.role === "admin" || viewer.role === "editor") ok = !!(await supabase.from("clients").select("id").eq("id", clientId).maybeSingle()).data;
  }
  return { viewer, t, supabase, ok };
}

// Creators for what was typed: a name, an @handle or a profile link. `checked`: the platform was
// asked (an Instagram account connected in Analytics lets the app look business and creator
// accounts up); otherwise the handle is shown as typed.
export async function searchCreators(clientId: string, query: string): Promise<{ ok: true; hits: CreatorHit[]; checked: boolean } | { ok: false; error: string }> {
  const { t, ok } = await access(clientId);
  if (!ok) return { ok: false, error: t("You can't change this list.", "Vous ne pouvez pas modifier cette liste.") };
  const q = parseCreatorQuery(query);
  if (q.kind === "empty") return { ok: true, hits: [], checked: false };
  if (q.kind === "error") return { ok: false, error: t(q.error) };
  const plain = (platform: InspirationPlatform, handle: string): CreatorHit => ({ platform, handle, name: null, picture: null, followers: null, found: false });
  if (q.kind === "handle") {
    if (q.platform === "tiktok") return { ok: true, hits: [plain("tiktok", q.handle)], checked: false };
    const found = await findInstagram(clientId, [q.handle]);
    return { ok: true, hits: found?.length ? found : [plain("instagram", q.handle)], checked: found !== null };
  }
  const found = q.candidates.length ? await findInstagram(clientId, q.candidates) : null;
  if (found?.length) return { ok: true, hits: found, checked: true };
  return { ok: true, hits: q.candidates.slice(0, 2).map((h) => plain("instagram", h)), checked: found !== null };
}

const duplicate = (code: string | undefined) => code === "23505";

export async function addCreator(clientId: string, platform: string, handle: string): Promise<Result> {
  const { viewer, t, supabase, ok } = await access(clientId);
  if (!ok) return { ok: false, error: t("You can't change this list.", "Vous ne pouvez pas modifier cette liste.") };
  const p: InspirationPlatform = platform === "tiktok" ? "tiktok" : "instagram";
  const h = String(handle ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!validHandle(p, h)) return { ok: false, error: t("That isn't a valid account name.", "Ce nom de compte n'est pas valide.") };
  // Looked up again here: what's saved comes from the platform, not from the browser.
  const hit = p === "instagram" ? ((await findInstagram(clientId, [h]))?.[0] ?? null) : null;
  const { error } = await supabase.from("client_inspirations").insert({
    client_id: clientId,
    kind: "creator",
    platform: p,
    url: profileUrl(p, hit?.handle ?? h),
    handle: hit?.handle ?? h,
    name: hit?.name ?? null,
    picture_url: hit?.picture ?? null,
    created_by: viewer.id,
  });
  if (error) return { ok: false, error: duplicate(error.code) ? t("Already in the list.", "Déjà dans la liste.") : t("Couldn't add it.", "Impossible de l'ajouter.") };
  refresh();
  return { ok: true };
}

export async function addVideo(clientId: string, link: string): Promise<Result> {
  const { viewer, t, supabase, ok } = await access(clientId);
  if (!ok) return { ok: false, error: t("You can't change this list.", "Vous ne pouvez pas modifier cette liste.") };
  let v = parseVideoLink(String(link ?? "").slice(0, 600));
  if ("short" in v) v = await followTikTok(v.short);
  if ("error" in v) return { ok: false, error: t(v.error) };
  if ("short" in v) return { ok: false, error: t("Paste the video's full link.", "Collez le lien complet de la vidéo.") };
  const details = v.platform === "tiktok" ? await tiktokDetails(v.url) : await instagramDetails(viewer.agencyId, v.url);
  const { error } = await supabase.from("client_inspirations").insert({
    client_id: clientId,
    kind: "video",
    platform: v.platform,
    url: v.url,
    handle: v.handle ?? details.handle,
    name: details.author,
    title: details.title,
    thumbnail_url: details.thumbnail,
    created_by: viewer.id,
  });
  if (error) return { ok: false, error: duplicate(error.code) ? t("Already in the list.", "Déjà dans la liste.") : t("Couldn't add it.", "Impossible de l'ajouter.") };
  refresh();
  return { ok: true };
}

export async function removeInspiration(clientId: string, id: string): Promise<Result> {
  const { t, supabase, ok } = await access(clientId);
  if (!ok || !UUID.test(id)) return { ok: false, error: t("You can't change this list.", "Vous ne pouvez pas modifier cette liste.") };
  const { error, count } = await supabase.from("client_inspirations").delete({ count: "exact" }).eq("id", id).eq("client_id", clientId);
  if (error || !count) return { ok: false, error: t("Couldn't remove it.", "Impossible de le retirer.") };
  refresh();
  return { ok: true };
}

export async function noteInspiration(clientId: string, id: string, note: string): Promise<Result> {
  const { t, supabase, ok } = await access(clientId);
  if (!ok || !UUID.test(id)) return { ok: false, error: t("You can't change this list.", "Vous ne pouvez pas modifier cette liste.") };
  const clean = String(note ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || null;
  const { data, error } = await supabase.from("client_inspirations").update({ note: clean }).eq("id", id).eq("client_id", clientId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: t("Couldn't save the note.", "Impossible d'enregistrer la note.") };
  refresh();
  return { ok: true };
}
