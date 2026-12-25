import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { downloadUrls } from "@/lib/storage";
import { Badge, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { filmBrief, filmViewer, keptByShot, sessionOr404, takesOf } from "@/lib/director/access";
import { clipName } from "@/lib/director/plan";
import { localPlan } from "@/lib/director/scenes";
import { onCamera } from "@/lib/director/script-plan";
import { deleteSession } from "@/app/actions/director";
import { Board } from "./board";
import { Brief } from "./brief";
import { Stage } from "./stage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Film", "Tournage") };
}

// One film: the director's stage while it is being shot, and the board of its clips, sorted
// by beat and by place, once takes are kept.
export default async function FilmPage({ params }: { params: Promise<{ sessionId: string }> }) {
  await requireApp("director");
  const t = await getT();
  const [viewer, { sessionId }] = await Promise.all([filmViewer(), params]);
  const db = await agencyDb();
  const session = await sessionOr404(viewer, sessionId, db);
  const takes = await takesOf(session.id, db);
  const kept = keptByShot(takes);
  const saved = [...kept.values()].filter((t) => t.uploaded && t.path);
  // Links that download each clip under its name for the edit.
  const links = await downloadUrls("footage", saved.map((t) => ({ path: t.path!, name: clipName(session.plan, t.shotId).replace(/\.\w+$/, "") })));
  // The plan as this person reads it; the clips keep the names given from the saved plan.
  // Films saved before voice-over lines were told apart get them set aside here too.
  const local = localPlan(session.plan, t.lang);
  const plan = { ...local, shots: local.shots.map(onCamera) };
  const clips = plan.shots.map((shot, i) => {
    const take = kept.get(shot.id);
    return { shot, index: i, take: take ?? null, name: clipName(session.plan, shot.id, take?.path?.split(".").pop() ?? "mp4"), url: take?.path ? (links.get(take.path) ?? null) : null };
  });
  const done = session.status === "done";
  // The client, the video, the script and the brand: everything known about what is filmed.
  const brief = await filmBrief(session, db);
  const fromScript = session.plan.source === "script";
  // Where the whole script lives for this person: the videographer's shoot page, the team's video page.
  const scriptHref = session.videoId ? (viewer.role === "videographer" ? `/shoots/${session.videoId}` : viewer.role === "client" ? `/review/${session.videoId}` : `/videos/${session.videoId}`) : null;

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/director">{t("Director", "Réalisateur")}</Link>}
        title={session.title}
        description={[viewer.role !== "client" ? brief?.client : null, fromScript ? t("Shot list from the script", "Liste de plans tirée du script") : plan.story.name, plan.places.join(", ")].filter(Boolean).join(" · ")}
        actions={<Badge tone={done ? "success" : "accent"}>{done ? t("Footage ready", "Images prêtes") : t(`${kept.size} of ${plan.shots.length} kept`, `${kept.size} sur ${plan.shots.length} ${kept.size <= 1 ? "gardé" : "gardés"}`)}</Badge>}
      />
      {brief?.script && brief.script.status !== "approved" && fromScript && (
        <p className="mb-4 rounded-[14px] bg-warning-soft px-4 py-2.5 text-[13px] text-warning">{t("The script isn't approved yet: it can still change before the shoot.", "Le script n'est pas encore approuvé : il peut changer avant le tournage.")}</p>
      )}
      {/* The shot and Start first; the brief folds below, for whoever wants it. */}
      <Stage sessionId={session.id} plan={plan} takes={takes} done={done} />
      {brief && (
        <div className="mt-6">
          <Brief brief={brief} scriptHref={scriptHref} />
        </div>
      )}
      {kept.size > 0 && <Board plan={plan} clips={clips} done={done} />}
      {(viewer.role !== "client" || session.createdBy === viewer.id) && (
        <div className="mt-8">
          <DeleteButton action={deleteSession} field="sessionId" id={session.id} to="/director" label={t("Delete this film", "Supprimer ce tournage")} ask={t("Delete this film and its clips? Clips already in a video's footage stay there.", "Supprimer ce tournage et ses clips ? Les clips déjà dans une vidéo y restent.")} />
        </div>
      )}
    </WindowPage>
  );
}
