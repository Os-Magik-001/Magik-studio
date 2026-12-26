import { after } from "next/server";
import { getViewer } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import { anythingDue, runTrials } from "@/lib/trials/run";

// Asked by the Trial reels app while it is open: a trial whose hour has just come doesn't wait for
// the timer.
export const maxDuration = 300;

export async function POST() {
  const viewer = await getViewer();
  if (viewer.role !== "admin" && viewer.role !== "editor") return new Response("Forbidden", { status: 403 });
  const due = await anythingDue(await agencyDb());
  if (due) after(() => runTrials(viewer.agencyId).catch((e) => console.error("[trials] pulse", e)));
  return Response.json({ due });
}
