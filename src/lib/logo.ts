import "server-only";
import { readPreferences } from "@/lib/preferences";
import { designLogo, type LogoDraft } from "@/lib/agents";
import type { Json } from "@/lib/database.types";
import type { Lang } from "@/lib/i18n";
import { cleanSpec, type LogoSpec } from "@/lib/logo-templates";
import { deliver } from "@/lib/notify";
import { readAnswers } from "@/lib/questionnaire";
import { agencyDb } from "@/lib/supabase/agency";

// The logo of a client who has none. They describe their idea and one logo is drawn for them,
// once: client_logos holds one row per client, so there is never a second. When it isn't what they
// want, they ask the studio's designers (logo_requests), who add a logo on the client's page.

// Drawing takes a few minutes at most; past this, it stopped on the way.
const STALE = 6 * 60_000;
export const IDEA_MAX = 600;

export type ClientLogo = {
  // none: nothing asked yet; working: being drawn; done: here it is; failed: it can be asked again.
  status: "none" | "working" | "done" | "failed";
  idea: string;
  concept: string;
  spec: LogoSpec | null;
  // The designers have been asked.
  asked: boolean;
};

const conceptOf = (spec: unknown) => (spec && typeof spec === "object" && typeof (spec as { concept?: unknown }).concept === "string" ? (spec as { concept: string }).concept : "");

export async function readLogo(clientId: string, name: string): Promise<ClientLogo> {
  const db = await agencyDb();
  const [{ data: row }, { data: request }] = await Promise.all([
    db.from("client_logos").select("idea, status, spec, started_at").eq("client_id", clientId).maybeSingle(),
    db.from("logo_requests").select("id").eq("client_id", clientId).eq("status", "open").maybeSingle(),
  ]);
  const asked = !!request;
  if (!row) return { status: "none", idea: "", concept: "", spec: null, asked };
  const stopped = row.status === "working" && Date.now() - Date.parse(row.started_at) > STALE;
  // Stopped after the first drawing was kept: that one is their logo.
  const status = stopped ? (row.spec ? "done" : "failed") : (row.status as "working" | "done" | "failed");
  return { status, idea: row.idea, concept: status === "done" ? conceptOf(row.spec) : "", spec: status === "done" ? cleanSpec(row.spec, name) : null, asked };
}

// Takes the client's one drawing, or their next try when the last one failed. False when it is
// already taken.
export async function takeDrawing(clientId: string, askedBy: string, idea: string) {
  const db = await agencyDb();
  const row = { idea, status: "working", spec: null, asked_by: askedBy, started_at: new Date().toISOString(), finished_at: null };
  const { error } = await db.from("client_logos").insert({ client_id: clientId, ...row });
  if (!error) return true;
  if (error.code !== "23505") throw new Error(error.message);
  const stale = new Date(Date.now() - STALE).toISOString();
  const { data } = await db.from("client_logos").update(row).eq("client_id", clientId).or(`status.eq.failed,and(status.eq.working,spec.is.null,started_at.lt.${stale})`).select("client_id");
  return !!data?.length;
}

export async function drawLogoFor(clientId: string, idea: string, lang: Lang) {
  const db = await agencyDb();
  const save = (patch: { status: string; spec?: Json }) => db.from("client_logos").update({ ...patch, ...(patch.status === "working" ? {} : { finished_at: new Date().toISOString() }) }).eq("client_id", clientId).eq("status", "working");
  const asJson = (d: LogoDraft) => ({ ...d.spec, concept: d.concept.slice(0, 160) }) as unknown as Json;
  try {
    const [{ data: client }, { data: form }, { data: kit }] = await Promise.all([
      db.from("clients").select("name").eq("id", clientId).single(),
      db.from("brand_questionnaires").select("answers").eq("client_id", clientId).maybeSingle(),
      db.from("brand_kits").select("colors").eq("client_id", clientId).maybeSingle(),
    ]);
    const logo = await designLogo({
      business: client?.name ?? "",
      idea,
      answers: readAnswers(form?.answers),
      colors: kit?.colors ?? [],
      lang,
      until: Date.now() + 140_000,
      keep: async (draft) => void (await save({ status: "working", spec: asJson(draft) })),
    });
    const { error } = await save({ status: "done", spec: asJson(logo) });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("[logo]", e);
    await save({ status: "failed" });
  }
}

type Words = (fr: boolean) => { title: string; body: string };
async function tell(who: { role: "team" } | { clientId: string }, clientId: string, kind: "logo_request" | "logo_ready", words: Words) {
  const db = await agencyDb();
  const people = db.from("profiles").select("id, preferences");
  const { data } = await ("role" in who ? people.in("role", ["admin", "editor"]) : people.eq("role", "client").eq("client_id", who.clientId));
  await deliver((data ?? []).map((p) => ({ user_id: p.id, video_id: null, client_id: clientId, kind, ...words(readPreferences(p.preferences).lang !== "en") })));
}

// The client asks the studio's designers. One request open at a time; asking twice changes nothing.
export async function askDesigners(clientId: string, askedBy: string) {
  const db = await agencyDb();
  const [{ data: client }, { data: drawn }] = await Promise.all([db.from("clients").select("name").eq("id", clientId).single(), db.from("client_logos").select("idea").eq("client_id", clientId).maybeSingle()]);
  const { error } = await db.from("logo_requests").insert({ client_id: clientId, asked_by: askedBy, note: drawn?.idea ?? null });
  if (error) return error.code === "23505";
  const name = client?.name ?? "";
  await tell({ role: "team" }, clientId, "logo_request", (fr) => ({ title: fr ? `${name} demande un logo` : `${name} asks for a logo`, body: drawn?.idea?.slice(0, 200) ?? (fr ? "Déposez-le sur la page du client." : "Add it on the client's page.") }));
  return true;
}

// The studio added a logo: the request is answered, and the client hears of it.
export async function closeLogoRequest(clientId: string, by: string) {
  const db = await agencyDb();
  const { data } = await db.from("logo_requests").update({ status: "done", closed_at: new Date().toISOString(), closed_by: by }).eq("client_id", clientId).eq("status", "open").select("id");
  if (data?.length) await tell({ clientId }, clientId, "logo_ready", (fr) => ({ title: fr ? "Votre logo est prêt" : "Your logo is ready", body: fr ? "Il est dans Marque." : "It is in Brand." }));
}
