"use server";

import { refresh } from "next/cache";
import { getViewer, requireRole } from "@/lib/auth";
import { clientVideo, visibleVideo, visibleVersion } from "@/lib/access";
import { notify } from "@/lib/notify";
import { objectExists } from "@/lib/storage";
import { DriveError, driveConfigured, parseDriveLink, resolveDriveVideos } from "@/lib/drive";
import { claudeConfigured } from "@/lib/claude";
import { notConnected } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { adaptScript, describeDesigns } from "@/lib/agents";
import { templateById } from "@/lib/design-templates";
import { approvalAfter, approveInClientsPlace, designChoices, direct, isDesigned, keepCurrent, record, reviseWithScriptwriter, sameText, sameVersion, withTicks, writeScript, type CurrentScript, type Version } from "@/lib/scripts";
import { asFindings } from "@/lib/agent-types";
import { clientMemory } from "@/lib/memory";
import { motionLibrary } from "@/lib/motion-prompts";
import { describeReferences, loadReferences } from "@/lib/references";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { formatTimecode, parseShotList, videoStatusIndex, type VideoStatus } from "@/lib/workflow";
import { parseTypography } from "@/lib/typography";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";

// Moves a video forward, never backwards (e.g. a late footage upload doesn't undo "editing").
async function advance(videoId: string, to: VideoStatus) {
  const admin = await agencyDb();
  const { data } = await admin.from("videos").select("status").eq("id", videoId).single();
  if (data && videoStatusIndex(data.status) < videoStatusIndex(to)) {
    await admin.from("videos").update({ status: to }).eq("id", videoId);
  }
}

const setStatus = async (videoId: string, status: VideoStatus) =>
  (await agencyDb()).from("videos").update({ status }).eq("id", videoId);

export async function saveDesignTemplates(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  if (!(await visibleVideo(videoId))) return fail(t("Video not found.", "Vidéo introuvable."));
  const ids = [...new Set(formData.getAll("templates").map(String))].filter((id) => templateById(id) || /^prompt:[0-9a-f-]{36}$/i.test(id)).slice(0, 6);
  const { error } = await (await createClient()).from("scripts").upsert({ video_id: videoId, design_templates: ids });
  if (error) return fail(t("Couldn't save the templates.", "Impossible d'enregistrer les modèles."));
  refresh();
  return done(
    ids.length
      ? t(
          `${ids.length} template${ids.length > 1 ? "s" : ""} chosen: the motion director follows ${ids.length > 1 ? "them" : "it"}.`,
          `${ids.length} modèle${ids.length > 1 ? "s" : ""} choisi${ids.length > 1 ? "s" : ""} : le directeur motion ${ids.length > 1 ? "les" : "le"} suit.`,
        )
      : t("No template chosen: the motion director picks.", "Aucun modèle choisi : le directeur motion choisit."),
  );
}

export async function directMotion(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const videoId = text(formData, "videoId");
  const video = await clientVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const supabase = await createClient();
  const admin = await agencyDb();
  const [{ data: client }, { data: kit }, { data: script }, { data: strategy }, { data: report }, memory, motion, references] = await Promise.all([
    supabase.from("clients").select("name").eq("id", video.client_id).single(),
    supabase.from("brand_kits").select("style_rules").eq("client_id", video.client_id).maybeSingle(),
    supabase.from("scripts").select("*").eq("video_id", videoId).maybeSingle(),
    admin.from("brand_strategies").select("niche, business, audience, needs, pillars, charte").eq("client_id", video.client_id).maybeSingle(),
    admin.from("trend_reports").select("findings").eq("client_id", video.client_id).eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
    clientMemory(video.client_id, { except: videoId }),
    motionLibrary([video.title, video.brief].filter(Boolean).join(" ")),
    loadReferences(video.client_id, videoId),
  ]);
  if (!script || (!script.body.trim() && !script.edit_prompt?.trim())) return fail(t("Write the script first: the motion director designs from it.", "Écrivez d'abord le script : le directeur motion part de celui-ci."));

  let brief;
  try {
    brief = await direct(videoId, {
      clientName: client?.name ?? "Client",
      title: video.title,
      format: video.format.replace("_", " "),
      aspect: video.aspect,
      brief: video.brief,
      script: script.body,
      shots: parseShotList(script.shot_list).map((s) => s.text),
      editPrompt: script.edit_prompt,
      chosen: await designChoices(script.design_templates, supabase),
      strategy,
      findings: asFindings(report?.findings),
      styleRules: kit?.style_rules ?? null,
      memory: memory.text,
      motion: motion.text,
      references: describeReferences(references, "motion"),
    }, supabase);
  } catch (e) {
    return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The motion director couldn't finish.", "Le directeur motion n'a pas pu terminer."));
  }
  refresh();
  const n = brief.scenes.length;
  return done(
    t(
      `The motion director designed ${n} scene${n > 1 ? "s" : ""}. The engine's motion designer builds them in the edit.`,
      `Le directeur motion a conçu ${n} scène${n > 1 ? "s" : ""}. Le moteur de montage les construit pendant le montage.`,
    ),
  );
}

