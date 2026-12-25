"use server";

import { refresh } from "next/cache";
import { getViewer, requireRole } from "@/lib/auth";
import { deliver } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type T } from "@/lib/i18n";

// Referrals: everyone has a link (/r/<code>); the businesses they refer become leads for sales,
// and a referral that signs earns the referrer credits (studio_settings.referral_reward).

const EMAIL = /^\S+@\S+\.\S+$/;

type Lead = { name: string; company: string | null; email: string | null; phone: string | null; message: string | null };

function readLead(formData: FormData, t: T): Lead | string {
  const name = text(formData, "name").slice(0, 120);
  const company = optionalText(formData, "company")?.slice(0, 160) ?? null;
  const email = optionalText(formData, "email")?.toLowerCase().slice(0, 200) ?? null;
  const phone = optionalText(formData, "phone")?.slice(0, 40) ?? null;
  const message = optionalText(formData, "message")?.slice(0, 2000) ?? null;
  if (!name) return t("Enter a name.", "Entrez un nom.");
  if (!email && !phone) return t("Enter an email or a phone number, so the studio can reach them.", "Entrez un courriel ou un numéro de téléphone pour que le studio puisse les joindre.");
  if (email && !EMAIL.test(email)) return t("Enter a valid email address.", "Entrez une adresse courriel valide.");
  return { name, company, email, phone, message };
}

async function salesTeam() {
  const { data } = await (await agencyDb()).from("profiles").select("id").in("role", ["admin", "seller"]).is("paused_at", null);
  return (data ?? []).map((p) => p.id);
}

async function record(referrerId: string, referrerName: string, lead: Lead, via: "link" | "app", t: T) {
  const admin = await agencyDb();
  // A handful a day per person is plenty; more is a script.
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await admin.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_id", referrerId).gte("created_at", since);
  if ((count ?? 0) >= 20) return t("Too many referrals today. Try again tomorrow.", "Trop de parrainages aujourd'hui. Réessayez demain.");
  const { data, error } = await admin
    .from("referrals")
    .insert({ referrer_id: referrerId, ...lead })
    .select("id")
    .single();
  if (error || !data) return t("Couldn't save the referral.", "Impossible d'enregistrer le parrainage.");
  const who = lead.company ? `${lead.name} (${lead.company})` : lead.name;
  await deliver(
    (await salesTeam())
      .filter((id) => id !== referrerId)
      .map((user_id) => ({
        user_id,
        kind: "referral_new",
        title: l(`New referral from ${referrerName}: ${who}`, `Nouveau parrainage de ${referrerName} : ${who}`),
        body: [lead.email, lead.phone, lead.message].filter(Boolean).join(" · ") || null,
      })),
  );
  if (via === "link") {
    await deliver([{ user_id: referrerId, kind: "referral_received", title: l(`${who} used your referral link`, `${who} a utilisé votre lien de parrainage`), body: l("The studio will reach out. You'll earn credits when they sign.", "Le studio va prendre contact. Vous gagnerez des crédits à la signature.") }]);
  }
  return null;
}

// The form on someone's referral page (/r/<code>): no account needed.
export async function submitReferral(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  // A field people never see: bots fill it.
  if (text(formData, "website")) return done(t("Thanks! The studio will be in touch.", "Merci! Le studio vous contactera."));
  const code = text(formData, "code").toLowerCase();
  if (!/^[0-9a-z]{4,16}$/.test(code)) return fail(t("This referral link isn't valid.", "Ce lien de parrainage n'est pas valide."));
  const lead = readLead(formData, t);
  if (typeof lead === "string") return fail(lead);
  const { data: referrer } = await (await agencyDb()).from("profiles").select("id, full_name, email, paused_at").eq("referral_code", code).maybeSingle();
  if (!referrer || referrer.paused_at) return fail(t("This referral link isn't valid anymore.", "Ce lien de parrainage n'est plus valide."));
  const problem = await record(referrer.id, referrer.full_name ?? referrer.email.split("@")[0], lead, "link", t);
  if (problem) return fail(problem);
  return done(t("Thanks! The studio will be in touch very soon.", "Merci! Le studio vous contactera très bientôt."));
}

