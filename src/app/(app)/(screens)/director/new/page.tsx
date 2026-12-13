import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer, planOf } from "@/lib/director/access";
import { STORIES, localStory, placeName } from "@/lib/director/scenes";
import { PLACES } from "@/lib/director/types";
import { NewFilm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New film", "Nouveau tournage") };
}

// A new film: whose it is and, for a video with a script, nothing else (the shot list is the
// script's); otherwise the story it tells and where it can be shot. Clients and videos are the
// ones this person may see: a videographer, the videos they shoot.
export default async function NewFilmPage({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  await requireApp("director");
  const t = await getT();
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
      <PageHeader
        eyebrow={<Link href="/director">{t("Director", "Réalisateur")}</Link>}
        title={t("New film", "Nouveau tournage")}
        description={t("Pick a video to film its script, or a story and your places.", "Choisissez une vidéo pour filmer son script, ou une histoire et vos lieux.")}
      />
      <NewFilm
        stories={STORIES.map((story) => localStory(story, t.lang)).map((s) => ({ id: s.id, name: s.name, line: s.line, beats: s.beats.map((b) => b.name) }))}
        places={PLACES.map((p) => ({ value: p, label: placeName(p, t.lang) }))}
        clients={staff ? (clients ?? []) : null}
        videos={list}
        preset={preset ? { videoId: preset.id, clientId: preset.clientId } : null}
      />
    </WindowPage>
  );
}
