"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireRole, type Viewer } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { readAnswers } from "@/lib/questionnaire";
import { REQUIRED_SETUP_QUESTIONS, SETUP_QUESTION_KEYS } from "@/lib/onboarding";
import { askDesigners, readLogo } from "@/lib/logo";
import { LOGO_FONTS } from "@/lib/logo-templates";
import { parseReferenceLink } from "@/lib/reference-links";
import { inviteByToken } from "@/lib/invites";
import { notifySales } from "@/lib/notify";
import { startProduction } from "@/lib/production";
import { passwordProblem } from "@/lib/passwords";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { LANG_COOKIE, isLang, l, translator, type L } from "@/lib/i18n";

// The client's lane of onboarding: the link -> an account -> the contract -> the questions ->
// references -> the brand. Everything here acts for the signed-in client's own company only.

const EMAIL = /^\S+@\S+\.\S+$/;
const now = () => new Date().toISOString();
const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-100);
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

async function setupClient(): Promise<Viewer & { clientId: string }> {
  const viewer = await requireRole("client");
  if (!viewer.clientId) notFound();
  return viewer as Viewer & { clientId: string };
}

async function clientName(clientId: string) {
  const { data } = await (await agencyDb()).from("clients").select("name").eq("id", clientId).maybeSingle();
  return data?.name ?? "A client";
}

// ---------------------------------------------------------------- the link and the account

export async function markInviteOpened(token: string) {
  const invite = await inviteByToken(String(token ?? ""));
  if (!invite || invite.state !== "active" || invite.opened_at) return;
  await (await agencyDb()).from("client_invites").update({ opened_at: now() }).eq("id", invite.id).is("opened_at", null);
}

export async function createAccountFromInvite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  // The language the join page was shown in (it follows the client's until they pick one).
  const shown = text(formData, "lang");
  const t = isLang(shown) ? translator(shown) : await getT();
  const invite = await inviteByToken(text(formData, "token"));
  const { short } = await getBrand();
  const usedLink = t("This link has already been used to open an account. Sign in instead.", "Ce lien a déjà servi à ouvrir un compte. Connectez-vous plutôt.");
  if (!invite) return fail(t(`This link isn't valid. Ask your contact at ${short} for a new one.`, `Ce lien n'est pas valide. Demandez-en un nouveau à votre contact chez ${short}.`));
  if (invite.state === "used") return fail(usedLink);
  if (invite.state !== "active") return fail(t(`This link has expired. Ask your contact at ${short} for a new one.`, `Ce lien a expiré. Demandez-en un nouveau à votre contact chez ${short}.`));

  const fullName = text(formData, "fullName").slice(0, 120);
  const email = text(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (!fullName) return fail(t("Enter your name.", "Entrez votre nom."));
  if (!EMAIL.test(email)) return fail(t("Enter a valid email address.", "Entrez une adresse courriel valide."));
  const weak = passwordProblem(password, t.lang);
  if (weak) return fail(weak);
  if (password !== formData.get("confirm")) return fail(t("The two passwords don't match.", "Les deux mots de passe ne correspondent pas."));
  const retry = t("Couldn't open your account. Try again.", "Impossible d'ouvrir votre compte. Réessayez.");

  const admin = await agencyDb();
  // Claim the link first, so one link can't open two accounts.
  const { data: claimed } = await admin.from("client_invites").update({ used_at: now() }).eq("id", invite.id).is("used_at", null).select("id").maybeSingle();
  if (!claimed) return fail(usedLink);
  const release = () => admin.from("client_invites").update({ used_at: null }).eq("id", invite.id);

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password: password as string,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !created.user) {
    await release();
    return fail(
      error?.code === "email_exists"
        ? t("This email already has an account. Sign in with it, or use another email.", "Ce courriel a déjà un compte. Connectez-vous avec lui, ou utilisez un autre courriel.")
        : error?.code === "weak_password"
          ? t("That password is too weak. Pick a longer one.", "Ce mot de passe est trop faible. Choisissez-en un plus long.")
          : retry,
    );
  }
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: created.user.id, email, full_name: fullName, role: "client", client_id: invite.client_id });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    await release();
    return fail(retry);
  }
  await admin.from("client_invites").update({ used_by: created.user.id, opened_at: invite.opened_at ?? now() }).eq("id", invite.id);
  // A client set up before onboarding existed still goes through the setup assistant.
  await admin.from("onboardings").upsert({ client_id: invite.client_id }, { onConflict: "client_id", ignoreDuplicates: true });

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password: password as string });
  // The setup assistant goes on in the language they joined in.
  const jar = await cookies();
  if (!isLang(jar.get(LANG_COOKIE)?.value)) jar.set(LANG_COOKIE, t.lang, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  await notifySales(invite.client_id, {
    kind: "onboarding_account",
    title: l(`${invite.client.name} opened their account`, `${invite.client.name} : compte créé`),
    body: l(`${fullName} (${email}) is going through the setup.`, `${fullName} (${email}) remplit l'installation.`),
  });
  redirect("/setup");
}

