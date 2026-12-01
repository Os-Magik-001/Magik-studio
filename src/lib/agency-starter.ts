import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MAGIK } from "@/lib/brand";
import { STARTER_PROMPTS, STARTER_VIDEOS } from "@/lib/starter-library";
import { createPlatformClient } from "@/lib/supabase/admin";

// What an agency starts with, so its Library and its Motion prompts aren't empty on the first
// day: its own copy of the starter set (@/lib/starter-library) and of what the first agency
// shows its own clients, with their credits. Copies, not shared rows: the agency edits, hides
// and removes them as it likes, and what the first agency does to its own afterwards doesn't
// reach them. Running it again only adds what the agency doesn't have yet, so it also brings an
// agency up to date. For the first agency itself it adds the starter set.

const EXT = /\.(png|jpe?g|webp)$/i;
// The starter covers ship with the app (next.config.ts keeps them beside the Agencies page).
const COVERS = path.join(process.cwd(), "src", "assets", "library-starter");

type Video = { url: string; platform: string; title: string; note: string | null; tags: string[]; sort: number; from: { stored: string } | { file: string } | null };

export async function copyStarterLibraries(agencyId: string): Promise<{ videos: number; prompts: number }> {
  const db = createPlatformClient();
  const { data: first } = await db.from("agencies").select("id").eq("slug", MAGIK.slug).maybeSingle();
  const other = first && first.id !== agencyId ? first.id : null;

  const [{ data: theirs }, { data: mine }, { data: theirPrompts }, { data: myPrompts }] = await Promise.all([
    // Only what the first agency shows its own clients.
    other ? db.from("reference_library").select("url, platform, title, note, tags, cover_path, sort").eq("agency_id", other).eq("active", true).order("created_at") : { data: [] },
    db.from("reference_library").select("url").eq("agency_id", agencyId),
    other ? db.from("motion_prompts").select("title, prompt, kind, tags, source_url, creator, notes").eq("agency_id", other).order("created_at") : { data: [] },
    db.from("motion_prompts").select("title, source_url").eq("agency_id", agencyId),
  ]);

  // Reference videos: one per address; the first agency's own wording wins over the starter's.
  const wanted: Video[] = [
    ...(theirs ?? []).map((v) => ({ url: v.url, platform: v.platform, title: v.title, note: v.note, tags: v.tags, sort: v.sort, from: v.cover_path ? { stored: v.cover_path } : null })),
    ...STARTER_VIDEOS.map((v, k) => ({ url: v.url, platform: "instagram", title: v.title, note: v.note, tags: v.tags, sort: k, from: { file: v.cover } })),
  ];
  const have = new Set((mine ?? []).map((v) => v.url));
  const newVideos = [];
  for (const v of wanted) {
    if (have.has(v.url)) continue;
    have.add(v.url);
    // The cover becomes a file of the agency's own, so removing one studio's video never takes
    // another's picture away.
    const id = crypto.randomUUID();
    let cover: string | null = null;
    if (v.from && "stored" in v.from) {
      const ext = v.from.stored.match(EXT)?.[0].toLowerCase();
      const to = `library/${id}${ext}`;
      if (ext && !(await db.storage.from("references").copy(v.from.stored, to)).error) cover = to;
    } else if (v.from) {
      const to = `library/${id}.jpg`;
      const bytes = await readFile(path.join(COVERS, v.from.file)).catch(() => null);
      if (bytes && !(await db.storage.from("references").upload(to, bytes, { contentType: "image/jpeg", upsert: true })).error) cover = to;
    }
    newVideos.push({ id, agency_id: agencyId, url: v.url, platform: v.platform, title: v.title, note: v.note, tags: v.tags, sort: v.sort, cover_path: cover });
  }
  let videoCount = 0;
  if (newVideos.length) {
    const { error } = await db.from("reference_library").insert(newVideos);
    if (error) await db.storage.from("references").remove(newVideos.map((v) => v.cover_path).filter((p): p is string => !!p));
    else videoCount = newVideos.length;
  }

  // Motion prompts: the creator and the page a prompt comes from travel with it.
  const key = (p: { title: string; source_url: string | null }) => `${p.title}\n${p.source_url ?? ""}`;
  const havePrompts = new Set((myPrompts ?? []).map(key));
  const newPrompts = [
    ...(theirPrompts ?? []),
    ...STARTER_PROMPTS.map((p) => ({ title: p.title, prompt: p.prompt, kind: "prompt", tags: p.tags, source_url: null, creator: null, notes: p.notes })),
  ]
    .filter((p) => !havePrompts.has(key(p)) && havePrompts.add(key(p)))
    .map((p) => ({ ...p, agency_id: agencyId }));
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
