"use server";

import { refresh } from "next/cache";
import { schedulePush } from "@/lib/google-calendar";
import { requireRole } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { notConnected } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { asPlan, type PlanIdea } from "@/lib/agent-types";
import { answeredCount, readAnswers } from "@/lib/questionnaire";
import { MAX_PLAN } from "@/lib/production-steps";
import { queueRuns, startProduction, startWorkers } from "@/lib/production";
import { approveInClientsPlace } from "@/lib/scripts";
import { deliver } from "@/lib/notify";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";

// The client's Production page: each step of making the month's videos is one click, and the
// agents do the work in the background (@/lib/production).

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// The French count: singular for 0 and 1.
const fr = (n: number, one: string, many: string) => `${n} ${n <= 1 ? one : many}`;

// The client, if the signed-in studio member may work on it (RLS).
async function visibleClient(clientId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return null;
  const { data } = await (await createClient()).from("clients").select("id, name").eq("id", clientId).maybeSingle();
  return data;
}

// Runs of an agent already waiting or at work for this client (or these videos).
async function openRuns(clientId: string, agent: "strategist" | "planner" | "scriptwriter") {
  const { data } = await (await agencyDb()).from("agent_runs").select("id, video_id").eq("client_id", clientId).eq("agent", agent).in("status", ["queued", "running"]);
  return data ?? [];
}

// ---------------------------------------------------------------- 1. strategy and research

export async function startProductionNow(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const { data: form } = await (await agencyDb()).from("brand_questionnaires").select("answers").eq("client_id", client.id).maybeSingle();
  if (answeredCount(readAnswers(form?.answers)) < 4) return fail(t("The questionnaire needs at least 4 answers first, from the client at onboarding or from you on Brand & strategy.", "Le questionnaire a d'abord besoin d'au moins 4 réponses, du client à l'accueil ou de vous dans Marque et stratégie."));
  if (!(await startProduction(client.id, viewer.id))) return fail(t("The brand strategist is already at work.", "Le stratège de marque est déjà au travail."));
  refresh();
  return done(t("The brand strategist is at work. The trend research starts as soon as the strategy is ready.", "Le stratège de marque est au travail. La recherche de tendances démarre dès que la stratégie est prête."));
}

// ---------------------------------------------------------------- 2. the month's plan

export async function planMonth(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const count = Math.round(Number(text(formData, "count")));
  if (!(count >= 1 && count <= MAX_PLAN)) return fail(t(`Plan between 1 and ${MAX_PLAN} videos.`, `Planifiez entre 1 et ${MAX_PLAN} vidéos.`));
  const { data: strategy } = await (await agencyDb()).from("brand_strategies").select("client_id").eq("client_id", client.id).maybeSingle();
  if (!strategy) return fail(t("Run the brand strategist first: the plan builds on the strategy.", "Lancez d'abord le stratège de marque : le plan part de la stratégie."));
  if ((await openRuns(client.id, "planner")).length) return fail(t("The content planner is already planning.", "Le planificateur de contenu planifie déjà."));

  await queueRuns([{ agent: "planner", client_id: client.id, input: { count }, requested_by: viewer.id }]);
  await startWorkers(1);
  refresh();
  return done(t(`The content planner is planning ${plural(count, "video")} (about a minute).`, `Le planificateur de contenu planifie ${fr(count, "vidéo", "vidéos")} (environ une minute).`));
}