// ---------------------------------------------------------------- the contract

export async function signContract(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  const signature = text(formData, "signature").slice(0, 120);
  if (text(formData, "agree") !== "1") return fail(t("Tick the box to confirm you've read and accept the contract.", "Cochez la case pour confirmer que vous avez lu et accepté le contrat."));
  if (signature.length < 3) return fail(t("Type your full name to sign.", "Tapez votre nom complet pour signer."));
  const admin = await agencyDb();
  const { data: contract } = await admin.from("contracts").select("id, client_id, status").eq("id", text(formData, "contractId")).maybeSingle();
  if (!contract || contract.client_id !== viewer.clientId) return fail(t("Contract not found.", "Contrat introuvable."));
  if (contract.status !== "signed") {
    const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
    await admin
      .from("contracts")
      .update({ status: "signed", signed_name: signature, signed_at: now(), signed_by: viewer.id, signed_ip: ip })
      .eq("id", contract.id);
    const name = await clientName(viewer.clientId);
    await notifySales(viewer.clientId, {
      kind: "onboarding_contract",
      title: l(`${name} signed the contract`, `${name} : contrat signé`),
      body: l(`Signed in the app by ${signature}.`, `Signé dans l'app par ${signature}.`),
    });
  }
  redirect("/setup");
}

// ---------------------------------------------------------------- the questions

// Saved one at a time, as the client answers, so nothing is lost if they leave.
export async function saveSetupAnswer(input: { key: string; value: string }): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  if (!(SETUP_QUESTION_KEYS as readonly string[]).includes(input.key)) return fail(t("Unknown question.", "Question inconnue."));
  const supabase = await createClient();
  const { data: row } = await supabase.from("brand_questionnaires").select("answers").eq("client_id", viewer.clientId).maybeSingle();
  const answers: Record<string, string> = { ...readAnswers(row?.answers) };
  const value = String(input.value ?? "").trim().slice(0, 4000);
  if (value) answers[input.key] = value;
  else delete answers[input.key];
  const { error } = await supabase.from("brand_questionnaires").upsert({ client_id: viewer.clientId, answers, submitted_by: viewer.id });
  if (error) return fail(t("Couldn't save your answer. Check your connection and try again.", "Impossible d'enregistrer votre réponse. Vérifiez votre connexion et réessayez."));
  return done();
}

export async function finishQuestions(): Promise<ActionResult> {
  const viewer = await setupClient();
  const supabase = await createClient();
  const { data: row } = await supabase.from("brand_questionnaires").select("answers").eq("client_id", viewer.clientId).maybeSingle();
  const answers = readAnswers(row?.answers);
  const missing = SETUP_QUESTION_KEYS.slice(0, REQUIRED_SETUP_QUESTIONS).filter((k) => !answers[k]);
  if (missing.length) {
    const t = await getT();
    return fail(t("Answer the first questions before going on: we need them to get started.", "Répondez aux premières questions avant de continuer : nous en avons besoin pour commencer."));
  }
  await (await agencyDb()).from("onboardings").update({ questions_done_at: now() }).eq("client_id", viewer.clientId);
  return done();
}

// ---------------------------------------------------------------- references