// ---------------------------------------------------------------- script

export async function saveScript(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  if (!(await visibleVideo(videoId))) return fail(t("Video not found.", "Vidéo introuvable."));

  const shots = text(formData, "shots")
    .split("\n")
    .map((s) => s.replace(/^\s*[-*•\d.)]+\s*/, "").trim())
    .filter(Boolean);

  const supabase = await createClient();
  const { data: current } = await supabase.from("scripts").select("*").eq("video_id", videoId).maybeSingle();
  if (current?.status === "approved") return fail(t("This script is approved. It can't be edited.", "Ce script est approuvé. Il ne peut plus être modifié."));

  const version: Version = {
    body: text(formData, "body"),
    shot_list: withTicks(shots, current?.shot_list),
    shoot_plan: current?.shoot_plan ?? null,
    edit_prompt: optionalText(formData, "editPrompt"),
    // The beats stay only while the text is still theirs; a hand edit makes the text the script.
    beats: current && sameText(current.body, text(formData, "body")) ? current.beats : null,
  };
  const { error } = await supabase.from("scripts").upsert({
    video_id: videoId,
    body: version.body,
    shot_list: version.shot_list,
    edit_prompt: version.edit_prompt,
    beats: version.beats,
    // Editing a script the client asked to change puts it back in draft.
    status: "draft",
  });
  if (error) return fail(t("Couldn't save the script.", "Impossible d'enregistrer le script."));
  if (current ? !sameVersion(current, version) : version.body || version.edit_prompt) await recordHandEdit(videoId, viewer.id, current, version);
  refresh();
  return done(t("Script saved.", "Script enregistré."));
}

// Saves by the same person a few minutes apart are one version, not a version per click.
async function recordHandEdit(videoId: string, by: string, before: CurrentScript | null, version: Version) {
  await keepCurrent(before);
  const admin = await agencyDb();
  const { data: last } = await admin
    .from("script_revisions")
    .select("id, kind, created_by, created_at")
    .eq("video_id", videoId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last?.kind === "edited" && last.created_by === by && Date.now() - Date.parse(last.created_at) < 15 * 60_000) {
    await admin.from("script_revisions").update({ ...version, created_at: new Date().toISOString() }).eq("id", last.id);
  } else {
    await record(videoId, "edited", by, { version });
  }
}

// The scriptwriter: the brand strategy, the latest trend research and the brief become the
// script, the videographer's shoot plan and the edit prompt (@/lib/scripts writeScript).
export async function draftScriptWithClaude(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const videoId = text(formData, "videoId");
  if (!(await visibleVideo(videoId))) return fail(t("Video not found.", "Vidéo introuvable."));

  let made;
  try {
    made = await writeScript(videoId, { by: viewer.id, notes: text(formData, "notes"), db: await createClient() });
  } catch (e) {
    return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The scriptwriter couldn't draft the script.", "Le scénariste n'a pas pu écrire le script."));
  }
  refresh();
  const designed =
    made.design === "done"
      ? t(" The motion director designed the scenes.", " Le directeur motion a conçu les scènes.")
      : made.design === "failed"
        ? t(" The motion director couldn't design it: press Design the motion.", " Le directeur motion n'a pas pu le concevoir : appuyez sur « Concevoir le motion design ».")
        : "";
  const r = made.remembered;
  const remembered = r ? t(` It remembered the client's ${r} other video${r > 1 ? "s" : ""}.`, ` Il a tenu compte de ${r > 1 ? `${r} autres vidéos` : "1 autre vidéo"} du client.`) : "";
  return done(
    made.hasStrategy
      ? t(`Script, shoot plan and edit prompt are ready.${designed}${remembered} Review them before sending to the client.`, `Le script, le plan de tournage et le prompt de montage sont prêts.${designed}${remembered} Relisez-les avant de les envoyer au client.`)
      : t(`Script ready.${designed}${remembered} Run the brand strategist on the client page for sharper scripts.`, `Script prêt.${designed}${remembered} Lancez le stratège de marque sur la page du client pour des scripts plus précis.`),
  );
}

