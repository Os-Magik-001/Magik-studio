import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { formatTimecode } from "@/lib/workflow";

// The open notes on a version, written out for the edit engine: the ones about the whole video
// first, then each one at its moment.
export async function describeNotes(db: Db, versionId: string, extra: string | null) {
  const { data: comments } = await db
    .from("comments")
    .select("body, timecode_ms, resolved, drawing")
    .eq("version_id", versionId)
    .eq("resolved", false)
    .order("timecode_ms", { ascending: true, nullsFirst: true });
  const lines = (comments ?? []).map(
    (c) => `- ${c.timecode_ms === null ? "General" : `At ${formatTimecode(c.timecode_ms)}`}: ${c.body}${c.drawing ? " (marked on frame)" : ""}`,
  );
  return [extra, lines.length ? `Comments on this version:\n${lines.join("\n")}` : null].filter(Boolean).join("\n\n");
}
