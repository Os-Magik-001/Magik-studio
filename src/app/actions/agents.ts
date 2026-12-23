"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { notConnected } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { writeStrategy } from "@/lib/production";
import { suggestBrandFonts } from "@/lib/agents";
import { QUESTIONS } from "@/lib/questionnaire";
import { asCharte } from "@/lib/agent-types";
import { fontName, parseBrandType, parseTypography, sameTrio, FONT_ROLES, TYPE_FONTS, type BrandType, type FontTrio } from "@/lib/typography";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { getT } from "@/lib/i18n-server";
import type { Json } from "@/lib/database.types";
import { friendlyError } from "@/lib/errors";
import { done, fail, text, type ActionResult } from "@/lib/action-result";

// The client (for their own brand) or the studio saves the questionnaire.
export async function saveQuestionnaire(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "client");
  const t = await getT();
  const clientId = viewer.role === "client" ? viewer.clientId : text(formData, "clientId");
  if (!clientId) return fail(t("Client not found.", "Client introuvable."));
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.key, text(formData, q.key)]).filter(([, v]) => v));

  const supabase = await createClient();
  const { error } = await supabase
    .from("brand_questionnaires")
    .upsert({ client_id: clientId, answers, submitted_by: viewer.id });
  if (error) return fail(t("Couldn't save the answers.", "Impossible d'enregistrer les réponses."));
  refresh();
  return done(viewer.role === "client" ? t("Thanks! The studio has your answers.", "Merci ! Le studio a reçu vos réponses.") : t("Answers saved.", "Réponses enregistrées."));
}

// The brand strategist: questionnaire -> niche, charte graphique, business and needs. Also fills
// the brand kit, so every script and edit follows it from now on. It reads the client's videos so
// far, so a second run builds on them (@/lib/production writeStrategy).
export async function runBrandStrategist(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const clientId = text(formData, "clientId");
  const { data: client } = await (await createClient()).from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  try {
    await writeStrategy(client.id, await agencyDb(), undefined, t.lang);
  } catch (e) {
    return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The brand strategist couldn't finish.", "Le stratège de marque n'a pas pu terminer."));
  }
  refresh();
  return done(t("Brand strategy ready. Check the colors and the fonts below.", "Stratégie de marque prête. Vérifiez les couleurs et les polices plus bas."));
}

// ---------------------------------------------------------------- the brand's fonts

const trioFrom = (formData: FormData): FontTrio | null => {
  const out = {} as FontTrio;
  for (const r of FONT_ROLES) {
    const id = text(formData, r.id);
    if (!TYPE_FONTS[r.id].some((f) => f.id === id)) return null;
    out[r.id] = id;
  }
  return out;
};

// The strategy's typography, for the studio to change.
async function brandTypeOf(clientId: string) {
  const db = await agencyDb();
  const { data } = await db.from("brand_strategies").select("charte").eq("client_id", clientId).maybeSingle();
  const charte = asCharte(data?.charte);
  return { db, charte, type: parseBrandType(charte?.type) };
}

// Saves the fonts on the strategy and on the brand kit (in role order: title, accent, text), so
// every new edit starts from them.
async function saveBrandType(db: Awaited<ReturnType<typeof agencyDb>>, clientId: string, charte: NonNullable<ReturnType<typeof asCharte>>, type: BrandType) {
  const fonts = { ...charte.fonts, headline: fontName("title", type.fonts.title), body: fontName("text", type.fonts.text) };
  const { error } = await db
    .from("brand_strategies")
    .update({ charte: { ...charte, fonts, type } as unknown as Json })
    .eq("client_id", clientId);
  if (error) return false;
  // A look saved for the client's videos takes the new fonts too, and keeps its colors.
  const { data: kit } = await db.from("brand_kits").select("typography").eq("client_id", clientId).maybeSingle();
  const saved = parseTypography(kit?.typography);
  await db
    .from("brand_kits")
    .update({ fonts: FONT_ROLES.map((r) => fontName(r.id, type.fonts[r.id])), ...(saved ? { typography: { ...saved, fonts: type.fonts } as unknown as Json } : {}) })
    .eq("client_id", clientId);
  return true;
}