// The ideas the studio keeps become videos, each with its brief; their scripts start right away
// unless asked not to.
export async function createPlannedVideos(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const runId = text(formData, "runId");
  const admin = await agencyDb();
  const { data: run } = await admin.from("agent_runs").select("id, client_id, agent, status, output").eq("id", runId).maybeSingle();
  if (!run || run.agent !== "planner" || run.status !== "done") return fail(t("Plan not found.", "Plan introuvable."));
  const client = await visibleClient(run.client_id);
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const plan = asPlan(run.output);
  if (!plan) return fail(t("Plan not found.", "Plan introuvable."));

  const picked = new Set(formData.getAll("idea").map((v) => Number(v)));
  const ideas = plan.ideas.map((idea, i) => ({ idea, i })).filter(({ idea, i }) => picked.has(i) && !idea.video_id);
  if (!ideas.length) return fail(t("Pick at least one idea.", "Choisissez au moins une idée."));
  const editorId = optionalText(formData, "editorId");
  const videographerId = optionalText(formData, "videographerId");
  const dueOn = optionalText(formData, "dueOn");
  const writeNow = formData.get("writeScripts") === "on";
  if (writeNow && !claudeConfigured()) return fail(notConnected(await getBrand()));

  const brief = (idea: PlanIdea) =>
    [idea.brief, `Hook: ${idea.hook}`, `Pillar: ${idea.pillar} · Goal: ${idea.goal}`, `About ${Math.round(idea.length_seconds)} seconds.`, idea.why && `Why it should work: ${idea.why}`].filter(Boolean).join("\n\n");
  const { data: created, error } = await admin
    .from("videos")
    .insert(
      ideas.map(({ idea }) => ({
        client_id: client.id,
        title: idea.title.slice(0, 160),
        format: idea.format,
        aspect: "9:16",
        brief: brief(idea),
        editor_id: editorId,
        videographer_id: videographerId,
        due_on: dueOn,
        created_by: viewer.id,
      })),
    )
    .select("id, title");
  if (error || !created?.length) return fail(t("Couldn't create the videos.", "Impossible de créer les vidéos."));
  await admin.from("scripts").insert(created.map((v) => ({ video_id: v.id })));

  // The plan remembers which idea became which video.
  const byTitle = new Map(created.map((v) => [v.title, v.id]));
  const ideasOut = plan.ideas.map((idea, i) => (picked.has(i) && !idea.video_id ? { ...idea, video_id: byTitle.get(idea.title.slice(0, 160)) ?? null } : idea));
  await admin.from("agent_runs").update({ output: { ...plan, ideas: ideasOut } as unknown as Json }).eq("id", run.id);

  if (editorId && editorId !== viewer.id) {
    await deliver([
      {
        user_id: editorId,
        client_id: client.id,
        kind: "production",
        title: l(`${client.name}: ${plural(created.length, "new video")} for you`, `${client.name} : ${fr(created.length, "nouvelle vidéo", "nouvelles vidéos")} pour vous`),
        body: created.map((v) => v.title).join(" · "),
      },
    ]);
  }
  if (writeNow) {
    await queueRuns(created.map((v) => ({ agent: "scriptwriter" as const, client_id: client.id, video_id: v.id, requested_by: viewer.id })));
    await startWorkers(Math.min(3, created.length));
  }
  refresh();
  const made = t(`${plural(created.length, "video")} created.`, `${fr(created.length, "vidéo créée", "vidéos créées")}.`);
  return done(writeNow ? `${made} ${t("The scriptwriter is writing their scripts.", "Le scénariste écrit leurs scripts.")}` : made);
}

// ---------------------------------------------------------------- 3. scripts

