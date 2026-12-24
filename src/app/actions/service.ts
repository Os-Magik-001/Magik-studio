"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getBrand, requireApp } from "@/lib/brand-server";
import { done, fail, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import { e164, readable } from "@/lib/phone/number";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import { whenText } from "@/lib/shoots/booking";
import { askCutChanges, askScriptChanges } from "@/lib/decisions";
import { serviceViewer, teamClient } from "@/lib/service/data";
import { followViewer, followedVideo } from "@/lib/service/follow-data";
import { isOutcome, isTopic } from "@/lib/service/queue";
import { closeRequest, openRequest, tellClient, tellMakers, tellTeam } from "@/lib/service/requests";
import { TOPIC } from "@/lib/service/words";

// Client service: a client asks for a call; the team calls, writes down how it went, and says
// when it calls again.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86_400_000;
const ZONE = "America/Toronto";
// A time from now to `days` away, or null.
const ahead = (value: unknown, days: number) => {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(at) && at > Date.now() - 60_000 && at < Date.now() + days * DAY ? new Date(at).toISOString() : null;
};

// ---------------------------------------------------------------- the client

async function client() {
  await requireApp("service");
  const viewer = await requireRole("client");
  return { viewer, clientId: viewer.clientId, db: await agencyDb(), t: await getT() };
}

// "Call me": about what, at which number, when (null: as soon as possible).
export async function askForCall(wish: { topic: string; note: string; phone: string; at: string | null }): Promise<ActionResult> {
  const { viewer, clientId, db, t } = await client();
  const failed = fail(t("Couldn't send it. Try again.", "Impossible de l'envoyer. Réessayez."));
  if (!clientId || !isTopic(wish?.topic)) return failed;
  const phone = e164(typeof wish.phone === "string" ? wish.phone : "");
  if (!phone) return fail(t("Check your phone number.", "Vérifiez votre numéro de téléphone."));
  const at = wish.at ? ahead(wish.at, 15) : null;
  if (wish.at && !at) return fail(t("Pick another time.", "Choisissez un autre moment."));
  const note = (typeof wish.note === "string" && wish.note.trim().slice(0, 1000)) || null;

  const [{ data: company }, { data: before }] = await Promise.all([
    db.from("clients").select("name, phone").eq("id", clientId).maybeSingle(),
    db.from("support_requests").select("source, topic, call_at").eq("client_id", clientId).eq("status", "open").maybeSingle(),
  ]);
  const opened = company && (await openRequest(db, clientId, { source: "client", topic: wish.topic, note, phone, call_at: at, asked_by: viewer.id }));
  if (!opened) return failed;
  if (!company.phone) await db.from("clients").update({ phone: readable(phone) }).eq("id", clientId);
  // Told once, and again only when what they want has changed.
  const same = before?.source === "client" && before.topic === wish.topic && (before.call_at ? Date.parse(before.call_at) : null) === (at ? Date.parse(at) : null);
  if (opened.fresh || !same) {
    const topic = TOPIC[wish.topic];
    await tellTeam(db, clientId, "support_ask", (fr) => ({
      title: fr ? `${company.name} veut un appel` : `${company.name} wants a call`,
      body: [fr ? topic.fr : topic.en, at ? whenText(Date.parse(at), ZONE, fr) : fr ? "dès que possible" : "as soon as possible", note].filter(Boolean).join(" · "),
    })).catch((e) => console.error("[service] ask", e));
  }
  refresh();
  return done();
}

// They changed their mind. A call the studio promised isn't theirs to take back.
export async function cancelCall(): Promise<ActionResult> {
  const { viewer, clientId, db, t } = await client();
  if (!clientId) return fail(t("Couldn't cancel. Try again.", "Impossible d'annuler. Réessayez."));
  const { error } = await db.from("support_requests").update({ status: "done", closed_at: new Date().toISOString(), closed_by: viewer.id }).eq("client_id", clientId).eq("status", "open").eq("source", "client");
  if (error) return fail(t("Couldn't cancel. Try again.", "Impossible d'annuler. Réessayez."));
  refresh();
  return done();
}

// ---------------------------------------------------------------- the clients' videos

// What a client says of one of their videos on the phone. `about`: the script or the cut that
// waits for them, changed in their place as if they had asked themselves (approving stays with
// the client and the managers); null: a word for the people on the video.
export async function passOn(videoId: string, about: "script" | "cut" | null, note: string): Promise<ActionResult> {
  const [{ viewer, db }, t] = await Promise.all([followViewer(), getT()]);
  const video = await followedVideo(viewer, videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  const said = typeof note === "string" ? note.trim().slice(0, 2000) : "";
  if (!said) return fail(t("Write what the client said.", "Écrivez ce que le client a dit."));
  const late = fail(t("It isn't waiting for the client any more. Reload the page.", "On n'attend plus le client pour ça. Rechargez la page."));

  if (about === "script") {
    if (!(await askScriptChanges(video, said, viewer.id))) return late;
  } else if (about === "cut") {
    const { data: cut } = await db.from("versions").select("id, number").eq("video_id", video.id).eq("status", "client_review").order("number", { ascending: false }).limit(1).maybeSingle();
    if (!cut || !(await askCutChanges(video, cut, said, viewer.id))) return late;
    // Kept beside the cut, where the client finds what they said.
    const { error } = await (await agencyDb()).from("comments").insert({ version_id: cut.id, author_id: viewer.id, body: said, internal: false });
    if (error) console.error("[service] pass on", error.message);
  } else {
    await tellMakers(await agencyDb(), video, viewer.id, said);
  }
  refresh();
  return done();
}

// ---------------------------------------------------------------- the team

async function team(clientId: string) {
  const { viewer, db } = await serviceViewer();
  const t = await getT();
  return { viewer, db, t, client: await teamClient(clientId), lost: fail(t("That client can't be found.", "Ce client est introuvable.")) };
}

// A question sent from Help was answered on the phone.
async function questionsAnswered(db: Db, clientId: string) {
  const { data: people } = await db.from("profiles").select("id").eq("role", "client").eq("client_id", clientId);
  if (people?.length) await db.from("help_requests").update({ status: "answered" }).in("user_id", people.map((p) => p.id)).eq("status", "open");
}

export type SupportReport = { clientId: string; outcome: string; seconds: number; notes: string; again: string | null; phoneCallId?: string | null };

// How the call went. Solved: nothing is left to call about. Otherwise the client is called again
// at the time given, and they know when.
export async function logSupportCall(report: SupportReport): Promise<ActionResult> {
  const { viewer, db, t, client: found, lost } = await team(report?.clientId);
  if (!found) return lost;
  if (!isOutcome(report.outcome)) return fail(t("Pick how the call went.", "Choisissez comment s'est passé l'appel."));
  const solved = report.outcome === "solved";
  const talked = solved || report.outcome === "follow_up";
  const again = !solved && report.again ? ahead(report.again, 90) : null;
  if (!solved && report.again && !again) return fail(t("Pick another time.", "Choisissez un autre moment."));
  const notes = String(report.notes ?? "").trim().slice(0, 4000) || null;

  const [{ data: placed }, { data: open }] = await Promise.all([
    report.phoneCallId && UUID.test(report.phoneCallId) ? db.from("phone_calls").select("id, status, seconds, created_at").eq("id", report.phoneCallId).eq("client_id", found.id).eq("seller_id", viewer.id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("support_requests").select("id").eq("client_id", found.id).eq("status", "open").maybeSingle(),
  ]);
  // Placed from the app: how long they talked is what the phone network says.
  const seconds = placed?.status === "completed" ? placed.seconds : Math.max(0, Math.min(DAY / 1000, Math.round(Number(report.seconds) || 0)));
  const { error } = await db.from("support_calls").insert({ client_id: found.id, request_id: open?.id ?? null, staff_id: viewer.id, outcome: report.outcome, seconds, notes, called_at: placed?.created_at ?? new Date().toISOString(), phone_call_id: placed?.id ?? null });
  if (error?.code === "23505") return fail(t("This call is already saved.", "Cet appel est déjà enregistré."));
  if (error) return fail(t("Couldn't save the call.", "Impossible d'enregistrer l'appel."));

  // The call is kept; what follows from it can be done again.
  const kept = again
    ? // Someone who asked and didn't answer still wants their call; a follow-up is the studio's.
      !!(await openRequest(db, found.id, { call_at: again, ...(talked || !open ? { source: "team" as const, note: null } : {}) }))
    : await closeRequest(db, found.id, viewer.id, !talked);
  if (talked) await questionsAnswered(db, found.id);
  if (!talked || again) {
    const { studio } = await getBrand();
    await tellClient(db, found.id, talked ? "support_planned" : "support_tried", (fr) => {
      const when = again ? whenText(Date.parse(again), ZONE, fr) : null;
      if (talked) return { title: fr ? "On vous rappelle" : "We'll call you back", body: when! };
      return { title: fr ? `${studio} a essayé de vous appeler` : `${studio} tried to call you`, body: when ? (fr ? `On réessaie ${when}.` : `We'll try again ${when}.`) : fr ? "Demandez un appel quand vous serez libre." : "Ask for a call when you're free." };
    }).catch((e) => console.error("[service] told", e));
  }
  refresh();
  return kept ? done(t("Saved.", "Enregistré.")) : fail(t("The call is saved, but not the reminder. Set it again.", "L'appel est enregistré, mais pas le rappel. Refaites-le."));
}

// No need to call: it was settled another way, or it can wait.
export async function settleClient(clientId: string): Promise<ActionResult> {
  const { viewer, db, t, client: found, lost } = await team(clientId);
  if (!found) return lost;
  if (!(await closeRequest(db, found.id, viewer.id, true))) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done();
}

// The number of a client who has none, or a better one. The managers' and the sellers'.
export async function setClientPhone(clientId: string, typed: string): Promise<ActionResult> {
  const { viewer, db, t, client: found, lost } = await team(clientId);
  if (!found || viewer.role === "editor") return lost;
  const phone = e164(typeof typed === "string" ? typed : "");
  if (!phone) return fail(t("Check this number. Outside Canada and the United States, start with + and the country code.", "Vérifiez ce numéro. Hors du Canada et des États-Unis, commencez par + et l'indicatif du pays."));
  const { error } = await db.from("clients").update({ phone: readable(phone) }).eq("id", found.id);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done();
}
