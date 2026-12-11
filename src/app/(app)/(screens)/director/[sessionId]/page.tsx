import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { downloadUrls } from "@/lib/storage";
import { Badge, PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer, keptByShot, sessionOr404, takesOf } from "@/lib/director/access";
import { clipName } from "@/lib/director/plan";
import { deleteSession } from "@/app/actions/director";
import { Board } from "./board";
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
  const { data: client } = session.clientId && viewer.role !== "client" ? await db.from("clients").select("name").eq("id", session.clientId).maybeSingle() : { data: null };

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/director">Director</Link>}
        title={session.title}
        description={[client?.name, session.plan.story.name, session.plan.places.join(", ")].filter(Boolean).join(" · ")}
        actions={<Badge tone={done ? "success" : "accent"}>{done ? "Footage ready" : `${kept.size} of ${session.plan.shots.length} kept`}</Badge>}
      />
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