// The studio asks the scriptwriter for changes on what it delivered, like notes in a
// writers' room. Each round is a new version in the thread, so it can be undone.
export async function reviseScriptWithClaude(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!claudeConfigured()) return fail(notConnected(await getBrand()));
  const videoId = text(formData, "videoId");
  if (!(await visibleVideo(videoId))) return fail(t("Video not found.", "Vidéo introuvable."));

  let made;
  try {
    made = await reviseWithScriptwriter(videoId, { by: viewer.id, asked: text(formData, "request"), useClientNote: formData.get("useClientNote") === "1", db: await createClient() });
  } catch (e) {
    return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The scriptwriter couldn't make the changes.", "Le scénariste n'a pas pu faire les modifications."));
  }
  refresh();
  const designed =
    made.design === "done"
      ? t(" The motion director updated the design.", " Le directeur motion a mis à jour la conception.")
      : made.design === "failed"
        ? t(" The design couldn't follow: press Design the motion.", " La conception n'a pas pu suivre : appuyez sur « Concevoir le motion design ».")
        : "";
  return done(
    made.backToClient
      ? t(`Done. The script itself changed, so it needs the client's approval again.${designed}`, `Terminé. Le texte du script a changé : il doit être approuvé de nouveau par le client.${designed}`)
      : t(`Done. The changes are saved.${designed}`, `Terminé. Les modifications sont enregistrées.${designed}`),
  );
}

export async function restoreScriptRevision(formData: FormData) {
  const viewer = await requireRole("admin", "editor");
  const admin = await agencyDb();
  const { data: earlier } = await admin
    .from("script_revisions")
    .select("id, video_id, body, shot_list, shoot_plan, edit_prompt, beats")
    .eq("id", text(formData, "revisionId"))
    .neq("kind", "client")
    .maybeSingle();
  if (!earlier || earlier.body === null || !(await visibleVideo(earlier.video_id))) return;
  const supabase = await createClient();
  const { data: script } = await supabase.from("scripts").select("*").eq("video_id", earlier.video_id).maybeSingle();
  if (!script) return;

  await keepCurrent(script);
  const version: Version = {
    body: earlier.body,
    shot_list: withTicks(parseShotList(earlier.shot_list).map((s) => s.text), script.shot_list),
    shoot_plan: earlier.shoot_plan,
    edit_prompt: earlier.edit_prompt,
    beats: earlier.beats,
  };
  const { error } = await supabase
    .from("scripts")
    .update({ ...version, ...(await approvalAfter(script, version.body, viewer.id)) })
    .eq("video_id", earlier.video_id);
  if (error) return;
  await record(earlier.video_id, "restored", viewer.id, { version, restoredFrom: earlier.id });
  refresh();
}

// Fast track: the studio already has the script (and often the footage). Keep the
// script as it is, let the scriptwriter brief the engine from it, skip the client's
// approval if asked, and start the edit right away when the footage is in.
export async function fastTrackScript(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await clientVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  const body = text(formData, "script");
  if (!body) return fail(t("Paste the script first.", "Collez d'abord le script."));
  const writePrompt = formData.get("writePrompt") === "on";
  const skipApproval = formData.get("skipApproval") === "on";
  const startEdit = formData.get("startEdit") === "on";
  if (writePrompt && !claudeConfigured()) return fail(notConnected(await getBrand()));

  const supabase = await createClient();
  const admin = await agencyDb();
  const [{ data: client }, { data: kit }, { data: current }, { data: strategy }, { data: report }, { count: footageCount }, { count: openJobs }] = await Promise.all([
    supabase.from("clients").select("name").eq("id", video.client_id).single(),
    supabase.from("brand_kits").select("style_rules, graphics").eq("client_id", video.client_id).maybeSingle(),
    supabase.from("scripts").select("*").eq("video_id", videoId).maybeSingle(),
    admin.from("brand_strategies").select("niche, business, audience, needs, pillars, charte").eq("client_id", video.client_id).maybeSingle(),
    admin.from("trend_reports").select("id, findings").eq("client_id", video.client_id).eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId),
    admin.from("edit_jobs").select("id", { count: "exact", head: true }).eq("video_id", videoId).in("status", ["queued", "running"]),
  ]);

  let editPrompt = optionalText(formData, "editPrompt") ?? current?.edit_prompt ?? null;
  let shots = current?.shot_list ?? [];
  const chosen = await designChoices(current?.design_templates, supabase);
  const references = writePrompt ? await loadReferences(video.client_id, videoId) : [];
  const brandInput = {
    clientName: client?.name ?? "Client",
    strategy,
    findings: asFindings(report?.findings),
    styleRules: kit?.style_rules ?? null,
    memory: writePrompt ? (await clientMemory(video.client_id, { except: videoId })).text : null,
    motion: writePrompt ? (await motionLibrary([video.title, video.brief, body].filter(Boolean).join(" "))).text : null,
  };
  if (writePrompt) {
    try {
      const adapted = await adaptScript({
        title: video.title,
        format: video.format.replace("_", " "),
        aspect: video.aspect,
        brief: video.brief,
        script: body,
        notes: optionalText(formData, "editPrompt") ?? undefined,
        designs: describeDesigns(chosen),
        references: describeReferences(references, "script"),
        ...brandInput,
      });
      editPrompt = adapted.edit_prompt;
      shots = adapted.shots.map((s) => ({ text: s }));
    } catch (e) {
      return fail(e instanceof Error ? friendlyError(e.message, t.lang) : t("The scriptwriter couldn't write the edit prompt.", "Le scénariste n'a pas pu écrire le prompt de montage."));
    }
  }

  await keepCurrent(current);
  const { error } = await supabase.from("scripts").upsert({
    video_id: videoId,
    body,
    shot_list: shots,
    edit_prompt: editPrompt,
    beats: null,
    trend_report_id: writePrompt ? report?.id ?? null : null,
    drafted_by_claude: false,
    status: skipApproval ? "approved" : "draft",
    approved_at: skipApproval ? new Date().toISOString() : null,
    approved_by: skipApproval ? viewer.id : null,
  });
  if (error) return fail(t("Couldn't save the script.", "Impossible d'enregistrer le script."));
  // With Claude on, the motion director designs the scenes before the edit starts.
  if (writePrompt && isDesigned(kit?.graphics, current?.design_templates)) {
    await direct(videoId, {
      ...brandInput,
      title: video.title,
      format: video.format.replace("_", " "),
      aspect: video.aspect,
      brief: video.brief,
      script: body,
      shots: parseShotList(shots).map((s) => s.text),
      editPrompt,
      chosen,
      references: describeReferences(references, "motion"),
    }, supabase).catch(() => null);
  }
  await record(videoId, "pasted", viewer.id, {
    request: writePrompt ? optionalText(formData, "editPrompt") : null,
    reply: writePrompt ? "I wrote the edit prompt and the shot list from your script." : null,
    version: { body, shot_list: shots, shoot_plan: current?.shoot_plan ?? null, edit_prompt: editPrompt, beats: null },
  });
  if (skipApproval) await advance(videoId, footageCount ? "footage_in" : "shoot");

  let started = false;
  if (startEdit && footageCount && !openJobs) {
    const { error: jobError } = await admin.from("edit_jobs").insert({ video_id: videoId, source: "launch", instructions: editPrompt, requested_by: viewer.id });
    if (jobError) return fail(t("The script is saved, but the edit couldn't start.", "Le script est enregistré, mais le montage n'a pas pu démarrer."));
    await admin.from("videos").update({ footage_complete_at: new Date().toISOString() }).eq("id", videoId);
    await advance(videoId, "editing");
    started = true;
  }
  refresh();
  if (started) return done(t("Script saved and the edit started with it.", "Script enregistré, le montage a démarré."));
  if (startEdit && !footageCount) return done(t("Script saved. Add the footage, then launch the edit.", "Script enregistré. Ajoutez les images, puis lancez le montage."));
  if (startEdit && openJobs) return done(t("Script saved. An edit is already running.", "Script enregistré. Un montage est déjà en cours."));
  return done(writePrompt ? t("Script saved and the edit prompt is ready.", "Script enregistré, le prompt de montage est prêt.") : t("Script saved.", "Script enregistré."));
}

