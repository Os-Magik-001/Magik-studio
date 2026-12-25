"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { getAgency } from "@/lib/brand-server";
import { runTextAgent } from "@/lib/crm/text-agent-run";
import { siteOrigin } from "@/lib/invites";
import { deliver } from "@/lib/notify";
import { removeLead } from "@/lib/remove";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { COPY, TIER_LABEL, readAnswers, scoreLead, type Locale } from "@/lib/lead-quiz";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";

// Leads: the businesses that finish the studio's public quiz (/plan), and what sales do with
// them in the Sales app. The quiz is answered without an account; everything else needs the
// studio manager or a seller.

const EMAIL = /^\S+@\S+\.\S+$/;
const UUID = /^[0-9a-f-]{36}$/i;
const STATUSES = ["new", "contacted", "call_booked", "quote", "won", "lost", "unqualified"];
const TIMES = ["morning", "afternoon", "evening"];
const TIME: Record<string, L> = { morning: l("in the morning", "le matin"), afternoon: l("in the afternoon", "l'après-midi"), evening: l("in the evening", "le soir") };

// The last step of the quiz: who the map is for. Saves the lead with its score and tells sales.
// The answer carries what the map's last section needs: how the lead stands, and the pack.
export async function submitLead(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const locale: Locale = text(formData, "locale") === "fr" ? "fr" : "en";
  const say = (key: keyof typeof COPY.errors) => fail(COPY.errors[key][locale]);
  // A field people never see: bots fill it. They get a plan like anyone, and nothing is kept.
  if (text(formData, "website")) return done(undefined, { tier: "not_yet", pack: "", features: "" });

  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "answers"));
  } catch {}
  const answers = readAnswers(raw);
  if (!answers) return say("answers");
  const firstName = text(formData, "firstName").slice(0, 80);
  const business = text(formData, "business").slice(0, 160);
  const email = optionalText(formData, "email")?.toLowerCase().slice(0, 200) ?? null;
  const phone = optionalText(formData, "phone")?.slice(0, 40) ?? null;
  if (!firstName) return say("name");
  if (!business) return say("business");
  if (!email && !phone) return say("contact");
  if (email && !EMAIL.test(email)) return say("email");
  const wantsCall = text(formData, "wantsCall") === "1";
  const callTime = text(formData, "callTime");

  const db = await agencyDb();
  // Far more than a studio's quiz gets in an hour; beyond it, something is filling it in.
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from("leads").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= 150) return say("busy");

  const { data: packs } = await db.from("packs").select("id, name, price_cents, billing, features").eq("active", true);
  const result = scoreLead(
    answers,
    (packs ?? []).map((p) => ({ id: p.id, name: p.name, priceCents: p.price_cents, monthly: p.billing === "monthly" })),
  );
  const pack = (packs ?? []).find((p) => p.id === result.packId) ?? null;
  const { error } = await db.from("leads").insert({
    first_name: firstName,
    business,
    email,
    phone,
    instagram: optionalText(formData, "instagram")?.replace(/^@+/, "").slice(0, 60) ?? null,
    locale,
    answers,
    score: result.score,
    tier: result.tier,
    reasons: result.reasons.map((r) => r.en),
    pack_id: result.packId,
    wants_call: wantsCall,
    call_time: wantsCall && TIMES.includes(callTime) ? callTime : null,
    source: optionalText(formData, "source")?.replace(/[^\w .-]/g, "").slice(0, 40) || null,
  });
  if (error) return say("busy");

  const { data: sales } = await db.from("profiles").select("id").in("role", ["admin", "seller"]).is("paused_at", null);
  const call = wantsCall ? l(["wants a call", TIME[callTime]?.en].filter(Boolean).join(" "), ["veut un appel", TIME[callTime]?.fr].filter(Boolean).join(" ")) : null;
  const facts = [l(`Score ${result.score}`, `Note ${result.score}`), call, result.reasons.at(-2), result.reasons[0]].filter((f) => !!f);
  const title = l(`${TIER_LABEL[result.tier].en} lead: ${firstName} (${business})`, `Prospect (${TIER_LABEL[result.tier].fr.toLowerCase()}) : ${firstName} (${business})`);
  const body = l(facts.map((f) => f.en).join(" · "), facts.map((f) => f.fr).join(" · "));
  await deliver((sales ?? []).map((p) => ({ user_id: p.id, kind: "lead_new", title, body }))).catch(() => null);

  // The studio's text agent, when it is on, says hello right away.
  const [{ data: agent }, origin] = await Promise.all([db.from("text_agents").select("active").maybeSingle(), siteOrigin()]);
  if (agent?.active && phone) {
    const { id } = await getAgency();
    after(() => runTextAgent(id, origin).catch((e) => console.error("[text agent] quiz", e)));
  }

  // Only the pack's name and what it includes go back to the page: never its price.
  return done(undefined, { tier: result.tier, pack: pack?.name ?? "", features: (pack?.features ?? []).slice(0, 6).join("\n") });
}

// Where a lead stands with sales, and their notes on it.
export async function updateLead(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "seller");
  const t = await getT();
  const id = text(formData, "leadId");
  const status = text(formData, "status");
  if (!UUID.test(id) || !STATUSES.includes(status)) return fail(t("Pick where this lead stands.", "Choisissez où en est ce prospect."));
  const { error } = await (await agencyDb())
    .from("leads")
    .update({ status, notes: optionalText(formData, "notes")?.slice(0, 4000) ?? null })
    .eq("id", id);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function deleteLead(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const id = text(formData, "leadId");
  if (!UUID.test(id) || !(await removeLead(await agencyDb(), id))) return fail(t("Couldn't delete this lead. Reload the page and try again.", "Impossible de supprimer ce prospect. Rechargez la page et réessayez."));
  return done();
}
