"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { siteOrigin } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { checkGoogleApp, checkMetaApp, removeApp, saveGoogleApp, saveMetaApp } from "@/lib/analytics/apps";
import { loadBoard } from "@/lib/analytics/board";
import { canManage, resolveScope, saveConnection, syncSoon } from "@/lib/analytics/connect";
import { sampleAccounts } from "@/lib/analytics/sample";
import { removePictures } from "@/lib/analytics/pictures";
import { syncScope } from "@/lib/analytics/sync";
import { addDays, clock, instantAt, today, validZone, weekdayName, weekdayOf } from "@/lib/analytics/time";
import { KIND, POST_KIND } from "@/lib/analytics/types";
import { getT } from "@/lib/i18n-server";

// The Analytics app's changes: which pages are read, a reading on demand, removing a sign-in,
// the example numbers, and the week's plan sent to the calendar.

const UUID = /^[0-9a-f-]{36}$/i;

async function scopeOf(formData: FormData, manage: boolean) {
  const viewer = await getViewer();
  const scope = await resolveScope(viewer, text(formData, "for"));
  if (!scope || (manage && !canManage(viewer, scope))) return null;
  return { viewer, scope };
}

const inScope = <T extends { eq: (c: string, v: string) => T; is: (c: string, v: null) => T }>(q: T, clientId: string | null) => (clientId ? q.eq("client_id", clientId) : q.is("client_id", null));

// Which of the pages found are shown and read each day, and the time zone they are read in.
export async function savePages(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, true);
  if (!ctx) return fail(t("You can't change these pages.", "Vous ne pouvez pas modifier ces pages."));
  const db = await agencyDb();
  const { data: accounts } = await inScope(db.from("analytics_accounts").select("id, active"), ctx.scope.clientId);
  const on = new Set(formData.getAll("page").filter((v): v is string => typeof v === "string" && UUID.test(v)));
  const turnOn = (accounts ?? []).filter((a) => !a.active && on.has(a.id)).map((a) => a.id);
  const turnOff = (accounts ?? []).filter((a) => a.active && !on.has(a.id)).map((a) => a.id);
  if (turnOn.length) await db.from("analytics_accounts").update({ active: true }).in("id", turnOn);
  if (turnOff.length) await db.from("analytics_accounts").update({ active: false }).in("id", turnOff);
  const zone = text(formData, "zone");
  if (zone && validZone(zone) === zone) await inScope(db.from("analytics_accounts").update({ timezone: zone }).neq("kind", "website"), ctx.scope.clientId);
  if (turnOn.length) syncSoon(await siteOrigin(), ctx.viewer.agencyId, ctx.scope.clientId);
  refresh();
  return done(turnOn.length ? t("Saved. Numbers arrive in about a minute.", "Enregistré. Les chiffres arrivent dans une minute environ.") : t("Saved.", "Enregistré."));
}

// Read the numbers again now. Pages read in the last ten minutes are left alone.
export async function refreshNumbers(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, false);
  if (!ctx) return fail(t("You can't refresh these pages.", "Vous ne pouvez pas actualiser ces pages."));
  syncSoon(await siteOrigin(), ctx.viewer.agencyId, ctx.scope.clientId, 10 * 60_000);
  refresh();
  return done(t("Updating: about a minute.", "Mise à jour : environ une minute."));
}

// Remove a sign-in, its pages and every number read through it.
export async function disconnect(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, true);
  const id = text(formData, "connection");
  if (!ctx || !UUID.test(id)) return fail(t("You can't remove this.", "Vous ne pouvez pas retirer ceci."));
  const db = await agencyDb();
  const { data: pages } = await inScope(db.from("analytics_accounts").select("id").eq("connection_id", id), ctx.scope.clientId);
  const { error, count } = await inScope(db.from("analytics_connections").delete({ count: "exact" }).eq("id", id), ctx.scope.clientId);
  if (error || !count) return fail(t("Couldn't remove it. Try again.", "Impossible de le retirer. Réessayez."));
  await removePictures(db, ctx.viewer.agencyId, (pages ?? []).map((p) => p.id));
  refresh();
  return done(t("Removed.", "Retiré."));
}

// The studio's own keys (a Meta app, a Google client), pasted in the Set up guide. They are
// checked with Meta or Google before they are kept. Studio managers only.
export async function saveKeys(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await getViewer();
  if (viewer.role !== "admin") return fail(t("Only a studio manager can add the keys.", "Seul un gestionnaire du studio peut ajouter les clés."));
  const provider = text(formData, "provider");
  const id = text(formData, "id").replace(/\s+/g, "");
  const secret = text(formData, "secret").replace(/\s+/g, "");
  if (!id || !secret) return fail(t("Paste both values first.", "Collez d'abord les deux valeurs."));
  if (provider === "meta") {
    const wrong = await checkMetaApp(id, secret);
    if (wrong) return fail(t(wrong));
    await saveMetaApp(viewer.agencyId, { id, secret, config: text(formData, "config").replace(/\D/g, "") || null }, viewer.id);
  } else if (provider === "google") {
    const wrong = await checkGoogleApp(id, secret);
    if (wrong) return fail(t(wrong));
    await saveGoogleApp(viewer.agencyId, { id, secret }, viewer.id);
  } else return fail(t("Unknown keys.", "Clés inconnues."));
  refresh();
  return done(t("Saved. The keys work.", "Enregistré. Les clés fonctionnent."));
}