export async function sendScriptToClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const { data: script } = await admin.from("scripts").select("body, status").eq("video_id", videoId).single();
  if (!script?.body.trim()) return fail(t("Write the script before sending it.", "Écrivez le script avant de l'envoyer."));
  if (script.status === "approved") return fail(t("Already approved.", "Déjà approuvé."));

  await admin.from("scripts").update({ status: "client_review", client_note: null }).eq("video_id", videoId);
  await notify(
    { videoId, clients: true, exclude: viewer.id },
    { kind: "script_ready", title: `Script ready for your approval: ${video.title}` },
  );
  refresh();
  return done(t("Sent to the client for approval.", "Envoyé au client pour approbation."));
}

// The studio manager skips the client's approval: for a client with no login, or one who said
// yes another way. The script counts as approved by the studio.
export async function approveScriptForClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const [{ data: script }, { count: writing }] = await Promise.all([
    admin.from("scripts").select("body, status").eq("video_id", videoId).maybeSingle(),
    admin.from("agent_runs").select("id", { count: "exact", head: true }).eq("video_id", videoId).eq("agent", "scriptwriter").in("status", ["queued", "running"]),
  ]);
  if (!script?.body.trim()) return fail(t("Write the script before approving it.", "Écrivez le script avant de l'approuver."));
  if (script.status === "approved") return fail(t("Already approved.", "Déjà approuvé."));
  if (script.status === "changes_requested") return fail(t("The client asked for changes: make them first, or save the script, then approve it.", "Le client a demandé des modifications : faites-les d'abord, ou enregistrez le script, puis approuvez-le."));
  if (writing) return fail(t("The scriptwriter is still writing it.", "Le scénariste l'écrit encore."));

  const approved = await approveInClientsPlace([videoId], viewer.id).catch(() => null);
  if (!approved?.length) return fail(t("Couldn't approve the script.", "Impossible d'approuver le script."));
  refresh();
  return done(t("Approved without the client. The shoot can go ahead.", "Approuvé sans le client. Le tournage peut avoir lieu."));
}

