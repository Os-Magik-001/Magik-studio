import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer, planOf } from "@/lib/director/access";
import { STORIES } from "@/lib/director/scenes";
import { PLACES } from "@/lib/director/types";
import { NewFilm } from "./form";

export const metadata: Metadata = { title: "New film" };

// A new film: whose it is and, for a video with a script, nothing else (the shot list is the
// script's); otherwise the story it tells and where it can be shot. Clients and videos are the
// ones this person may see: a videographer, the videos they shoot.
export default async function NewFilmPage({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  await requireApp("director");
  const [viewer, { video: wanted }] = await Promise.all([filmViewer(), searchParams]);
  const db = await createClient();
  const staff = viewer.role !== "client";
  const [{ data: clients }, { data: videos }] = await Promise.all([
    staff ? db.from("clients").select("id, name").order("name").limit(300) : Promise.resolve({ data: [] }),
    db.from("videos").select("id, title, client_id, status, scripts(beats, shot_list, shoot_plan)").neq("status", "delivered").order("created_at", { ascending: false }).limit(200),
  ]);
  const list = (videos ?? []).map((v) => ({ id: v.id, title: v.title, clientId: v.client_id, shots: v.scripts ? (planOf(v.title, v.scripts)?.shots.length ?? 0) : 0 }));
  const preset = list.find((v) => v.id === wanted) ?? null;
  return (
    <WindowPage>
      <PageHeader eyebrow={<Link href="/director">Director</Link>} title="New film" description="Pick the video to use its script as the shot list, or a story and your places." />
      <NewFilm
        stories={STORIES.map((s) => ({ id: s.id, name: s.name, line: s.line, beats: s.beats.map((b) => b.name) }))}
        places={[...PLACES]}
        clients={staff ? (clients ?? []) : null}
        videos={list}
        preset={preset ? { videoId: preset.id, clientId: preset.clientId } : null}
      />
    </WindowPage>
  );
}