export async function addSetupReference(input: { link?: string; note?: string; libraryId?: string }): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  const admin = await agencyDb();
  let url = String(input.link ?? "");
  let libraryId: string | null = null;
  let title: string | null = null;
  if (input.libraryId) {
    const { data: item } = await admin.from("reference_library").select("id, url, title, active").eq("id", input.libraryId).maybeSingle();
    if (!item?.active) return fail(t("This video isn't in the library anymore.", "Cette vidéo n'est plus dans la bibliothèque."));
    url = item.url;
    libraryId = item.id;
    title = item.title;
  }
  const link = parseReferenceLink(url);
  if ("error" in link) return fail(t(link.error));
  const { count } = await admin.from("reference_videos").select("id", { count: "exact", head: true }).eq("client_id", viewer.clientId).is("video_id", null);
  if ((count ?? 0) >= 12) return fail(t("That's plenty: 12 videos at most. Remove one to add another.", "C'est bien assez : 12 vidéos au maximum. Retirez-en une pour en ajouter une autre."));
  const { data, error } = await admin
    .from("reference_videos")
    .insert({
      client_id: viewer.clientId,
      video_id: null,
      url: link.url,
      platform: link.platform,
      focus: [],
      note: String(input.note ?? "").trim().slice(0, 600) || null,
      title,
      library_id: libraryId,
      created_by: viewer.id,
    })
    .select("id")
    .single();
  if (error) return fail(error.code === "23505" ? t("You've already added this video.", "Vous avez déjà ajouté cette vidéo.") : t("Couldn't add the video.", "Impossible d'ajouter la vidéo."));
  return done(undefined, { id: data.id });
}

export async function removeSetupReference(id: string): Promise<ActionResult> {
  const viewer = await setupClient();
  await (await agencyDb()).from("reference_videos").delete().eq("id", String(id)).eq("client_id", viewer.clientId).eq("created_by", viewer.id);
  return done();
}

export async function finishReferences(): Promise<ActionResult> {
  const viewer = await setupClient();
  await (await agencyDb()).from("onboardings").update({ references_done_at: now() }).eq("client_id", viewer.clientId);
  return done();
}

// ---------------------------------------------------------------- the brand

async function finishBrand(viewer: Viewer & { clientId: string }, hasBrand: boolean, how: L) {
  const at = now();
  await (await agencyDb())
    .from("onboardings")
    .update({ has_brand: hasBrand, brand_done_at: at, completed_at: at })
    .eq("client_id", viewer.clientId);
  // Everything is filled in: production starts by itself (the brand strategist, then the trend
  // research); the studio plans the month from the client's Production page.
  const started = claudeConfigured() && (await startProduction(viewer.clientId, null, { firstTime: true }).catch(() => false));
  const name = await clientName(viewer.clientId);
  await notifySales(viewer.clientId, {
    kind: "onboarding_done",
    title: l(`${name} finished onboarding`, `${name} a terminé l'installation`),
    body: started ? l(`${how.en} Production started: the brand strategist is at work.`, `${how.fr} La production est lancée : la stratégie de marque se prépare.`) : how,
  });
}

// Still in the setup: its brand step isn't done.
async function inSetup(clientId: string) {
  const { data } = await (await agencyDb()).from("onboardings").select("completed_at").eq("client_id", clientId).maybeSingle();
  return !!data && !data.completed_at;
}

async function replaceLogo(clientId: string, path: string, patch: Record<string, unknown>) {
  const admin = await agencyDb();
  const { data: kit } = await admin.from("brand_kits").select("logo_path").eq("client_id", clientId).maybeSingle();
  const { error } = await admin.from("brand_kits").upsert({ client_id: clientId, logo_path: path, ...patch });
  if (error) return false;
  if (kit?.logo_path && kit.logo_path !== path) await admin.storage.from("brand").remove([kit.logo_path]);
  return true;
}

const HEX = /^#[0-9a-f]{6}$/i;