export async function decideScript(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("client", "admin");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const decision = text(formData, "decision");
  const note = optionalText(formData, "note");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const { data: script } = await admin.from("scripts").select("status").eq("video_id", videoId).single();
  if (script?.status !== "client_review") return fail(t("This script isn't waiting for approval.", "Ce script n'attend pas d'approbation."));

  if (decision === "approve") {
    await admin
      .from("scripts")
      .update({ status: "approved", approved_at: new Date().toISOString(), approved_by: viewer.id })
      .eq("video_id", videoId);
    await advance(videoId, "shoot");
    await notify(
      { videoId, editor: true, videographer: true, admins: true, exclude: viewer.id },
      { kind: "script_approved", title: `Script approved: ${video.title}`, body: "Ready to shoot." },
    );
    refresh();
    return done(t("Script approved. The shoot can go ahead.", "Script approuvé. Le tournage peut avoir lieu."));
  }

  if (!note) return fail(t("Tell us what to change.", "Dites-nous quoi modifier."));
  await admin.from("scripts").update({ status: "changes_requested", client_note: note }).eq("video_id", videoId);
  await record(videoId, "client", viewer.id, { request: note });
  await notify(
    { videoId, editor: true, exclude: viewer.id },
    { kind: "script_changes", title: `Script changes requested: ${video.title}`, body: note },
  );
  refresh();
  return done(t("Thanks. Your notes went to the editor.", "Merci. Vos notes ont été transmises au monteur."));
}

export async function toggleShot(formData: FormData) {
  const viewer = await getViewer();
  if (viewer.role === "client") return;
  const videoId = text(formData, "videoId");
  const index = Number(text(formData, "index"));
  if (!(await visibleVideo(videoId))) return;
  const admin = await agencyDb();
  const { data } = await admin.from("scripts").select("shot_list, status").eq("video_id", videoId).single();
  if (!data || !Array.isArray(data.shot_list)) return;
  const shots = data.shot_list as { text: string; done?: boolean }[];
  if (!shots[index]) return;
  shots[index] = { ...shots[index], done: !shots[index].done };
  await admin.from("scripts").update({ shot_list: shots }).eq("video_id", videoId);
  refresh();
}

// ---------------------------------------------------------------- footage

export async function registerFootage(input: {
  videoId: string;
  path: string;
  fileName: string;
  size: number;
  contentType: string;
}): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "videographer");
  const t = await getT();
  const video = await visibleVideo(input.videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  if (!input.path.startsWith(`${input.videoId}/`) || !(await objectExists("footage", input.path))) {
    return fail(t("The upload didn't finish. Try again.", "Le téléversement n'a pas abouti. Réessayez."));
  }

  const admin = await agencyDb();
  const { error } = await admin.from("footage").insert({
    video_id: input.videoId,
    storage_path: input.path,
    file_name: input.fileName,
    size_bytes: input.size,
    content_type: input.contentType || null,
    uploaded_by: viewer.id,
  });
  if (error) return fail(t("Couldn't record the upload.", "Impossible d'enregistrer le fichier téléversé."));

  await advance(input.videoId, "footage_in");
  await notify(
    { videoId: input.videoId, editor: true, exclude: viewer.id },
    { kind: "footage_in", title: `Footage arrived: ${video.title}`, body: input.fileName },
  );
  refresh();
  return done();
}

// Big camera files go to Google Drive; the editor pastes the file or folder link.
export async function addDriveFootage(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "videographer");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  if (!driveConfigured()) return fail(t("Google Drive isn't connected yet. Ask an admin to add the service account key.", "Google Drive n'est pas encore connecté. Demandez à un administrateur d'ajouter la clé du compte de service."));
  const link = text(formData, "link");
  if (link.includes("@") && !link.includes("drive.google.com")) {
    return fail(
      t(
        "That's an email address. Share the folder with it in Google Drive, then paste the folder's link here (Share → Copy link).",
        "C'est une adresse courriel. Partagez le dossier avec elle dans Google Drive, puis collez ici le lien du dossier (Partager → Copier le lien).",
      ),
    );
  }
  const id = parseDriveLink(link);
  if (!id) return fail(t("That doesn't look like a Google Drive link. In Drive: right-click the folder → Share → Copy link.", "Ce n'est pas un lien Google Drive. Dans Drive : clic droit sur le dossier → Partager → Copier le lien."));

  let files;
  try {
    files = await resolveDriveVideos(id);
  } catch (err) {
    return fail(err instanceof DriveError ? err.message : t("Couldn't reach Google Drive. Try again.", "Impossible de joindre Google Drive. Réessayez."));
  }
  if (!files.length) return fail(t("No video files in that folder.", "Aucun fichier vidéo dans ce dossier."));

  const admin = await agencyDb();
  const { data: existing } = await admin.from("footage").select("drive_file_id").eq("video_id", videoId).not("drive_file_id", "is", null);
  const known = new Set(existing?.map((f) => f.drive_file_id));
  const fresh = files.filter((f) => !known.has(f.id));
  if (!fresh.length) return done(t("Those files are already on this video.", "Ces fichiers sont déjà sur cette vidéo."));

  const { error } = await admin.from("footage").insert(
    fresh.map((f) => ({
      video_id: videoId,
      source: "drive" as const,
      drive_file_id: f.id,
      drive_url: f.webViewLink,
      file_name: f.name,
      size_bytes: f.size,
      content_type: f.mimeType,
      uploaded_by: viewer.id,
    })),
  );
  if (error) return fail(t("Couldn't add the footage.", "Impossible d'ajouter les images."));

  const summary = fresh.length === 1 ? fresh[0].name : `${fresh.length} files from Google Drive`;
  await advance(videoId, "footage_in");
  await notify({ videoId, editor: true, exclude: viewer.id }, { kind: "footage_in", title: `Footage arrived: ${video.title}`, body: summary });
  refresh();
  return done(fresh.length === 1 ? t(`Added ${fresh[0].name}.`, `${fresh[0].name} ajouté.`) : t(`Added ${fresh.length} files.`, `${fresh.length} fichiers ajoutés.`));
}

