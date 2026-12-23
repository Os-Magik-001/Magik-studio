import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { videoTitle } from "@/lib/titles";
import { editorData } from "@/lib/editor-data";
import { Editor } from "@/components/editor/editor";
import { WindowPage } from "@/components/desktop/window-page";

export async function generateMetadata({ params }: { params: Promise<{ videoId: string }> }): Promise<Metadata> {
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  return videoTitle(videoId, t("Editor", "Éditeur"));
}

// The editing room of a client's video, for the team.
export default async function EditorPage({ params }: { params: Promise<{ videoId: string }> }) {
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  await requireRole("admin", "editor");
  const video = await visibleVideo(videoId);
  if (!video) notFound();
  if (video.internal || !video.client_id) redirect(`/make/${videoId}`);
  const brand = await getBrand();
  const [data, { data: client }] = await Promise.all([editorData(video, brand.studio, t.lang), (await createClient()).from("clients").select("name").eq("id", video.client_id).single()]);
  // Nothing to edit yet: the video's page has the steps before.
  if (!data.versions.length) redirect(`/videos/${videoId}`);
  return (
    <WindowPage>
      <Editor data={data} back={{ href: `/videos/${videoId}`, label: client?.name ?? t("Video", "Vidéo") }} />
    </WindowPage>
  );
}
