"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { instantAt, validZone } from "@/lib/analytics/time";
import { getViewer, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { isId, trialAccounts, videoToTry } from "@/lib/trials/data";
import { HOUR, captionFits, hoursOf } from "@/lib/trials/rules";
import { fillPlans, runTrials } from "@/lib/trials/run";

// Planning trial reels: a person picks the video, its starts, its caption and its hour; the server
// posts them (src/lib/trials/run.ts). Rows are read as the signed-in person, so nobody plans for a
// client they don't work with, and written by the server.

const STARTS_MAX = 4;
// The shortest video Instagram takes, and a first moment worth the name.
const SHORTEST = 3;

async function team(): Promise<Viewer | null> {
  await requireApp("trials");
  const viewer = await getViewer();
  return viewer.role === "admin" || viewer.role === "editor" ? viewer : null;
}

// A day and an hour as typed, on the account's own clock.
function instantOf(formData: FormData, zone: string): string | null {
  const day = text(formData, "day");
  const time = /^(\d{1,2}):(\d{2})$/.exec(text(formData, "time"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !time || Number.isNaN(Date.parse(day))) return null;
  return instantAt(day, Number(time[1]), Number(time[2]), validZone(zone));
}

const TOO_LONG = l("The caption is too long: 2,200 characters, 30 hashtags and 20 @ names at most.", "La légende est trop longue : 2 200 caractères, 30 mots-clics et 20 noms avec @ au plus.");

// A form sends its line breaks as Windows does; Instagram counts each as two characters.
const captionOf = (formData: FormData) => text(formData, "caption").replace(/\r\n?/g, "\n");

const postSoon = (agency: string) => after(() => runTrials(agency).catch((e) => console.error("[trials] now", e)));

export async function planTrial(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (!viewer) return fail(t("Only the studio's team plans trial reels.", "Seule l'équipe du studio planifie les reels d'essai."));
  const account = (await trialAccounts(viewer)).find((a) => a.id === text(formData, "accountId"));
  if (!account) return fail(t("Account not found.", "Compte introuvable."));
  if (account.state !== "ready") return fail(t("Connect this account for posting first.", "Connectez d'abord ce compte pour publier."));
  const video = await videoToTry(text(formData, "videoId"), account);
  if (!video) return fail(t("This video isn't approved.", "Cette vidéo n'est pas approuvée."));
  const caption = captionOf(formData);
  if (!captionFits(caption)) return fail(t(TOO_LONG));
  const wanted = [...new Set(formData.getAll("start").filter((v): v is string => typeof v === "string"))];
  const starts = wanted.filter((w) => w === "whole" || video.openings.some((o) => o.id === w && o.status !== "failed")).slice(0, STARTS_MAX);
  if (!starts.length) return fail(t("Pick at least one start.", "Choisissez au moins un début."));

  const now = text(formData, "when") === "now";
  const at = now ? new Date().toISOString() : instantOf(formData, account.zone);
  if (!at) return fail(t("Pick a day and an hour.", "Choisissez un jour et une heure."));
  if (!now && Date.parse(at) < Date.now() - 5 * 60_000) return fail(t("That hour has passed.", "Cette heure est passée."));
  if (Date.parse(at) > Date.now() + 180 * 24 * HOUR) return fail(t("Pick a day within six months.", "Choisissez un jour d'ici six mois."));

  const db = await agencyDb();
  const cover = text(formData, "cover");
  const { data: picture } = isId(cover) ? await db.from("thumbnails").select("storage_path").eq("id", cover).eq("video_id", video.id).maybeSingle() : { data: null };
  const { data: made, error } = await db
    .from("trial_reels")
    .insert(
      starts.map((s, i) => ({
        account_id: account.id,
        account_name: account.handle,
        client_id: account.clientId,
        video_id: video.id,
        version_id: video.versionId,
        opening_id: s === "whole" ? null : s,
        caption,
        cover_path: picture?.storage_path ?? null,
        post_at: at,
        graduation: text(formData, "graduation") === "auto" ? "auto" : "manual",
        created_by: viewer.id,
        // The order they were picked in is their letter: A, B, C.
        created_at: new Date(Date.now() + i).toISOString(),
      })),
    )
    .select("id");
  if (error || !made?.length) {
    console.error("[trials] plan", error?.message);
    return fail(t("It couldn't be planned. Try again.", "La planification a échoué. Réessayez."));
  }
  if (now) postSoon(viewer.agencyId);
  redirect(`/trials/${made[0].id}`);
}

// ---------------------------------------------------------------- another start

export async function makeOpening(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (!viewer) return fail(t("Only the studio's team makes starts.", "Seule l'équipe du studio crée des débuts."));
  const { data: v } = isId(text(formData, "videoId")) ? await (await createClient()).from("videos").select("client_id").eq("id", text(formData, "videoId")).maybeSingle() : { data: null };
  const video = v ? await videoToTry(text(formData, "videoId"), { clientId: v.client_id }) : null;
  if (!video) return fail(t("This video isn't approved.", "Cette vidéo n'est pas approuvée."));
  const kind = text(formData, "kind") === "moment" ? "moment" : "start";
  const from = Math.round(Number(text(formData, "from")) * 100) / 100;
  const seconds = Number(text(formData, "seconds")) || video.seconds || 0;
  if (!Number.isFinite(from) || from < 0.3) return fail(t("Play the video to the moment you want first.", "Lancez la vidéo jusqu'au moment voulu."));
  if (seconds && from > seconds - (kind === "start" ? SHORTEST : 1)) return fail(t("Too close to the end.", "Trop près de la fin."));
  if (video.openings.filter((o) => o.status !== "failed").length >= STARTS_MAX - 1) return fail(t("Three other starts at most. Remove one first.", "Trois autres débuts au plus. Retirez-en un d'abord."));
  const to = kind === "moment" ? Math.round((from + 2.5) * 100) / 100 : null;
  const { data, error } = await (await agencyDb()).from("trial_openings").insert({ video_id: video.id, version_id: video.versionId, kind, from_s: from, to_s: to, requested_by: viewer.id }).select("id").single();
  if (error) return fail(t("It couldn't be made. Try again.", "Création impossible. Réessayez."));
  refresh();
  return done(undefined, { id: data.id });
}

export async function removeOpening(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  const id = text(formData, "openingId");
  const { data: opening } = viewer && isId(id) ? await (await createClient()).from("trial_openings").select("id, storage_path").eq("id", id).maybeSingle() : { data: null };
  if (!opening) return fail(t("Start not found.", "Début introuvable."));
  const db = await agencyDb();
  const { count } = await db.from("trial_reels").select("id", { count: "exact", head: true }).eq("opening_id", opening.id).neq("status", "skipped");
  if (count) return fail(t("A trial uses this start.", "Un essai utilise ce début."));
  await db.from("trial_openings").delete().eq("id", opening.id);
  if (opening.storage_path) await db.storage.from("versions").remove([opening.storage_path]);
  refresh();
  return done();
}

// ---------------------------------------------------------------- one that is planned, or out

// The trials a form is about (the starts of one video change together), as the signed-in person: one
// they may not see isn't found.
async function trialsOf(formData: FormData) {
  const viewer = await team();
  const ids = [...new Set(formData.getAll("trialId").filter((v): v is string => typeof v === "string" && isId(v)))].slice(0, 20);
  if (!viewer || !ids.length) return null;
  const { data } = await (await createClient()).from("trial_reels").select("id, account_id, video_id, status, auto, post_at, container_id, publishing_at, analytics_accounts(timezone)").in("id", ids);
  return data?.length ? { viewer, trials: data } : null;
}
const NOT_FOUND = l("Trial not found.", "Essai introuvable.");
const GONE = l("It's already on its way.", "Il est déjà parti.");

// Its caption, its hour, and what comes after.
export async function changeTrial(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await trialsOf(formData), await getT()];
  if (!ctx) return fail(t(NOT_FOUND));
  const caption = captionOf(formData);
  if (!captionFits(caption)) return fail(t(TOO_LONG));
  const at = instantOf(formData, ctx.trials[0].analytics_accounts?.timezone ?? "UTC");
  if (!at) return fail(t("Pick a day and an hour.", "Choisissez un jour et une heure."));
  const graduation = text(formData, "graduation") === "auto" ? "auto" : "manual";
  const db = await agencyDb();
  let saved = 0;
  for (const trial of ctx.trials) {
    const moved = at.slice(0, 16) !== new Date(trial.post_at).toISOString().slice(0, 16);
    if (moved && Date.parse(at) < Date.now() - 5 * 60_000) return fail(t("That hour has passed.", "Cette heure est passée."));
    const { data, error } = await db
      .from("trial_reels")
      .update({
        caption,
        graduation,
        ...(moved ? { post_at: at, status: "planned", problem: null, problem_note: null, try_after: null, tries: 0 } : {}),
        // Instagram has the video with its old words: it is given again, unless it may be out already.
        ...(trial.publishing_at ? {} : { container_id: null }),
      })
      .eq("id", trial.id)
      .in("status", ["planned", "failed"])
      .select("id");
    if (error?.code === "23505") return fail(t("The automatic mode already has a video at that hour.", "Le mode automatique a déjà une vidéo à cette heure."));
    saved += data?.length ?? 0;
  }
  if (!saved) return fail(t(GONE));
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function retryTrial(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await trialsOf(formData), await getT()];
  if (!ctx) return fail(t(NOT_FOUND));
  const db = await agencyDb();
  let again = 0;
  for (const trial of ctx.trials) {
    // One Instagram may have published already is asked about, not sent again.
    const maybeOut = !!trial.publishing_at && !!trial.container_id;
    const { data } = await db
      .from("trial_reels")
      .update({ status: maybeOut ? "sending" : "planned", post_at: new Date().toISOString(), problem: null, problem_note: null, try_after: null, tries: 0, claimed_at: null, ...(maybeOut ? {} : { container_id: null, publishing_at: null }) })
      .eq("id", trial.id)
      .eq("status", "failed")
      .select("id");
    again += data?.length ?? 0;
  }
  if (!again) return fail(t(GONE));
  postSoon(ctx.viewer.agencyId);
  refresh();
  return done(t("On its way.", "C'est parti."));
}

// Takes out one that hasn't gone. One the automatic mode planned is only set aside, so the same
// video isn't planned again.
export async function removeTrial(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await trialsOf(formData), await getT()];
  if (!ctx) return fail(t(NOT_FOUND));
  const db = await agencyDb();
  const [auto, own] = [ctx.trials.filter((x) => x.auto), ctx.trials.filter((x) => !x.auto)].map((of) => of.map((x) => x.id));
  const [aside, deleted] = await Promise.all([
    auto.length ? db.from("trial_reels").update({ status: "skipped", claimed_at: null }).in("id", auto).in("status", ["planned", "failed"]).select("id") : null,
    own.length ? db.from("trial_reels").delete().in("id", own).in("status", ["planned", "failed"]).select("id") : null,
  ]);
  if (!(aside?.data?.length || deleted?.data?.length)) return fail(t(GONE));
  // The page of a video whose last trial is gone goes with it.
  const { video_id, account_id } = ctx.trials[0];
  let left = db.from("trial_reels").select("id").eq("video_id", video_id).neq("status", "skipped").limit(1);
  left = account_id ? left.eq("account_id", account_id) : left.is("account_id", null);
  const { data: rest } = await left;
  redirect(rest?.length ? `/trials/${rest[0].id}` : "/trials");
}