export async function deleteFootage(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const failed = t("Couldn't remove this file. Reload the page and try again.", "Impossible de retirer ce fichier. Rechargez la page et réessayez.");
  const supabase = await createClient();
  const { data } = await supabase.from("footage").select("id, storage_path").eq("id", text(formData, "footageId")).maybeSingle();
  if (!data) return fail(failed);
  const admin = await agencyDb();
  const { error } = await admin.from("footage").delete().eq("id", data.id);
  if (error) return fail(failed);
  // Drive footage stays in Drive; only the link is removed. A clip filmed with the Director stays
  // with its film.
  if (data.storage_path) {
    const { count } = await admin.from("film_takes").select("id", { count: "exact", head: true }).eq("storage_path", data.storage_path);
    if (!count) await admin.storage.from("footage").remove([data.storage_path]);
  }
  return done();
}

// ---------------------------------------------------------------- Claude edit jobs

export async function launchEdit(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  // For now an edit can start before the client approves the script (or without one).
  const { count: footageCount } = await admin.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId);
  if (!footageCount) return fail(t("Add the raw footage first.", "Ajoutez d'abord les images brutes."));

  // The fonts and colors the editor picked: saved on the video, so fixes and client changes
  // keep them too.
  if (formData.has("typography")) {
    let posted: unknown = null;
    try {
      posted = JSON.parse(text(formData, "typography"));
    } catch {}
    const typography = parseTypography(posted);
    if (!typography) return fail(t("Pick the fonts and colors again.", "Choisissez de nouveau les polices et les couleurs."));
    const { error: typeError } = await admin.from("videos").update({ typography }).eq("id", videoId);
    if (typeError) return fail(t("Couldn't save the fonts and colors.", "Impossible d'enregistrer les polices et les couleurs."));
  }

  const { error } = await admin.from("edit_jobs").insert({
    video_id: videoId,
    source: "launch",
    instructions: optionalText(formData, "notes"),
    requested_by: viewer.id,
  });
  if (error) return fail(t("Couldn't start the edit.", "Impossible de lancer le montage."));
  await advance(videoId, "editing");
  refresh();
  return done(t("Edit queued for the edit engine.", "Montage envoyé au moteur de montage."));
}

// The videographer says all the footage is in: the engine starts the edit right away,
// with the scriptwriter's edit prompt.
export async function markFootageComplete(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor", "videographer");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const [{ count: footageCount }, { count: openJobs }, { data: script }] = await Promise.all([
    admin.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId),
    admin.from("edit_jobs").select("id", { count: "exact", head: true }).eq("video_id", videoId).in("status", ["queued", "running"]),
    admin.from("scripts").select("edit_prompt").eq("video_id", videoId).maybeSingle(),
  ]);
  if (!footageCount) return fail(t("Upload or link the footage first.", "Téléversez ou liez d'abord les images."));

  await admin.from("videos").update({ footage_complete_at: new Date().toISOString() }).eq("id", videoId);
  if (!openJobs) {
    const { error } = await admin.from("edit_jobs").insert({
      video_id: videoId,
      source: "launch",
      instructions: script?.edit_prompt ?? null,
      requested_by: viewer.id,
    });
    if (error) return fail(t("Couldn't start the edit.", "Impossible de lancer le montage."));
  }
  await advance(videoId, "editing");
  await notify(
    { videoId, editor: true, admins: true, exclude: viewer.id },
    { kind: "footage_in", title: `Footage complete: ${video.title}`, body: "The edit engine started the edit." },
  );
  refresh();
  return done(openJobs ? t("Marked complete. An edit is already running.", "Marqué comme complet. Un montage est déjà en cours.") : t("Thanks! The edit engine started the edit.", "Merci! Le moteur de montage a lancé le montage."));
}

