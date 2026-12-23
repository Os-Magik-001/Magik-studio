import "server-only";
import type { Viewer } from "@/lib/auth";
import { l, localeOf, type L } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { downloadUrls, signedUrls } from "@/lib/storage";
import type { ScriptStatus, VersionStatus, VideoFormat, VideoStatus } from "@/lib/workflow";

// A client's videos as their Pipeline and Your videos apps show them: where each one is, what
// it's waiting on, the latest cut they can watch and download. RLS keeps drafts out.

export type ClientStage = "script" | "shoot" | "edit" | "review" | "approved" | "posted";

export const CLIENT_STAGES: { key: ClientStage; label: L; hint: L }[] = [
  { key: "script", label: l("Script", "Script"), hint: l("We write it, you approve it", "Nous l'écrivons, vous l'approuvez") },
  { key: "shoot", label: l("Shoot", "Tournage"), hint: l("We film it", "Nous la filmons") },
  { key: "edit", label: l("Editing", "Montage"), hint: l("We cut it", "Nous la montons") },
  { key: "review", label: l("Your review", "Votre révision"), hint: l("You watch, comment, approve", "Vous regardez, commentez, approuvez") },
  { key: "approved", label: l("Approved", "Approuvée"), hint: l("Ready to go out", "Prête à publier") },
  { key: "posted", label: l("Delivered", "Livrée"), hint: l("Out in the world", "En ligne") },
];

export type ClientVideo = {
  id: string;
  title: string;
  status: VideoStatus;
  format: VideoFormat;
  aspect: string;
  stage: ClientStage;
  // One line on where it is, in the client's words.
  line: string;
  needsYou: "script" | "cut" | null;
  scriptStatus: ScriptStatus | null;
  version: { id: string; number: number; status: VersionStatus; createdAt: string } | null;
  preview: string | null;
  download: string | null;
  // The cover the studio picked, to look at and to post with the video.
  cover: string | null;
  coverDownload: string | null;
  shootAt: string | null;
  postAt: string | null;
  platforms: string[];
  updatedAt: string;
};

const stageOf = (s: VideoStatus): ClientStage =>
  s === "script" ? "script" : s === "shoot" ? "shoot" : s === "footage_in" || s === "editing" || s === "editor_check" ? "edit" : s === "client_review" ? "review" : s === "approved" ? "approved" : "posted";

export async function clientVideos(viewer: Viewer, withMedia: boolean): Promise<{ client: string | null; videos: ClientVideo[] }> {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const now = new Date(Date.now() - 6 * 3600_000).toISOString();
  const [{ data: videos }, { data: client }, { data: shoots }] = await Promise.all([
    supabase
      .from("videos")
      .select("id, title, status, format, aspect, post_at, post_platforms, updated_at, scripts(status), versions(id, number, status, storage_path, created_at, sent_at), thumbnails(storage_path, picked)")
      .order("updated_at", { ascending: false }),
    viewer.clientId ? supabase.from("clients").select("name").eq("id", viewer.clientId).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("shoots").select("video_id, starts_at").gte("starts_at", now).order("starts_at"),
  ]);
  const nextShoot = new Map<string, string>();
  for (const s of shoots ?? []) if (!nextShoot.has(s.video_id)) nextShoot.set(s.video_id, s.starts_at);

  const latest = (vs: { id: string; number: number; status: VersionStatus; storage_path: string; created_at: string; sent_at: string | null }[]) => [...vs].sort((a, b) => b.number - a.number)[0] ?? null;
  const rows = (videos ?? []).map((v) => ({ v, last: latest(v.versions ?? []), cover: v.thumbnails?.find((x) => x.picked)?.storage_path ?? null }));
  const paths = rows.flatMap((r) => [r.last?.storage_path, r.cover]).filter((p): p is string => !!p);
  const [previews, downloads] = withMedia
    ? await Promise.all([signedUrls("versions", paths), downloadUrls("versions", rows.flatMap((r) => [...(r.last ? [{ path: r.last.storage_path, name: `${r.v.title} v${r.last.number}` }] : []), ...(r.cover ? [{ path: r.cover, name: `${r.v.title} cover` }] : [])]))])
    : [new Map<string, string>(), new Map<string, string>()];

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(localeOf(t.lang), { timeZone: "America/Toronto", month: "short", day: "numeric" });
  return {
    client: client?.name ?? null,
    videos: rows.map(({ v, last, cover }) => {
      const script = v.scripts?.status ?? null;
      const stage = stageOf(v.status);
      const shootAt = nextShoot.get(v.id) ?? null;
      let needsYou: ClientVideo["needsYou"] = null;
      let line: string;
      if (script === "client_review" && (stage === "script" || stage === "shoot")) {
        needsYou = "script";
        line = t("Your script is ready: read it and approve it", "Votre script est prêt : lisez-le et approuvez-le");
      } else if (last?.status === "client_review") {
        needsYou = "cut";
        line = t(`Version ${last.number} is ready for you`, `La version ${last.number} est prête pour vous`);
      } else if (stage === "script")
        line =
          script === "changes_requested"
            ? t("We're updating the script with your notes", "Nous mettons à jour le script avec vos notes")
            : script === "approved"
              ? t("Script approved, shoot coming up", "Script approuvé, tournage à venir")
              : t("We're writing your script", "Nous écrivons votre script");
      else if (stage === "shoot") line = shootAt ? t(`Shoot on ${fmt(shootAt)}`, `Tournage le ${fmt(shootAt)}`) : t("We're planning the shoot", "Nous planifions le tournage");
      else if (stage === "edit") line = last?.status === "changes_requested" ? t("We're making your changes", "Nous apportons vos modifications") : t("We're editing your video", "Nous montons votre vidéo");
      else if (stage === "review") line = last?.status === "changes_requested" ? t("We're making your changes", "Nous apportons vos modifications") : t("In review", "En révision");
      else if (stage === "approved") line = v.post_at ? t(`Approved · posting ${fmt(v.post_at)}`, `Approuvée · publication le ${fmt(v.post_at)}`) : t("Approved", "Approuvée");
      else line = v.post_at ? t(`Delivered · posted ${fmt(v.post_at)}`, `Livrée · publiée le ${fmt(v.post_at)}`) : t("Delivered", "Livrée");
      return {
        id: v.id,
        title: v.title,
        status: v.status,
        format: v.format,
        aspect: v.aspect,
        stage,
        line,
        needsYou,
        scriptStatus: script,
        version: last ? { id: last.id, number: last.number, status: last.status, createdAt: last.sent_at ?? last.created_at } : null,
        preview: last ? (previews.get(last.storage_path) ?? null) : null,
        download: last ? (downloads.get(last.storage_path) ?? null) : null,
        cover: cover ? (previews.get(cover) ?? null) : null,
        coverDownload: cover ? (downloads.get(cover) ?? null) : null,
        shootAt,
        postAt: v.post_at,
        platforms: v.post_platforms ?? [],
        updatedAt: v.updated_at,
      };
    }),
  };
}