// The scriptwriter writes the scripts of the client's videos that have a brief and no script
// yet; with `revise`, it makes the changes the client asked for instead.
export async function writeScripts(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const revise = text(formData, "mode") === "revise";

  const supabase = await createClient();
  const { data: videos } = await supabase.from("videos").select("id, brief, status, scripts(body, status)").eq("client_id", client.id).eq("internal", false).in("status", ["script", "shoot"]);
  const busy = new Set((await openRuns(client.id, "scriptwriter")).map((r) => r.video_id));
  const todo = (videos ?? []).filter((v) => {
    if (busy.has(v.id)) return false;
    const s = v.scripts;
    return revise ? s?.status === "changes_requested" : !!v.brief?.trim() && !s?.body.trim() && s?.status !== "approved";
  });
  if (!todo.length)
    return fail(
      revise
        ? t("No script is waiting for changes.", "Aucun script n'attend de modifications.")
        : busy.size
          ? t("The scriptwriter is already on them.", "Le scénariste s'en occupe déjà.")
          : t("Every video with a brief has its script. Add a video or a brief first.", "Chaque vidéo avec un brief a son script. Ajoutez d'abord une vidéo ou un brief."),
    );

  await queueRuns(todo.map((v) => ({ agent: "scriptwriter" as const, client_id: client.id, video_id: v.id, input: revise ? { mode: "revise" } : {}, requested_by: viewer.id })));
  await startWorkers(Math.min(3, todo.length));
  refresh();
  return done(
    revise
      ? t(`The scriptwriter is making the client's changes on ${plural(todo.length, "script")}.`, `Le scénariste apporte les modifications du client à ${fr(todo.length, "script", "scripts")}.`)
      : t(`The scriptwriter is writing ${plural(todo.length, "script")}. They appear here as they're ready.`, `Le scénariste écrit ${fr(todo.length, "script", "scripts")}. Ils apparaissent ici dès qu'ils sont prêts.`),
  );
}

// Every finished draft goes to the client at once, with one message.
export async function sendScripts(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const supabase = await createClient();
  const { data: videos } = await supabase.from("videos").select("id, title, scripts(body, status)").eq("client_id", client.id).eq("internal", false);
  const busy = new Set((await openRuns(client.id, "scriptwriter")).map((r) => r.video_id));
  const ready = (videos ?? []).filter((v) => v.scripts?.status === "draft" && v.scripts.body.trim() && !busy.has(v.id));
  if (!ready.length) return fail(t("No finished script is waiting to be sent.", "Aucun script terminé n'attend d'être envoyé."));

  const admin = await agencyDb();
  const { error } = await admin.from("scripts").update({ status: "client_review", client_note: null }).in("video_id", ready.map((v) => v.id)).eq("status", "draft");
  if (error) return fail(t("Couldn't send the scripts.", "Impossible d'envoyer les scripts."));
  const { data: people } = await admin.from("profiles").select("id").eq("client_id", client.id).eq("role", "client");
  const others = (people ?? []).filter((p) => p.id !== viewer.id);
  if (others.length) {
    await deliver(
      others.map((p) => ({
        user_id: p.id,
        client_id: client.id,
        // One script opens it; several open the list.
        video_id: ready.length === 1 ? ready[0].id : null,
        kind: "script_ready",
        title: ready.length === 1 ? l(`Script ready for your approval: ${ready[0].title}`, `Script à approuver : ${ready[0].title}`) : l(`${ready.length} scripts are ready for your approval`, `${ready.length} scripts à approuver`),
        body: ready.length > 1 ? ready.map((v) => v.title).join(" · ") : null,
      })),
    );
  }
  refresh();
  return done(t(`${plural(ready.length, "script")} sent to the client for approval.`, `${fr(ready.length, "script envoyé", "scripts envoyés")} au client pour approbation.`));
}

// The studio manager approves every finished script in the client's place, skipping their review
// (a client with no login, or one who said yes another way).
export async function approveScriptsForClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const { data: videos } = await (await createClient()).from("videos").select("id").eq("client_id", client.id).eq("internal", false);
  const approved = await approveInClientsPlace((videos ?? []).map((v) => v.id), viewer.id).catch(() => null);
  if (approved === null) return fail(t("Couldn't approve the scripts.", "Impossible d'approuver les scripts."));
  if (!approved.length) return fail(t("No finished script is waiting for approval.", "Aucun script terminé n'attend d'approbation."));
  refresh();
  return done(t(`${plural(approved.length, "script")} approved without the client. Next, the shoot.`, `${fr(approved.length, "script approuvé", "scripts approuvés")} sans le client. Ensuite, le tournage.`));
}

// ---------------------------------------------------------------- 4. shoots