export async function cancelEditJob(formData: FormData) {
  await requireRole("admin", "editor");
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("edit_jobs")
    .select("id")
    .eq("id", text(formData, "jobId"))
    .in("status", ["queued", "running"])
    .maybeSingle();
  if (!job) return;
  await (await agencyDb())
    .from("edit_jobs")
    .update({ status: "cancelled", finished_at: new Date().toISOString() })
    .eq("id", job.id);
  refresh();
}

export async function retryEditJob(formData: FormData) {
  await requireRole("admin", "editor");
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("edit_jobs")
    .select("id, video_id")
    .eq("id", text(formData, "jobId"))
    .eq("status", "failed")
    .maybeSingle();
  if (!job) return;
  const admin = await agencyDb();
  const { count } = await admin
    .from("edit_jobs")
    .select("id", { count: "exact", head: true })
    .eq("video_id", job.video_id)
    .in("status", ["queued", "running"]);
  if (count) return;
  await admin
    .from("edit_jobs")
    .update({ status: "queued", error: null, progress: null, finished_at: null })
    .eq("id", job.id);
  await setStatus(job.video_id, "editing");
  refresh();
}

// The editor attaches a rendered draft by hand (the Claude engine records its own).
// It always starts in "editor check": clients never see a draft the editor hasn't sent.
export async function registerDraftVersion(input: {
  videoId: string;
  path: string;
  fileName: string;
  madeBy: "claude" | "editor";
  notes?: string;
}): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const video = await visibleVideo(input.videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  if (!input.path.startsWith(`${input.videoId}/`) || !(await objectExists("versions", input.path))) {
    return fail(t("The upload didn't finish. Try again.", "Le téléversement n'a pas abouti. Réessayez."));
  }

  const admin = await agencyDb();
  const { data: last } = await admin
    .from("versions")
    .select("number")
    .eq("video_id", input.videoId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data: version, error } = await admin
    .from("versions")
    .insert({
      video_id: input.videoId,
      number: (last?.number ?? 0) + 1,
      storage_path: input.path,
      file_name: input.fileName,
      made_by: input.madeBy,
      notes: input.notes?.trim() || null,
      created_by: viewer.id,
    })
    .select("id, number")
    .single();
  if (error || !version) return fail(t("Couldn't save the version.", "Impossible d'enregistrer la version."));

  await admin
    .from("edit_jobs")
    .update({ status: "done", finished_at: new Date().toISOString(), result_version_id: version.id })
    .eq("video_id", input.videoId)
    .in("status", ["queued", "running"]);
  await setStatus(input.videoId, "editor_check");
  await notify(
    { videoId: input.videoId, editor: true, admins: true, exclude: viewer.id },
    { kind: "version_ready", title: `v${version.number} ready for editor check: ${video.title}` },
  );
  refresh();
  return done(t(`v${version.number} added.`, `v${version.number} ajoutée.`), { versionId: version.id });
}

export async function requestFixes(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const version = await visibleVersion(text(formData, "versionId"));
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  if (version.status !== "draft") return fail(t("Only drafts in editor check can be sent back.", "Seuls les brouillons en vérification du monteur peuvent être renvoyés."));
  const instructions = text(formData, "instructions");
  if (!instructions) return fail(t("Tell the edit engine what to fix.", "Dites au moteur de montage quoi corriger."));

  const admin = await agencyDb();
  await admin.from("versions").update({ status: "fixes_requested", decided_at: new Date().toISOString() }).eq("id", version.id);
  await admin.from("edit_jobs").insert({
    video_id: version.video_id,
    base_version_id: version.id,
    source: "editor_fix",
    instructions: await withTimecodedComments(version.id, instructions),
    requested_by: viewer.id,
  });
  await setStatus(version.video_id, "editing");
  refresh();
  return done(t("Sent back to the edit engine.", "Renvoyé au moteur de montage."));
}

export async function sendVersionToClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const version = await visibleVersion(text(formData, "versionId"));
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  if (version.status !== "draft") return fail(t("This version isn't waiting for the editor.", "Cette version n'attend pas le monteur."));

  const admin = await agencyDb();
  const { data: latest } = await admin
    .from("versions")
    .select("id")
    .eq("video_id", version.video_id)
    .order("number", { ascending: false })
    .limit(1)
    .single();
  if (latest?.id !== version.id) return fail(t("Only the newest version can go to the client.", "Seule la version la plus récente peut être envoyée au client."));

  await admin.from("versions").update({ status: "client_review", sent_at: new Date().toISOString() }).eq("id", version.id);
  await setStatus(version.video_id, "client_review");
  const video = await visibleVideo(version.video_id);
  await notify(
    { videoId: version.video_id, clients: true, admins: true, exclude: viewer.id },
    { kind: "version_sent", title: `v${version.number} is ready to review: ${video?.title ?? ""}` },
  );
  refresh();
  return done(t("Sent to the client.", "Envoyé au client."));
}

// ---------------------------------------------------------------- client review