// Someone refers a business from the Referrals app.
export async function addReferral(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await getViewer();
  const t = await getT();
  const lead = readLead(formData, t);
  if (typeof lead === "string") return fail(lead);
  const problem = await record(viewer.id, viewer.fullName ?? viewer.email.split("@")[0], lead, "app", t);
  if (problem) return fail(problem);
  refresh();
  return done(t(`Thanks! ${lead.name} is with the studio now. You'll earn credits when they sign.`, `Merci! ${lead.name} est maintenant entre les mains du studio. Vous gagnerez des crédits à la signature.`));
}

// Sales follow a referral up; "signed" gives the referrer their credits, once.
export async function setReferralStatus(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const t = await getT();
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!["new", "contacted", "signed", "declined"].includes(status)) return fail(t("Pick a status.", "Choisissez un statut."));
  const admin = await agencyDb();
  const { data: ref } = await admin.from("referrals").select("id, referrer_id, name, company, credits, status").eq("id", id).maybeSingle();
  if (!ref) return fail(t("Unknown referral.", "Parrainage introuvable."));
  const patch: { status: string; credits?: number } = { status };
  let given = 0;
  if (status === "signed" && ref.credits === 0 && ref.referrer_id) {
    const { data: studio } = await admin.from("studio_settings").select("referral_reward").maybeSingle();
    given = studio?.referral_reward ?? 0;
    if (given > 0) {
      const { error } = await admin.from("credit_ledger").insert({ user_id: ref.referrer_id, amount: given, reason: `Referral signed: ${ref.company ?? ref.name}`, referral_id: ref.id, created_by: viewer.id });
      if (error) return fail(t("Couldn't give the credits.", "Impossible de donner les crédits."));
      patch.credits = given;
    }
  }
  const { error } = await admin.from("referrals").update(patch).eq("id", id);
  if (error) return fail(t("Couldn't save the referral.", "Impossible d'enregistrer le parrainage."));
  if (given > 0 && ref.referrer_id) {
    const who = ref.company ?? ref.name;
    const { short } = await getBrand();
    await deliver([{ user_id: ref.referrer_id, kind: "referral_signed", title: l(`${who} signed with ${short}: +${given} credits`, `${who} a signé avec ${short} : +${given} crédits`), body: l("Thank you for the referral.", "Merci pour ce parrainage.") }]);
  }
  refresh();
  return done(given > 0 ? t(`Marked signed: ${given} credits given.`, `Marqué comme signé : ${given} crédits donnés.`) : t("Saved.", "Enregistré."));
}

// The studio manager gives or takes credits by hand (a correction, a gift, credits used).
export async function adjustCredits(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const userId = text(formData, "userId");
  const amount = Math.trunc(Number(text(formData, "amount")));
  const reason = text(formData, "reason").slice(0, 200);
  if (!userId) return fail(t("Pick a person.", "Choisissez une personne."));
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) return fail(t("Enter a number of credits, like 50 or -20.", "Entrez un nombre de crédits, comme 50 ou -20."));
  if (!reason) return fail(t("Say why, so they know.", "Dites pourquoi, pour qu'ils le sachent."));
  const admin = await agencyDb();
  const { error } = await admin.from("credit_ledger").insert({ user_id: userId, amount, reason, created_by: viewer.id });
  if (error) return fail(t("Couldn't save the credits.", "Impossible d'enregistrer les crédits."));
  await deliver([{ user_id: userId, kind: "credit_adjusted", title: amount > 0 ? l(`+${amount} credits from the studio`, `+${amount} crédits du studio`) : l(`${amount} credits`, `${amount} crédits`), body: reason }]);
  refresh();
  return done(t(`${amount > 0 ? "+" : ""}${amount} credits saved.`, `${amount > 0 ? "+" : ""}${amount} crédits enregistrés.`));
}

export async function saveReferralReward(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const reward = Math.trunc(Number(text(formData, "reward")));
  if (!Number.isFinite(reward) || reward < 0 || reward > 100000) return fail(t("Enter a number of credits between 0 and 100,000.", "Entrez un nombre de crédits entre 0 et 100 000."));
  const { error } = await (await agencyDb()).from("studio_settings").update({ referral_reward: reward });
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done(t("Saved.", "Enregistré."));
}
