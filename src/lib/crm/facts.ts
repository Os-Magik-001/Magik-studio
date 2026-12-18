import "server-only";
import { ENGINE, LEVELS, brakeOf, levelOf, readAnswers } from "@/lib/lead-quiz";
import type { Db } from "@/lib/supabase/admin";
import { ownAnswers, type Answer } from "./meta-parse";
import { tongueFor, type QuizFacts, type ScriptFacts } from "./script";

// What is known about a contact, gathered for their call script: the quiz's findings when they
// came in through it, their last call, and a meeting ahead.

export function quizFacts(lead: { answers: unknown; wants_call: boolean; call_time: string | null }): QuizFacts | null {
  const answers = readAnswers(lead.answers);
  if (!answers) return null;
  const level = levelOf(answers);
  const brake = brakeOf(answers, level);
  return {
    level,
    levelName: LEVELS[level - 1].name,
    brake,
    brakeLine: ENGINE[brake].brake,
    noBudget: answers.invest === "none",
    startsNow: answers.start === "now",
    wantsCall: lead.wants_call,
    callTime: lead.call_time === "morning" || lead.call_time === "afternoon" || lead.call_time === "evening" ? lead.call_time : null,
  };
}

export type Scripted = { facts: ScriptFacts; tongue: "en" | "fr" };

// The script facts of several contacts at once (the call list), by contact id. `lang`: the
// caller's language, the script's when the contact's own isn't known.
export async function scriptFacts(db: Db, leadIds: string[], who: { seller: string; studio: string; hasLink: boolean }, now: number, lang: "en" | "fr"): Promise<Map<string, Scripted>> {
  const out = new Map<string, Scripted>();
  if (!leadIds.length) return out;
  const [{ data: leads }, { data: calls }, { data: meetings }, { data: forms }] = await Promise.all([
    db.from("leads").select("id, first_name, last_name, business, status, source, locale, answers, wants_call, call_time").in("id", leadIds),
    db.from("lead_calls").select("lead_id, outcome, notes, called_at").in("lead_id", leadIds).order("called_at", { ascending: false }).limit(2000),
    db.from("calendar_events").select("lead_id, starts_at").in("lead_id", leadIds).gte("starts_at", new Date(now).toISOString()).order("starts_at").limit(500),
    db.from("meta_leads").select("lead_id, form_name, platform, answers, created_at").in("lead_id", leadIds).order("created_at", { ascending: false }).limit(2000),
  ]);
  for (const lead of leads ?? []) {
    const last = (calls ?? []).find((c) => c.lead_id === lead.id);
    const quiz = quizFacts(lead);
    // The last Meta form they sent, and one answer of their own short enough to say back.
    const form = (forms ?? []).find((f) => f.lead_id === lead.id);
    const answer = form ? (ownAnswers(Array.isArray(form.answers) ? (form.answers as Answer[]) : []).find((a) => a.label && a.value.length <= 80 && a.label.length <= 90) ?? null) : null;
    // A contact with no business name carries their own name there: that is not a business.
    const own = [lead.first_name, lead.last_name].filter(Boolean).join(" ").toLowerCase();
    const business = lead.business && ![own, lead.first_name.toLowerCase()].includes(lead.business.trim().toLowerCase()) ? lead.business : null;
    out.set(lead.id, {
      tongue: tongueFor({ locale: lead.locale, quiz: !!quiz }, lang),
      facts: {
        seller: who.seller,
        studio: who.studio,
        firstName: lead.first_name,
        business,
        source: quiz ? "quiz" : form ? "meta" : lead.source === "booking" ? "booking" : "manual",
        meta: form ? { form: form.form_name, platform: form.platform === "facebook" || form.platform === "instagram" ? form.platform : null, minutesAgo: Math.max(0, Math.round((now - Date.parse(form.created_at)) / 60_000)), answer: answer ? { label: answer.label, value: answer.value } : null } : null,
        stage: lead.status,
        quiz,
        last: last ? { outcome: last.outcome, daysAgo: Math.max(0, Math.floor((now - Date.parse(last.called_at)) / 86_400_000)), notes: last.notes } : null,
        meetingAt: (meetings ?? []).find((m) => m.lead_id === lead.id)?.starts_at ?? null,
        hasLink: who.hasLink,
      },
    });
  }
  return out;
}
