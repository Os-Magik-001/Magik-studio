import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { downloadUrls } from "@/lib/storage";
import { Badge, PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { filmBrief, filmViewer, keptByShot, sessionOr404, takesOf } from "@/lib/director/access";
import { clipName } from "@/lib/director/plan";
import { deleteSession } from "@/app/actions/director";
import { Board } from "./board";
import { Brief } from "./brief";
import { Stage } from "./stage";

export const metadata: Metadata = { title: "Film" };

// One film: the director's stage while it is being shot, and the board of its clips, sorted
// by beat and by place, once takes are kept.
export default async function FilmPage({ params }: { params: Promise<{ sessionId: string }> }) {
  await requireApp("director");
  const [viewer, { sessionId }] = await Promise.all([filmViewer(), params]);
  const db = await agencyDb();
  const session = await sessionOr404(viewer, sessionId, db);
  const takes = await takesOf(session.id, db);
  const kept = keptByShot(takes);
  const saved = [...kept.values()].filter((t) => t.uploaded && t.path);
  // Links that download each clip under its name for the edit.
  const links = await downloadUrls("footage", saved.map((t) => ({ path: t.path!, name: clipName(session.plan, t.shotId).replace(/\.\w+$/, "") })));
  const clips = session.plan.shots.map((shot, i) => {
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
        eyebrow={<Link href="/director">Director</Link>}
        title={session.title}
        description={[viewer.role !== "client" ? brief?.client : null, fromScript ? "Shot list from the script" : session.plan.story.name, session.plan.places.join(", ")].filter(Boolean).join(" · ")}
        actions={<Badge tone={done ? "success" : "accent"}>{done ? "Footage ready" : `${kept.size} of ${session.plan.shots.length} kept`}</Badge>}
      />
      {brief?.script && brief.script.status !== "approved" && fromScript && (
        <p className="mb-4 rounded-[14px] bg-warning-soft px-4 py-2.5 text-[13px] text-warning">The script isn&apos;t approved yet: it can still change before the shoot.</p>
      )}
      {brief && <Brief brief={brief} scriptHref={scriptHref} />}
      <Stage sessionId={session.id} plan={session.plan} takes={takes} done={done} />
      {kept.size > 0 && <Board plan={session.plan} clips={clips} done={done} />}
      {(viewer.role !== "client" || session.createdBy === viewer.id) && (
        <form action={deleteSession} className="mt-8">
          <input type="hidden" name="sessionId" value={session.id} />
          <button className="text-[13px] text-muted hover:text-danger">Delete this film and its clips</button>
        </form>
      )}
    </WindowPage>
  );
}