// "Use these fonts": the proposal, or one of the other options, becomes the brand's approved type.
// The studio or the client (for their own brand) decides.
export async function approveBrandFonts(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "client");
  const t = await getT();
  const clientId = viewer.role === "client" ? (viewer.clientId ?? "") : text(formData, "clientId");
  const chosen = trioFrom(formData);
  const { data: client } = await (await createClient()).from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client || !chosen) return fail(t("Client not found.", "Client introuvable."));
  const { db, charte, type } = await brandTypeOf(client.id);
  if (!charte || !type) return fail(t("Run the brand strategist first.", "Lancez d'abord le stratège de marque."));
  // The fonts left behind become an option, so the studio can come back to them.
  const options = sameTrio(chosen, type.fonts)
    ? type.options
    : [{ fonts: type.fonts, mood: t("The first proposal", "La première proposition") }, ...type.options.filter((o) => !sameTrio(o.fonts, chosen))].slice(0, 4);
  const next: BrandType = { ...type, fonts: chosen, options, approved_at: new Date().toISOString() };
  if (!(await saveBrandType(db, client.id, charte, next))) return fail(t("Couldn't save the fonts.", "Impossible d'enregistrer les polices."));
  refresh();
  return done(t("Fonts approved. New edits will use them.", "Polices approuvées. Les prochains montages les utiliseront."));
}

// "Ask for other fonts": the art director proposes three new options from what the studio wants.
export async function askOtherFonts(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "client");
  const t = await getT();
  if (!claudeConfigured()) return fail(viewer.role === "client" ? t("This isn't available right now. Try again later.", "Ce n'est pas disponible pour le moment. Réessayez plus tard.") : notConnected(await getBrand()));
  const clientId = viewer.role === "client" ? (viewer.clientId ?? "") : text(formData, "clientId");
  const note = text(formData, "note").slice(0, 300);
  const { data: client } = await (await createClient()).from("clients").select("id, name").eq("id", clientId).maybeSingle();
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const { db, charte, type } = await brandTypeOf(client.id);
  if (!charte || !type) return fail(t("Run the brand strategist first.", "Lancez d'abord le stratège de marque."));
  const { data: strategy } = await db.from("brand_strategies").select("niche").eq("client_id", client.id).maybeSingle();
  try {
    const options = await suggestBrandFonts({
      clientName: client.name,
      niche: strategy?.niche ?? null,
      tone: charte.tone_of_voice ?? null,
      palette: charte.palette.map((c) => `${c.name} ${c.hex} (${c.role})`).join(", "),
      current: type.fonts,
      note,
      lang: t.lang,
    });
    if (!options.length) return fail(t("No new options this time. Try other words.", "Aucune nouvelle option cette fois. Essayez d'autres mots."));
    if (!(await saveBrandType(db, client.id, charte, { ...type, options }))) return fail(t("Couldn't save the options.", "Impossible d'enregistrer les options."));
  } catch (e) {
    if (viewer.role === "client") return fail(t("Couldn't find new options. Try again in a moment.", "Impossible de trouver de nouvelles options. Réessayez dans un instant."));
    return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The strategist couldn't answer.", "Le stratège n'a pas pu répondre."));
  }
  refresh();
  return done(t("Three new options below.", "Trois nouvelles options ci-dessous."));
}

// Agent 2: queue a research run; the edit engine finds and watches the viral reels.
export async function requestTrendResearch(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return fail(t("Client not found.", "Client introuvable."));

  const list = (key: string) =>
    [...new Set(text(formData, key).split(/[\s,]+/).map((h) => h.replace(/^[@#]/, "").trim()).filter(Boolean))];
  const hashtags = list("hashtags").slice(0, 4);
  const accounts = list("accounts").slice(0, 4);
  if (!hashtags.length && !accounts.length) return fail(t("Give at least one hashtag or account to search.", "Donnez au moins un mot-clic ou un compte à chercher."));

  const admin = await agencyDb();
  const { count } = await admin
    .from("trend_reports")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .in("status", ["queued", "running"]);
  if (count) return fail(t("A research run is already in progress for this client.", "Une recherche est déjà en cours pour ce client."));

  const { error } = await admin.from("trend_reports").insert({ client_id: clientId, hashtags, accounts, requested_by: viewer.id });
  if (error) return fail(t("Couldn't start the research.", "Impossible de lancer la recherche."));
  refresh();
  return done(t("Research queued. The engine is finding and watching the top reels (a few minutes).", "Recherche lancée. Le moteur trouve et regarde les meilleures vidéos (quelques minutes)."));
}