export async function addComment(input: {
  versionId: string;
  body: string;
  timecodeMs: number | null;
  drawing: unknown;
  parentId?: string | null;
}): Promise<ActionResult> {
  const viewer = await getViewer();
  const t = await getT();
  const version = await visibleVersion(input.versionId);
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  const body = input.body.trim();
  if (!body) return fail(t("Write a comment.", "Écrivez un commentaire."));
  if (body.length > 4000) return fail(t("Keep comments under 4,000 characters.", "Les commentaires sont limités à 4 000 caractères."));

  // Staff notes made before the client sees the version stay internal.
  const internal = viewer.role !== "client" && (version.status === "draft" || version.status === "fixes_requested");
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({
    version_id: version.id,
    author_id: viewer.id,
    internal,
    body,
    parent_id: input.parentId ?? null,
    timecode_ms: input.timecodeMs === null ? null : Math.max(0, Math.round(input.timecodeMs)),
    drawing: (input.drawing ?? null) as never,
  });
  if (error) return fail(t("Couldn't post the comment.", "Impossible de publier le commentaire."));

  const video = await visibleVideo(version.video_id);
  await notify(
    viewer.role === "client"
      ? { videoId: version.video_id, editor: true, exclude: viewer.id }
      : { videoId: version.video_id, clients: !internal && version.status === "client_review", editor: true, exclude: viewer.id },
    {
      kind: "comment",
      title: `New comment on ${video?.title ?? "a video"} v${version.number}`,
      body: body.slice(0, 140),
    },
  );
  refresh();
  return done();
}

export async function setCommentResolved(formData: FormData) {
  await requireRole("admin", "editor");
  const supabase = await createClient();
  const { data: comment } = await supabase
    .from("comments")
    .select("id")
    .eq("id", text(formData, "commentId"))
    .maybeSingle();
  if (!comment) return;
  await (await agencyDb())
    .from("comments")
    .update({ resolved: text(formData, "resolved") === "1" })
    .eq("id", comment.id);
  refresh();
}

async function withTimecodedComments(versionId: string, extra: string | null) {
  const admin = await agencyDb();
  const { data: comments } = await admin
    .from("comments")
    .select("body, timecode_ms, resolved, drawing")
    .eq("version_id", versionId)
    .eq("resolved", false)
    .order("timecode_ms", { ascending: true, nullsFirst: true });
  const lines = (comments ?? []).map(
    (c) =>
      `- ${c.timecode_ms === null ? "General" : `At ${formatTimecode(c.timecode_ms)}`}: ${c.body}${c.drawing ? " (marked on frame)" : ""}`,
  );
  return [extra, lines.length ? `Comments on this version:\n${lines.join("\n")}` : null]
    .filter(Boolean)
    .join("\n\n");
}

export async function decideVersion(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("client", "admin");
  const t = await getT();
  const version = await visibleVersion(text(formData, "versionId"));
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  if (version.status !== "client_review") return fail(t("This version isn't waiting for your decision.", "Cette version n'attend pas votre décision."));
  const decision = text(formData, "decision");
  const note = optionalText(formData, "note");
  const video = await visibleVideo(version.video_id);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const now = new Date().toISOString();

  if (decision === "approve") {
    await admin.from("versions").update({ status: "approved", decided_at: now }).eq("id", version.id);
    await setStatus(version.video_id, "approved");
    await notify(
      { videoId: version.video_id, editor: true, admins: true, exclude: viewer.id },
      { kind: "approved", title: `Approved: ${video.title} v${version.number}` },
    );
    refresh();
    return done(t("Approved. Thank you!", "Approuvée. Merci!"));
  }

  const { count: openComments } = await admin
    .from("comments")
    .select("id", { count: "exact", head: true })
    .eq("version_id", version.id)
    .eq("resolved", false)
    .eq("internal", false);
  if (!note && !openComments) return fail(t("Leave a comment on the moment you want changed, or add a note.", "Laissez un commentaire au moment à modifier, ou ajoutez une note."));

  await admin.from("versions").update({ status: "changes_requested", decided_at: now }).eq("id", version.id);
  // Client comments go straight back to Claude; the editor checks the next version.
  await admin.from("edit_jobs").insert({
    video_id: version.video_id,
    base_version_id: version.id,
    source: "client_changes",
    instructions: await withTimecodedComments(version.id, note ? `Client note: ${note}` : null),
    requested_by: viewer.id,
  });
  await setStatus(version.video_id, "editing");
  await notify(
    { videoId: version.video_id, editor: true, admins: true, exclude: viewer.id },
    { kind: "changes_requested", title: `Changes requested: ${video.title} v${version.number}`, body: note ?? undefined },
  );
  refresh();
  return done(t("Got it. Your changes are with the team.", "C'est noté. Vos modifications sont entre les mains de l'équipe."));
}

// ---------------------------------------------------------------- notifications

export async function markNotificationsRead() {
  const viewer = await getViewer();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", viewer.id)
    .is("read_at", null);
  refresh();
}
