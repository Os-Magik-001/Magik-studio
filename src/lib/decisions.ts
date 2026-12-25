import "server-only";
import { describeNotes } from "@/lib/notes";
import { l } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import { record } from "@/lib/scripts";
import { agencyDb } from "@/lib/supabase/agency";
import { queueEdit } from "@/lib/video-style";

// The client wants something changed, in a script or a cut that waits for their word: pressed by
// the client, or passed on by the person who has them on the phone. Checks nothing about who
// asks: the action does. False when it wasn't waiting any more.

export async function askScriptChanges(video: { id: string; title: string }, note: string, by: string): Promise<boolean> {
  const db = await agencyDb();
  const { data } = await db.from("scripts").update({ status: "changes_requested", client_note: note }).eq("video_id", video.id).eq("status", "client_review").select("video_id");
  if (!data?.length) return false;
  await record(video.id, "client", by, { request: note });
  // The managers too: a video may have no editor.
  await notify({ videoId: video.id, editor: true, admins: true, exclude: by }, { kind: "script_changes", title: l(`Script changes requested: ${video.title}`, `Script à modifier : ${video.title}`), body: note });
  return true;
}

export async function askCutChanges(video: { id: string; title: string }, version: { id: string; number: number }, note: string | null, by: string): Promise<boolean> {
  const db = await agencyDb();
  const { data } = await db.from("versions").update({ status: "changes_requested", decided_at: new Date().toISOString() }).eq("id", version.id).eq("status", "client_review").select("id");
  if (!data?.length) return false;
  // Client comments go straight back to Claude; the editor checks the next version.
  await queueEdit(db, {
    video_id: video.id,
    base_version_id: version.id,
    source: "client_changes",
    instructions: await describeNotes(db, version.id, note ? `Client note: ${note}` : null),
    requested_by: by,
  });
  await db.from("videos").update({ status: "editing" }).eq("id", video.id);
  await notify({ videoId: video.id, editor: true, admins: true, exclude: by }, { kind: "changes_requested", title: l(`Changes requested: ${video.title} v${version.number}`, `Modifications demandées : ${video.title} v${version.number}`), body: note ?? undefined });
  return true;
}