export async function removeKeys(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await getViewer();
  const provider = text(formData, "provider");
  if (viewer.role !== "admin" || (provider !== "meta" && provider !== "google")) return fail(t("Only a studio manager can remove the keys.", "Seul un gestionnaire du studio peut retirer les clés."));
  await removeApp(viewer.agencyId, provider, viewer.id);
  refresh();
  return done(t("Keys removed.", "Clés retirées."));
}

// Example numbers, to see the app filled in before any real page is connected. Studio managers.
export async function addSample(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, true);
  if (!ctx || ctx.viewer.role !== "admin") return fail(t("Only a studio manager can add the example.", "Seul un gestionnaire du studio peut ajouter l'exemple."));
  const db = await agencyDb();
  const name = ctx.scope.name ?? (await getBrand()).studio;
  const zone = validZone(text(formData, "zone"));
  await saveConnection(db, ctx.scope, "sample", { externalId: "example", label: "Example numbers", keys: {}, scopes: [] }, sampleAccounts(name), ctx.viewer.id, zone);
  // Every example page is shown, whatever was found before.
  const { data: connection } = await inScope(db.from("analytics_connections").select("id").eq("provider", "sample"), ctx.scope.clientId).maybeSingle();
  if (connection) await db.from("analytics_accounts").update({ active: true, timezone: zone }).eq("connection_id", connection.id);
  await syncScope(ctx.viewer.agencyId, ctx.scope.clientId);
  refresh();
  return done(t("The example is in.", "L'exemple est en place."));
}

export async function removeSample(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, true);
  if (!ctx) return fail(t("You can't remove the example.", "Vous ne pouvez pas retirer l'exemple."));
  const db = await agencyDb();
  await inScope(db.from("analytics_connections").delete().eq("provider", "sample"), ctx.scope.clientId);
  refresh();
  return done(t("The example is gone.", "L'exemple est retiré."));
}

// The week's posts, as events in the person's calendar (shared with the client when the plan is
// a client's): the next seven days, starting tomorrow. Posts already there aren't added twice.
// Written in the person's language, like the plan they just read.
export async function planToCalendar(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const ctx = await scopeOf(formData, false);
  if (!ctx) return fail(t("You can't use this plan.", "Vous ne pouvez pas utiliser ce plan."));
  const board = await loadBoard(ctx.scope, t.lang);
  const slots = board.advice.plan.slots;
  if (!slots.length) return fail(t("There's no plan yet: connect a page first.", "Pas encore de plan : connectez d'abord une page."));
  const start = addDays(today(board.zone), 1);
  const rows = slots.map((slot) => {
    const day = Array.from({ length: 7 }, (_, i) => addDays(start, i)).find((d) => weekdayOf(d) === slot.weekday)!;
    const starts = instantAt(day, slot.hour, slot.minute, board.zone);
    const where = [slot.page, ...slot.also.map((o) => o.page)].map((k) => t(KIND[k].name)).join(", ");
    const format = t(POST_KIND[slot.format].one).toLowerCase();
    const at = `${weekdayName(slot.weekday, t.lang)} ${clock(slot.hour, slot.minute, t.lang)}`;
    return {
      title: t(`Post a ${format} on ${where}`, `À publier : ${format} sur ${where}`).slice(0, 200),
      description: t(`${slot.idea}\n\nWhy then: ${slot.why}.\n(${at}, from your plan in Analytics.)`, `${slot.idea}\n\nPourquoi à ce moment : ${slot.why}.\n(${at}, d'après votre plan dans Statistiques.)`).slice(0, 4000),
      starts_at: starts,
      ends_at: new Date(Date.parse(starts) + 30 * 60_000).toISOString(),
      all_day: false,
      color: "gold",
      client_id: ctx.scope.clientId,
      owner_id: ctx.viewer.id,
    };
  });
  // Written as the person: the calendar's own rules decide what they may add.
  const supabase = await createClient();
  const { data: existing } = await supabase.from("calendar_events").select("title, starts_at").eq("owner_id", ctx.viewer.id).gte("starts_at", rows.map((r) => r.starts_at).sort()[0]);
  const have = new Set((existing ?? []).map((e) => `${e.title}|${new Date(e.starts_at).toISOString()}`));
  const fresh = rows.filter((r) => !have.has(`${r.title}|${r.starts_at}`));
  if (!fresh.length) return done(t("This week's posts are already in your calendar.", "Les publications de la semaine sont déjà dans votre calendrier."));
  const { error } = await supabase.from("calendar_events").insert(fresh);
  if (error) return fail(t("Couldn't add the posts to your calendar. Try again.", "Impossible d'ajouter les publications à votre calendrier. Réessayez."));
  return done(t(`${fresh.length} post${fresh.length === 1 ? "" : "s"} added to your calendar, from tomorrow.`, `${fresh.length} ${fresh.length <= 1 ? "publication ajoutée" : "publications ajoutées"} à votre calendrier, à partir de demain.`));
}