// "Yes, I have a brand": their own logo, and their colors and fonts if they know them.
export async function uploadBrandLogo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  const file = formData.get("logo");
  if (!(file instanceof File) || !file.size) return fail(t("Choose your logo file.", "Choisissez le fichier de votre logo."));
  const ext = LOGO_TYPES[file.type];
  if (!ext) return fail(t("Your logo must be a PNG, JPG, WebP or SVG file.", "Votre logo doit être un fichier PNG, JPG, WebP ou SVG."));
  if (file.size > 4 * 1024 * 1024) return fail(t("This file is over 4 MB. Export a smaller PNG and try again.", "Ce fichier dépasse 4 Mo. Exportez un PNG plus léger et réessayez."));
  const colors = formData
    .getAll("colors")
    .map(String)
    .filter((c) => HEX.test(c))
    .map((c) => c.toUpperCase())
    .slice(0, 5);
  const fonts = text(formData, "fonts")
    .split(/[,\n]/)
    .map((f) => f.trim())
    .filter(Boolean)
    .slice(0, 4);

  const admin = await agencyDb();
  const path = `${viewer.clientId}/${crypto.randomUUID()}-${safeName(file.name.replace(/\.[^.]+$/, ""))}.${ext}`;
  const { error } = await admin.storage.from("brand").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return fail(t("Couldn't upload your logo. Try again.", "Impossible de téléverser votre logo. Réessayez."));
  const saved = await replaceLogo(viewer.clientId, path, {
    logo_source: "uploaded",
    logo_spec: null,
    ...(colors.length ? { colors } : {}),
    ...(fonts.length ? { fonts } : {}),
  });
  if (!saved) {
    await admin.storage.from("brand").remove([path]);
    return fail(t("Couldn't save your logo. Try again.", "Impossible d'enregistrer votre logo. Réessayez."));
  }
  await finishBrand(viewer, true, l("They uploaded their logo.", "Son logo est ajouté."));
  redirect("/setup?step=done");
}

// "Use this logo": the one drawn from their idea, as the transparent PNG their browser made of it.
// During the setup it finishes the brand step; later, from Brand, it only takes its place.
export async function keepLogo(formData: FormData): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.type !== "image/png" || !file.size) return fail(t("Couldn't read the logo. Try again.", "Impossible de lire le logo. Réessayez."));
  if (file.size > 4 * 1024 * 1024) return fail(t("The logo came out too large. Try again.", "Le logo est trop lourd. Réessayez."));
  const { spec } = await readLogo(viewer.clientId, await clientName(viewer.clientId));
  if (!spec) return fail(t("Your logo isn't ready yet.", "Votre logo n'est pas encore prêt."));
  const admin = await agencyDb();
  const path = `${viewer.clientId}/${crypto.randomUUID()}-logo.png`;
  const { error } = await admin.storage.from("brand").upload(path, file, { contentType: "image/png", upsert: false });
  if (error) return fail(t("Couldn't save your logo. Try again.", "Impossible d'enregistrer votre logo. Réessayez."));
  const [settingUp, { data: kit }] = await Promise.all([inSetup(viewer.clientId), admin.from("brand_kits").select("colors, fonts").eq("client_id", viewer.clientId).maybeSingle()]);
  // The colors and fonts already chosen for the brand stay.
  const saved = await replaceLogo(viewer.clientId, path, {
    logo_source: "created",
    logo_spec: spec,
    ...(kit?.colors?.length ? {} : { colors: [spec.colors.primary, spec.colors.accent] }),
    ...(kit?.fonts?.length ? {} : { fonts: [LOGO_FONTS.find((f) => f.id === spec.font)?.name ?? "Montserrat"] }),
  });
  if (!saved) {
    await admin.storage.from("brand").remove([path]);
    return fail(t("Couldn't save your logo. Try again.", "Impossible d'enregistrer votre logo. Réessayez."));
  }
  if (settingUp) await finishBrand(viewer, false, l("Their logo was drawn from their idea in the setup.", "Son logo a été dessiné à partir de son idée."));
  else refresh();
  return done();
}

// "Ask the design team": the studio's designers make the logo, and the setup goes on without it.
export async function askDesignTeam(): Promise<ActionResult> {
  const viewer = await setupClient();
  const t = await getT();
  if (!(await askDesigners(viewer.clientId, viewer.id))) return fail(t("Couldn't send your request. Try again.", "Impossible d'envoyer votre demande. Réessayez."));
  if (await inSetup(viewer.clientId)) await finishBrand(viewer, false, l("They asked the design team for a logo.", "Un logo est demandé à l'équipe de design."));
  else refresh();
  return done();
}

// ---------------------------------------------------------------- done

export async function completeSetup() {
  const viewer = await setupClient();
  await (await agencyDb()).from("onboardings").update({ completed_at: now() }).eq("client_id", viewer.clientId).is("completed_at", null);
  redirect("/");
}