// Shared with everyone in the Instagram app, as someone says here: Instagram has no way for an app
// to do it.
export async function shareTrial(formData: FormData) {
  const ctx = await trialsOf(formData);
  if (!ctx) return;
  await (await agencyDb())
    .from("trial_reels")
    .update({ shared_at: text(formData, "undo") ? null : new Date().toISOString() })
    .in("id", ctx.trials.map((x) => x.id))
    .eq("status", "posted");
  refresh();
}

// ---------------------------------------------------------------- the automatic mode, the accounts

export async function savePlan(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (viewer?.role !== "admin") return fail(t("Only a manager sets the automatic mode.", "Seul un gestionnaire règle le mode automatique."));
  const account = (await trialAccounts(viewer)).find((a) => a.id === text(formData, "accountId"));
  if (!account?.clientId) return fail(t("The automatic mode is for clients' accounts.", "Le mode automatique est pour les comptes des clients."));
  const active = text(formData, "active") === "1";
  if (active && account.state !== "ready") return fail(t("Connect this account for posting first.", "Connectez d'abord ce compte pour publier."));
  const days = [...new Set(formData.getAll("day").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  const time = text(formData, "time");
  if (!days.length) return fail(t("Pick at least one day.", "Choisissez au moins un jour."));
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail(t("Pick an hour.", "Choisissez une heure."));
  const db = await agencyDb();
  const graduation = text(formData, "graduation") === "auto" ? "auto" : "manual";
  const { error } = await db.from("trial_plans").upsert({ account_id: account.id, active, days, post_time: time, graduation, set_by: viewer.id }, { onConflict: "account_id" });
  if (error) return fail(t("It couldn't be saved. Try again.", "Enregistrement impossible. Réessayez."));
  // What it had planned follows the new days and hour (the ones whose hour stays keep their
  // caption); what someone took out stays out.
  const hours = new Set(active ? hoursOf({ days, post_time: time }, account.zone, Date.now()).map((h) => Date.parse(h)) : []);
  const { data: planned } = await db.from("trial_reels").select("id, post_at").eq("account_id", account.id).eq("auto", true).eq("status", "planned").is("container_id", null).gt("post_at", new Date().toISOString());
  const gone = (planned ?? []).filter((x) => !hours.has(Date.parse(x.post_at))).map((x) => x.id);
  if (gone.length) await db.from("trial_reels").delete().in("id", gone).eq("status", "planned");
  await db.from("trial_reels").update({ graduation }).eq("account_id", account.id).eq("auto", true).eq("status", "planned");
  if (active) await fillPlans(db, account.id);
  redirect(`/trials?account=${account.id}`);
}

// An account a sign-in brought, used from now on (Analytics reads its numbers too).
export async function turnOnAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (viewer?.role !== "admin") return fail(t("Only a manager connects accounts.", "Seul un gestionnaire connecte les comptes."));
  const account = (await trialAccounts(viewer, true)).find((a) => a.id === text(formData, "accountId"));
  if (!account) return fail(t("Account not found.", "Compte introuvable."));
  await (await agencyDb()).from("analytics_accounts").update({ active: true }).eq("id", account.id);
  refresh();
  return done();
}