// One shoot day for several videos: each gets its shoot, and the videographer gets one message.
export async function scheduleShootDay(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const client = await visibleClient(text(formData, "clientId"));
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const ids = [...new Set(formData.getAll("video").map(String))];
  if (!ids.length) return fail(t("Pick the videos to shoot.", "Choisissez les vidéos à tourner."));
  const startsAt = text(formData, "startsAt");
  const endsAt = optionalText(formData, "endsAt");
  if (!startsAt) return fail(t("Pick when the shoot starts.", "Choisissez le début du tournage."));
  // datetime-local has no zone; the browser sends its offset so we store the right instant.
  const tz = Number(text(formData, "tzOffset") || "0");
  const toIso = (local: string) => new Date(Date.parse(local + "Z") + tz * 60_000).toISOString();
  const starts = toIso(startsAt);
  const ends = endsAt ? toIso(endsAt) : null;
  if (Number.isNaN(Date.parse(starts))) return fail(t("Pick when the shoot starts.", "Choisissez le début du tournage."));
  if (ends && ends <= starts) return fail(t("The shoot has to end after it starts.", "Le tournage doit finir après son début."));

  const supabase = await createClient();
  const { data: videos } = await supabase.from("videos").select("id, title, videographer_id").eq("client_id", client.id).in("id", ids);
  if (!videos?.length) return fail(t("Pick the videos to shoot.", "Choisissez les vidéos à tourner."));
  // Only the studio manager assigns people; an editor schedules for the videographer on the video.
  const chosen = viewer.role === "admin" ? optionalText(formData, "videographerId") : null;
  const missing = videos.filter((v) => !v.videographer_id && !chosen);
  if (missing.length)
    return fail(
      viewer.role === "admin"
        ? t("Pick the videographer.", "Choisissez le vidéaste.")
        : t(`Ask the studio manager to assign a videographer to ${missing.map((v) => v.title).join(", ")}.`, `Demandez au gestionnaire du studio d'assigner un vidéaste à ${missing.map((v) => v.title).join(", ")}.`),
    );

  const admin = await agencyDb();
  if (chosen) {
    const { data: who } = await admin.from("profiles").select("id").eq("id", chosen).eq("role", "videographer").maybeSingle();
    if (!who) return fail(t("Pick the videographer.", "Choisissez le vidéaste."));
    await admin.from("videos").update({ videographer_id: chosen }).in("id", videos.map((v) => v.id));
  }
  const location = optionalText(formData, "location");
  const needs = optionalText(formData, "needs");
  const { error } = await supabase.from("shoots").insert(videos.map((v) => ({ video_id: v.id, starts_at: starts, ends_at: ends, location, needs })));
  if (error) return fail(t("Couldn't schedule the shoot.", "Impossible de planifier le tournage."));
  schedulePush(viewer.agencyId);

  const crew = new Map<string, string[]>();
  for (const v of videos) {
    const who = chosen ?? v.videographer_id!;
    crew.set(who, [...(crew.get(who) ?? []), v.title]);
  }
  // The wall-clock time as it was picked, for the message.
  const when = (locale: string) => new Date(startsAt + "Z").toLocaleString(locale, { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  await deliver(
    [...crew].filter(([id]) => id !== viewer.id).map(([user_id, titles]) => ({
      user_id,
      client_id: client.id,
      video_id: titles.length === 1 ? videos.find((v) => v.title === titles[0])!.id : null,
      kind: "shoot_scheduled",
      title: l(`Shoot for ${client.name}: ${when("en-CA")}`, `Tournage pour ${client.name} : ${when("fr-CA")}`),
      body: l(`${plural(titles.length, "video")}: ${titles.join(" · ")}${location ? `. At ${location}.` : ""}`, `${fr(titles.length, "vidéo", "vidéos")} : ${titles.join(" · ")}${location ? `. Adresse : ${location}.` : ""}`),
    })),
  );
  refresh();
  return done(t(`Shoot scheduled for ${plural(videos.length, "video")}. The videographer has the shoot plans.`, `Tournage planifié pour ${fr(videos.length, "vidéo", "vidéos")}. Le vidéaste a les plans de tournage.`));
}
