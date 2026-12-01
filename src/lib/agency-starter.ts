import "server-only";
import { MAGIK } from "@/lib/brand";
import { createPlatformClient } from "@/lib/supabase/admin";

// What a new agency starts with, so its Library and its Motion prompts aren't empty on the
// first day: its own copy of the first agency's reference videos and motion prompts, with their
// credits. Copies, not shared rows: the agency edits, hides and removes them as it likes, and
// what the first agency does to its own afterwards doesn't reach them. Running it again only
// adds what the agency doesn't have yet, so it also brings an agency up to date.

const EXT = /\.(png|jpe?g|webp)$/i;

export async function copyStarterLibraries(agencyId: string): Promise<{ videos: number; prompts: number }> {
  const db = createPlatformClient();
  const { data: first } = await db.from("agencies").select("id").eq("slug", MAGIK.slug).maybeSingle();
  if (!first || first.id === agencyId) return { videos: 0, prompts: 0 };

  const [{ data: videos }, { data: mine }, { data: prompts }, { data: myPrompts }] = await Promise.all([
    // Only what the first agency shows its own clients.
    db.from("reference_library").select("url, platform, title, note, tags, cover_path, sort").eq("agency_id", first.id).eq("active", true).order("created_at"),
    db.from("reference_library").select("url").eq("agency_id", agencyId),
    db.from("motion_prompts").select("title, prompt, kind, tags, source_url, creator, notes").eq("agency_id", first.id).order("created_at"),
    db.from("motion_prompts").select("title, source_url").eq("agency_id", agencyId),
  ]);

  // Reference videos: one per address. A cover is copied to a file of the agency's own, so
  // removing one studio's video never takes the other's picture away.
  const have = new Set((mine ?? []).map((v) => v.url));
  const newVideos = [];
  for (const v of (videos ?? []).filter((x) => !have.has(x.url))) {
    const id = crypto.randomUUID();
    let cover: string | null = null;
    const ext = v.cover_path?.match(EXT)?.[0].toLowerCase();
    if (v.cover_path && ext) {
      const to = `library/${id}${ext}`;
      const { error } = await db.storage.from("references").copy(v.cover_path, to);
      if (!error) cover = to;
    }
    newVideos.push({ id, agency_id: agencyId, url: v.url, platform: v.platform, title: v.title, note: v.note, tags: v.tags, sort: v.sort, cover_path: cover });
  }
  let videoCount = 0;
  if (newVideos.length) {
    const { error } = await db.from("reference_library").insert(newVideos);
    if (error) await db.storage.from("references").remove(newVideos.map((v) => v.cover_path).filter((p): p is string => !!p));
    else videoCount = newVideos.length;
  }

  // Motion prompts: the creator and the page it comes from travel with the prompt.
  const key = (p: { title: string; source_url: string | null }) => `${p.title}\n${p.source_url ?? ""}`;
  const havePrompts = new Set((myPrompts ?? []).map(key));
  const newPrompts = (prompts ?? []).filter((p) => !havePrompts.has(key(p))).map((p) => ({ ...p, agency_id: agencyId }));
  let promptCount = 0;
  if (newPrompts.length) {
    const { error } = await db.from("motion_prompts").insert(newPrompts);
    if (!error) promptCount = newPrompts.length;
  }
  return { videos: videoCount, prompts: promptCount };
}

// "8 reference videos and 6 motion prompts", for the message after a copy.
export function starterText({ videos, prompts }: { videos: number; prompts: number }) {
  const parts = [videos && `${videos} reference video${videos === 1 ? "" : "s"}`, prompts && `${prompts} motion prompt${prompts === 1 ? "" : "s"}`].filter(Boolean);
  return parts.join(" and ");
}
