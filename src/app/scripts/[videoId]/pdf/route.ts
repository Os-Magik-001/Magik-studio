import { getViewer } from "@/lib/auth";
import { clientVideo } from "@/lib/access";
import { asShootPlan } from "@/lib/agent-types";
import { readBeats } from "@/lib/script-view";
import { renderScriptPdf } from "@/lib/script-pdf";
import { parseShotList } from "@/lib/workflow";
import { SENT_SCRIPT } from "@/lib/service/follow";
import { followDb, followedVideo } from "@/lib/service/follow-data";
import { createClient } from "@/lib/supabase/server";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

// A video's script as a PDF (@/lib/script-pdf). RLS decides what the viewer may read: the studio
// every version, the client, the videographer and the client service the script once it has gone to the client.
export async function GET(_: Request, { params }: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await params;
  const [viewer, t] = await Promise.all([getViewer(), getT()]);
  // The client service reads through its studio, and only what the client has.
  const support = viewer.role === "support";
  const video = support ? await followedVideo(viewer, videoId) : await clientVideo(videoId);
  if (!video) return new Response(t("Script not found.", "Script introuvable."), { status: 404 });
  const supabase = support ? await followDb(viewer) : await createClient();
  const [{ data: script }, { data: client }] = await Promise.all([
    supabase.from("scripts").select("body, beats, shot_list, shoot_plan, status, updated_at").eq("video_id", videoId).maybeSingle(),
    supabase.from("clients").select("name").eq("id", video.client_id).maybeSingle(),
  ]);
  if (!script?.body.trim() || (support && !SENT_SCRIPT.includes(script.status))) return new Response(t("This script isn't ready yet.", "Ce script n'est pas encore prêt."), { status: 404 });

  const brand = await getBrand();
  const name = client?.name ?? brand.studio;
  const pdf = await renderScriptPdf({
    client: name,
    studio: brand.studio,
    title: video.title,
    status: script.status,
    updatedAt: script.updated_at,
    beats: readBeats(script.beats, script.body),
    body: script.body,
    shots: parseShotList(script.shot_list).map((s) => s.text),
    plan: asShootPlan(script.shoot_plan),
    withPlan: viewer.role !== "client" && !support,
    lang: t.lang,
  });
  const file = `${name} - ${video.title} - Script.pdf`.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${file.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "cache-control": "private, no-store",
    },
  });
}
