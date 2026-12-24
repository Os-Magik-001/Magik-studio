import { after, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { getT } from "@/lib/i18n-server";
import { IDEA_MAX, drawLogoFor, readLogo, takeDrawing } from "@/lib/logo";
import { agencyDb } from "@/lib/supabase/agency";

// The logo of the signed-in client: POST { idea } has their one logo drawn, GET says where it is.
// The drawing goes on after the answer, so they can leave the page.
export const maxDuration = 300;

async function theirs() {
  const viewer = await getViewer();
  if (viewer.role !== "client" || !viewer.clientId) return null;
  const { data } = await (await agencyDb()).from("clients").select("id, name").eq("id", viewer.clientId).maybeSingle();
  return data ? { viewer, client: data } : null;
}

export async function GET() {
  const me = await theirs();
  if (!me) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(await readLogo(me.client.id, me.client.name));
}

export async function POST(request: NextRequest) {
  const [me, t] = await Promise.all([theirs(), getT()]);
  if (!me) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { idea?: unknown } | null;
  const idea = typeof body?.idea === "string" ? body.idea.trim().slice(0, IDEA_MAX) : "";
  if (idea.length < 3) return Response.json({ error: t("Describe your idea in a few words.", "Décrivez votre idée en quelques mots.") }, { status: 400 });
  if (!claudeConfigured()) return Response.json({ error: t("Logos can't be drawn right now. Ask the design team.", "Impossible de dessiner un logo pour l'instant. Demandez à l'équipe design.") }, { status: 503 });
  // Someone of the same business got there first: they see that logo.
  if (await takeDrawing(me.client.id, me.viewer.id, idea)) after(() => drawLogoFor(me.client.id, idea, t.lang));
  return Response.json(await readLogo(me.client.id, me.client.name));
}
