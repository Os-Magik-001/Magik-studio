"use server";

import { refresh } from "next/cache";
import { displayName, getViewer, requireRole } from "@/lib/auth";
import { deliver } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";

// Help: a question sent from the Help app goes to the studio managers; they answer in Help too.

const TOPICS = ["question", "problem", "idea", "billing"];

export async function askHelp(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await getViewer();
  const t = await getT();
  const topic = TOPICS.includes(text(formData, "topic")) ? text(formData, "topic") : "question";
  const body = text(formData, "body").slice(0, 4000);
  const page = optionalText(formData, "page")?.slice(0, 300) ?? null;
  if (!body) return fail(t("Write your question.", "Écrivez votre question."));
  const admin = await agencyDb();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("help_requests").select("id", { count: "exact", head: true }).eq("user_id", viewer.id).gte("created_at", since);
  if ((count ?? 0) >= 10) return fail(t("You've sent a lot of messages this hour. The studio will get back to you.", "Vous avez envoyé beaucoup de messages cette heure-ci. Le studio vous répondra."));
  const { error } = await admin.from("help_requests").insert({ user_id: viewer.id, topic, body, page });
  if (error) return fail(t("Couldn't send your message.", "Impossible d'envoyer votre message."));
  const { data: managers } = await admin.from("profiles").select("id").eq("role", "admin").is("paused_at", null);
  const label = { question: l("A question", "Une question"), problem: l("A problem", "Un problème"), idea: l("An idea", "Une idée"), billing: l("A billing question", "Une question de facturation") }[topic]!;
  const from = displayName(viewer);
  await deliver((managers ?? []).filter((m) => m.id !== viewer.id).map((m) => ({ user_id: m.id, kind: "help_request", title: l(`${label.en} from ${from}`, `${label.fr} de ${from}`), body: body.slice(0, 280) })));
  refresh();
  return done(t("Sent. The studio will answer you here and in your notifications.", "Envoyé. Le studio vous répondra ici et dans vos notifications."));
}

export async function answerHelp(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const id = text(formData, "id");
  const reply = text(formData, "reply").slice(0, 2000);
  const close = text(formData, "close") === "1";
  const admin = await agencyDb();
  const { data: req } = await admin.from("help_requests").select("id, user_id, body").eq("id", id).maybeSingle();
  if (!req) return fail(t("Unknown message.", "Message introuvable."));
  if (!reply && !close) return fail(t("Write an answer.", "Écrivez une réponse."));
  const { error } = await admin.from("help_requests").update({ status: close && !reply ? "closed" : "answered" }).eq("id", id);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  if (reply && req.user_id) {
    await deliver([{ user_id: req.user_id, kind: "help_answer", title: l("The studio answered your question", "Le studio a répondu à votre question"), body: reply }]);
  }
  refresh();
  return done(reply ? t("Answer sent.", "Réponse envoyée.") : t("Closed.", "Fermé."));
}
