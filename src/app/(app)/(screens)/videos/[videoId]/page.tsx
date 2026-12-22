import { videoTitle } from "@/lib/titles";
import Link from "next/link";
import { getBrand } from "@/lib/brand-server";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { requireRole, displayName } from "@/lib/auth";
import { visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { driveServiceEmail } from "@/lib/drive";
import { claudeConfigured } from "@/lib/claude";
import { FORMAT_LABEL, formatBytes, parseShotList, type RevisionKind } from "@/lib/workflow";
import { nextStep, stepStates, type PipelineFacts } from "@/lib/pipeline";
import { Badge, EmptyState, LinkButton, PageHeader, buttonClass, cx } from "@/components/ui";
import { ScriptStatusBadge, VersionStatusBadge, VideoStatusBadge } from "@/components/status";
import { NextStepBanner, StepCard, StepNav } from "@/components/pipeline";
import { deleteFootage, cancelEditJob, restoreScriptRevision, retryEditJob } from "@/app/actions/workflow";
import { AutoRefresh } from "@/components/auto-refresh";
import { DesignBriefView, ShootPlanView, SoundView } from "@/components/agents/views";
import { ReferenceList } from "@/components/references/list";
import { AddReferenceForm } from "@/components/references/add-form";
import { DESIGN_TEMPLATES, templateText } from "@/lib/design-templates";
import { asCharte, asDesignBrief, asShootPlan, asSoundReport } from "@/lib/agent-types";
import { readBeats } from "@/lib/script-view";
import { ScriptDocument } from "@/components/scripts/script-document";
import { ScriptPdfLink } from "@/components/scripts/pdf-link";
import { LocalDate } from "@/components/local-date";
import { deleteShoot, deleteVideo } from "@/app/actions/studio";
import {
  DeliverButton,
  DesignTemplatesForm,
  DirectMotionForm,
  DraftUpload,
  FootageDrop,
  FastTrackForm,
  LaunchEditForm,
  ReviseScriptForm,
  ScheduleShootForm,
  ScriptEditor,
  VideoDetailsForm,
} from "./forms";
import { WindowPage } from "@/components/desktop/window-page";
import { FilmItButton } from "@/components/director/film-button";
import { PostingDate } from "./posting";
import { parseBrandType, parseTypography, typographyFromBrand, typographyFromKit } from "@/lib/typography";
import { friendlyError } from "@/lib/errors";
import { DeleteButton } from "@/components/delete-button";
import { videoAsk } from "@/lib/delete-words";
import { getT } from "@/lib/i18n-server";
import { l, type T } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ videoId: string }> }): Promise<Metadata> {
  const t = await getT();
  return videoTitle((await params).videoId, t("Video", "Vidéo"));
}

const JOB_SOURCE = { launch: l("First edit", "Premier montage"), editor_fix: l("Editor fixes", "Corrections du monteur"), client_changes: l("Client changes", "Modifications du client") } as const;
const JOB_STATUS = {
  queued: { label: l("Waiting for the edit engine", "En attente du moteur de montage"), tone: "accent" },
  running: { label: l("The edit engine is editing", "Le moteur de montage travaille"), tone: "accent" },
  done: { label: l("Done", "Terminé"), tone: "success" },
  failed: { label: l("Failed", "Échec"), tone: "danger" },
  cancelled: { label: l("Cancelled", "Annulé"), tone: "neutral" },
} as const;

const nowIso = () => new Date().toISOString();

export default async function VideoPage({ params }: { params: Promise<{ videoId: string }> }) {
  const t = await getT();
  const { videoId } = await params;
  const viewer = await requireRole("admin", "editor");
  // A studio that turned the Sound app off gets no link to it.
  const brand = await getBrand();
  const hidden = brand.hiddenApps;
  // A studio without a videographer: no shoot to book, the footage comes straight in.
  const crew = brand.crew;
  const soundOn = !hidden.includes("sounds");
  const directorOn = !hidden.includes("director");
  const found = await visibleVideo(videoId);
  if (!found) notFound();
  // Made in Make a video: it has its own page, without the client steps.
  if (found.internal || !found.client_id) redirect(`/make/${videoId}`);
  const video = { ...found, client_id: found.client_id };

  const supabase = await createClient();
  const [
    { data: client },
    { data: script },
    { data: shoots },
    { data: footage },
    { data: jobs },
    { data: versions },
    { data: staff },
    { data: strategy },
    { data: thread },
    { count: otherVideos },
    { data: kit },
    { data: savedPrompts },
    { data: references },
    { data: writingRuns },
    { data: typed },
  ] = await Promise.all([
      supabase.from("clients").select("id, name, revision_limit").eq("id", video.client_id).single(),
      supabase.from("scripts").select("*").eq("video_id", videoId).maybeSingle(),
      supabase.from("shoots").select("*").eq("video_id", videoId).order("starts_at"),
      supabase.from("footage").select("*").eq("video_id", videoId).order("created_at"),
      supabase.from("edit_jobs").select("*").eq("video_id", videoId).order("created_at", { ascending: false }),
      supabase
        .from("versions")
        .select("id, number, status, made_by, notes, created_at, file_name, sound")
        .eq("video_id", videoId)
        .order("number", { ascending: false }),
      supabase.from("profiles").select("id, full_name, email, role").in("role", ["editor", "videographer"]),
      supabase.from("brand_strategies").select("client_id, charte").eq("client_id", video.client_id).maybeSingle(),
      supabase
        .from("script_revisions")
        .select("id, kind, request, reply, created_at, created_by, restored_from")
        .eq("video_id", videoId)
        .order("created_at"),
      supabase.from("videos").select("id", { count: "exact", head: true }).eq("client_id", video.client_id).neq("id", videoId),
      supabase.from("brand_kits").select("graphics, fonts, colors").eq("client_id", video.client_id).maybeSingle(),
      supabase.from("motion_prompts").select("id, title, creator, notes, tags").order("created_at", { ascending: false }),
      supabase
        .from("reference_videos")
        .select("id, video_id, url, platform, focus, note, status, progress, error, watched, title, owner, duration, stats, analysis, sheets")
        .eq("client_id", video.client_id)
        .or(`video_id.eq.${videoId},video_id.is.null`)
        .order("created_at", { ascending: false }),
        // The scriptwriter at work on this video from the client's Production panel.
      supabase.from("agent_runs").select("id, status, progress").eq("video_id", videoId).eq("agent", "scriptwriter").in("status", ["queued", "running"]).limit(1),
      // Fonts and colors picked for this video or the client's latest ones, to start the next edit from.
      supabase.from("videos").select("id, typography").eq("client_id", video.client_id).not("typography", "is", null).order("updated_at", { ascending: false }).limit(10),
  ]);

  const refs = [...(references ?? [])].sort((a, b) => Number(!!b.video_id) - Number(!!a.video_id));
  const [footageUrls, sheetUrls] = await Promise.all([
    signedUrls("footage", (footage ?? []).flatMap((f) => (f.storage_path ? [f.storage_path] : []))),
    signedUrls("references", refs.flatMap((r) => r.sheets.slice(0, 1))),
  ]);
  const openJobs = (jobs ?? []).filter((j) => j.status === "queued" || j.status === "running");
  const changeRounds = (versions ?? []).filter((v) => v.status === "changes_requested").length;
  const latest = versions?.[0];
  const scored = versions?.find((v) => asSoundReport(v.sound));
  const sound = asSoundReport(scored?.sound);
  const people = (role: string) =>
    (staff ?? []).filter((p) => p.role === role).map((p) => ({ id: p.id, name: displayName(p) }));
  const scriptStatus = script?.status ?? "draft";
  const shootPlan = asShootPlan(script?.shoot_plan);
  const writing = writingRuns?.[0] ?? null;
  const designTemplates = script?.design_templates ?? [];
  const designed = kit?.graphics === "designed" || designTemplates.length > 0;
  const designBrief = asDesignBrief(script?.design_brief);
  const watching = refs.some((r) => r.status === "queued" || r.status === "running");
  // The brand's own fonts and colors, as the strategist chose them (and the studio approved), else the kit's.
  const brandType = parseBrandType(asCharte(strategy?.charte)?.type);
  const kitTypography = brandType || (kit && (kit.fonts.length || kit.colors.length)) ? typographyFromBrand(brandType, kit) : null;
  const typography = {
    initial: parseTypography((typed ?? []).find((v) => v.id === videoId)?.typography) ?? parseTypography(typed?.[0]?.typography) ?? kitTypography ?? typographyFromKit(null),
    brandKit: kitTypography,
    title: video.title,
    clientName: client?.name ?? "",
  };

  // Where the video stands: the same reading as the Pipeline board.
  const now = nowIso();
  const lastJob = jobs?.[0];
  const facts: PipelineFacts = {
    status: video.status,
    hasBrief: !!video.brief?.trim(),
    script: script ? { status: script.status, hasBody: !!script.body.trim(), hasPrompt: !!script.edit_prompt?.trim() } : null,
    nextShoot: shoots?.find((s) => s.starts_at >= now)?.starts_at ?? null,
    footage: footage?.length ?? 0,
    footageComplete: !!video.footage_complete_at,
    job: openJobs[0] ? { status: openJobs[0].status as "queued" | "running", progress: openJobs[0].progress } : lastJob?.status === "failed" ? { status: "failed", progress: null } : null,
    version: latest ? { number: latest.number, status: latest.status } : null,
    crew,
  };
  const next = nextStep(facts);
  const states = stepStates({ ...facts, designed, hasDesign: !!designBrief, hasSound: !!sound, references: refs.length });

  const entries = thread ?? [];
  const peopleIds = [...new Set([...entries.map((e) => e.created_by), script?.approved_by].filter((id): id is string => !!id))];
  const { data: authors } = peopleIds.length
    ? await supabase.from("profiles").select("id, full_name, email, role").in("id", peopleIds)
    : { data: [] };
  const names = new Map((authors ?? []).map((p) => [p.id, displayName(p)]));
  const approvedByClient = script?.status === "approved" && authors?.find((p) => p.id === script.approved_by)?.role === "client";
  // The forms below hold the script in their fields: each starts over when the script changed
  // somewhere else (the scriptwriter, a restore, another form), never after its own save.
  const changedElsewhere = (own: RevisionKind) => {
    const last = entries.filter((e) => e.kind !== "client" && e.kind !== own).at(-1);
    return last ? `${last.id}:${last.created_at}` : "";
  };
  const reviewHref = latest ? `/review/${video.id}?v=${latest.id}` : null;

  return (
    <WindowPage>
      <PageHeader
        eyebrow={
          <span>
            <Link href={`/clients/${client?.id}`} className="hover:text-ink">
              {client?.name}
            </Link>{" "}
            · {t(FORMAT_LABEL[video.format])} · {video.aspect}
          </span>
        }
        title={video.title}
        actions={
          <>
            <VideoStatusBadge status={video.status} />
            {reviewHref && (
              <LinkButton href={reviewHref} variant="primary">
                {t("Open review", "Ouvrir la révision")}
              </LinkButton>
            )}
            {video.status === "approved" && <DeliverButton videoId={video.id} />}
          </>
        }
      />
      <div className="mb-4">
        <NextStepBanner next={next} href={next.step === "review" && reviewHref && video.status === "editor_check" ? reviewHref : `#${next.step}`} />
      </div>
      <StepNav states={states} />
      {(openJobs.length > 0 || watching || !!writing) && <AutoRefresh seconds={6} />}

      <div className="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* 1. Brief & references */}
          <StepCard
            step="brief"
            state={states.brief}
            title={t("Brief & references", "Brief et références")}
            description={t("What the video is for, and reels or videos to learn from.", "À quoi sert la vidéo, et des vidéos dont s'inspirer.")}
          >
            <div className="flex flex-col gap-5">
              <div className="rounded-xl bg-surface-2 p-4">
                <div className="kicker mb-1.5">{t("Brief", "Brief")}</div>
                {video.brief?.trim() ? (
                  <p className="line-clamp-6 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{video.brief}</p>
                ) : (
                  <p className="text-sm text-muted">{t("No brief yet. Write it under Details: the scriptwriter starts from it.", "Pas encore de brief. Écrivez-le dans Détails : le scénariste part de celui-ci.")}</p>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium text-ink">{t("References", "Références")} {refs.length > 0 && <span className="text-muted">({refs.length})</span>}</h3>
                  <span className="text-xs text-muted">{t("The engine watches each one and breaks it down for the agents.", "Le moteur regarde chacune et l'analyse pour les agents.")}</span>
                </div>
                {refs.length > 0 ? (
                  <ReferenceList items={refs} sheetUrls={sheetUrls} scoped />
                ) : (
                  <p className="text-[13px] text-muted">{t("No references yet. Add a reel or a video you want this one to feel like.", "Aucune référence. Ajoutez une vidéo dont celle-ci doit s'inspirer.")}</p>
                )}
                <details className="group rounded-xl border border-line p-4" open={refs.length === 0}>
                  <summary className="cursor-pointer text-[13px] font-medium text-accent">{t("Add a reference", "Ajouter une référence")}</summary>
                  <div className="mt-4">
                    <AddReferenceForm videoId={video.id} clientId={video.client_id} clientName={client?.name ?? t("the client", "le client")} />
                  </div>
                </details>
              </div>
            </div>
          </StepCard>

          {/* 2. Script */}
          <StepCard
            step="script"
            state={states.script}
            title={t("Script", "Script")}
            description={t("The scriptwriter drafts it, you finalize it, the client approves it before the shoot.", "Le scénariste l'écrit, vous le finalisez, le client l'approuve avant le tournage.")}
            actions={<ScriptStatusBadge status={scriptStatus} />}
          >
            {openJobs.length === 0 && (
              <details className="mb-5 rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-[13px] font-medium text-ink">
                  {t("Already have the script?", "Vous avez déjà le script?")} <span className="text-accent">{t("Fast track", "Voie rapide")}</span>
                </summary>
                <p className="mt-2 text-xs text-muted">
                  {t(
                    "Paste it, import a PDF, Word or text file, or keep the one below. The engine edits from it as is.",
                    "Collez-le, importez un fichier PDF, Word ou texte, ou gardez celui ci-dessous. Le moteur monte à partir de celui-ci, tel quel.",
                  )}
                </p>
                <div className="mt-4">
                  <FastTrackForm key={changedElsewhere("pasted")} videoId={video.id} script={script?.body ?? ""} footageCount={footage?.length ?? 0} hasStrategy={!!strategy} />
                </div>
              </details>
            )}
            {writing && (
              <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent" role="status">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden />
                {writing.status === "queued"
                  ? t("The scriptwriter starts on this script in a moment.", "Le scénariste commence ce script dans un instant.")
                  : `${writing.progress ?? t("The scriptwriter is writing it", "Le scénariste l'écrit")}…`}{" "}
                {t("This page updates when it's ready.", "Cette page se met à jour quand il est prêt.")}
              </div>
            )}
            {script?.body.trim() && (
              <div className="mb-5">
                <ScriptDocument beats={readBeats(script.beats, script.body)} body={script.body} plan={shootPlan} actions={<ScriptPdfLink videoId={video.id} />} />
              </div>
            )}
            {script?.status === "changes_requested" && script.client_note && (
              <div className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
                <div className="font-medium">{t("The client asked for changes", "Le client a demandé des modifications")}</div>
                <p className="mt-1 whitespace-pre-wrap">{script.client_note}</p>
              </div>
            )}
            {script?.status === "approved" ? (
              <div className="flex flex-col gap-4">
                <p className="text-[13px] text-success">
                  {t("Approved by", "Approuvé par")} {approvedByClient ? t("the client", "le client") : t("the studio", "le studio")}
                  {script.approved_at && <LocalDate value={script.approved_at} preset="date" prefix={t(" on ", " le ")} />}.
                </p>
                <ShotList shots={parseShotList(script.shot_list)} t={t} />
                {script.edit_prompt && (
                  <div>
                    <div className="kicker mb-2">{t("Edit prompt", "Prompt de montage")}</div>
                    <div className="whitespace-pre-wrap rounded-xl bg-surface-2 p-4 text-[13px] leading-relaxed text-ink-2">{script.edit_prompt}</div>
                  </div>
                )}
              </div>
            ) : (
              <ScriptEditor
                videoId={video.id}
                body={script?.body ?? ""}
                shots={parseShotList(script?.shot_list).map((s) => s.text).join("\n")}
                status={scriptStatus}
                hasBrief={!!video.brief?.trim()}
                claudeReady={claudeConfigured()}
                draftedByClaude={!!script?.drafted_by_claude}
                editPrompt={script?.edit_prompt ?? ""}
                hasStrategy={!!strategy}
                version={changedElsewhere("edited")}
                designed={designed}
                // With a script to read above, the text fields fold away.
                collapsed={!!script?.body.trim()}
                canApprove={viewer.role === "admin"}
              />
            )}
            {(script?.body.trim() || script?.edit_prompt?.trim() || entries.length > 0) && (
              <ScriptThread
                videoId={video.id}
                entries={entries}
                names={names}
                clientNote={script?.status === "changes_requested" ? script.client_note : null}
                approvedByClient={approvedByClient}
                remembers={otherVideos ?? 0}
                t={t}
              />
            )}
            {crew && shootPlan && (
              <details className="mt-5 rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-sm font-medium text-ink">
                  {t(
                    `Shoot plan for the videographer (${shootPlan.scenes.length} scenes)`,
                    `Plan de tournage pour le vidéaste (${shootPlan.scenes.length} scène${shootPlan.scenes.length > 1 ? "s" : ""})`,
                  )}
                </summary>
                <div className="mt-4">
                  <ShootPlanView plan={shootPlan} />
                </div>
              </details>
            )}
          </StepCard>

          {/* 3. Motion design */}
          <StepCard
            step="design"
            state={states.design}
            title={t("Motion design", "Motion design")}
            description={
              designed
                ? t("The motion director writes a prompt for every scene; the engine codes the graphics from it in the edit.", "Le directeur motion écrit un prompt pour chaque scène; le moteur en code les graphiques au montage.")
                : t("The engine uses its own motion templates. Choose templates to have this video's graphics designed.", "Le moteur utilise ses propres modèles d'animation. Choisissez des modèles pour faire concevoir les graphiques de cette vidéo.")
            }
            actions={designed ? <Badge tone="accent">{t("Designed", "Conçu")}</Badge> : undefined}
          >
            <div className="flex flex-col gap-6">
              <DesignTemplatesForm
                videoId={video.id}
                templates={DESIGN_TEMPLATES.map((tpl) => ({ id: tpl.id, ...templateText(tpl, t.lang) }))}
                saved={(savedPrompts ?? []).map((p) => ({ id: `prompt:${p.id}`, title: p.title, category: t("Saved", "Enregistrés"), summary: [p.creator && t(`by ${p.creator}`, `par ${p.creator}`), p.notes ?? p.tags.join(", ")].filter(Boolean).join(" · ") }))}
                chosen={designTemplates}
              />
              {designed && (
                <div className="flex flex-col gap-4 border-t border-line pt-5">
                  {designBrief && <DesignBriefView brief={designBrief} chosen={designTemplates} />}
                  <DirectMotionForm videoId={video.id} again={!!designBrief} ready={!!(script?.body.trim() || script?.edit_prompt?.trim())} />
                </div>
              )}
            </div>
          </StepCard>

          {/* 4. Shoot & footage */}
          <StepCard
            step="shoot"
            state={states.shoot}
            title={crew ? t("Shoot & footage", "Tournage et images") : t("Footage", "Images")}
            description={
              t(`${footage?.length ?? 0} footage ${footage?.length === 1 ? "file" : "files"}`, `${footage?.length ?? 0} fichier${(footage?.length ?? 0) > 1 ? "s" : ""} d'images`) +
              (video.footage_complete_at ? t(" · marked complete", " · marqué complet") : "")
            }
          >
            <div className={crew ? "grid gap-6 @min-[48rem]:grid-cols-2" : "flex flex-col gap-6"}>
              <div className="flex flex-col gap-3">
                {crew && <h3 className="text-[13px] font-medium text-ink-2">{t("Shoot", "Tournage")}</h3>}
                {directorOn && script?.body.trim() && (
                  <div className="flex flex-wrap items-center gap-3">
                    <FilmItButton videoId={video.id} variant="secondary" size="sm" />
                    <span className="text-[12px] text-muted">{t("Shot by shot from this script; kept clips land in the footage below.", "Plan par plan à partir de ce script; les prises gardées arrivent dans les images ci-dessous.")}</span>
                  </div>
                )}
                {crew && shoots?.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-line p-3 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-ink">
                        <LocalDate value={s.starts_at} preset="datetime" />
                      </div>
                      {s.location && <div className="text-muted">{s.location}</div>}
                      {s.needs && <div className="mt-1 whitespace-pre-wrap text-ink-2">{s.needs}</div>}
                      {s.booked_by && <div className="mt-1 text-[12px] font-medium text-accent">{t("Booked by the client", "Réservé par le client")}</div>}
                      {s.client_note && <div className="mt-1 whitespace-pre-wrap text-ink-2">{t("Client's note:", "Note du client :")} {s.client_note}</div>}
                    </div>
                    <DeleteButton action={deleteShoot} field="shootId" id={s.id} bin label={t("Remove shoot", "Retirer le tournage")} ask={t("Remove this shoot? It leaves everyone's calendar.", "Retirer ce tournage? Il disparaît du calendrier de tous.")} />
                  </div>
                ))}
                {crew && <ScheduleShootForm videoId={video.id} />}
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-[13px] font-medium text-ink-2">{t("Raw footage", "Images brutes")}</h3>
                {footage?.map((f) => (
                  <div key={f.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-ink" title={f.file_name}>
                      {f.file_name}
                    </span>
                    <span className="text-muted">{formatBytes(f.size_bytes)}</span>
                    {f.drive_url ? (
                      <a href={f.drive_url} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")} aria-label={t(`Open ${f.file_name} in Google Drive`, `Ouvrir ${f.file_name} dans Google Drive`)}>
                        <ExternalLink size={14} />
                      </a>
                    ) : (
                      f.storage_path &&
                      footageUrls.get(f.storage_path) && (
                        <a href={footageUrls.get(f.storage_path)} className={buttonClass("ghost", "sm")} aria-label={t(`Download ${f.file_name}`, `Télécharger ${f.file_name}`)}>
                          <Download size={14} />
                        </a>
                      )
                    )}
                    <DeleteButton
                      action={deleteFootage}
                      field="footageId"
                      id={f.id}
                      bin
                      label={t(`Delete ${f.file_name}`, `Supprimer ${f.file_name}`)}
                      ask={f.drive_url ? t("Remove this file from the video? It stays in Google Drive.", "Retirer ce fichier de la vidéo? Il reste dans Google Drive.") : t("Delete this file? It can't be brought back.", "Supprimer ce fichier? Impossible de le récupérer.")}
                    />
                  </div>
                ))}
                <FootageDrop videoId={video.id} driveEmail={driveServiceEmail()} />
              </div>
            </div>
          </StepCard>

          {/* 5. Edit */}
          <StepCard
            step="edit"
            state={states.edit}
            title={t("Edit with the engine", "Montage par le moteur")}
            description={t("Launch the edit with your notes. Fixes and client changes go back to the engine the same way.", "Lancez le montage avec vos notes. Les corrections et les modifications du client repassent par le moteur.")}
          >
            <div className="flex flex-col gap-5">
              {openJobs.length === 0 && (
                <LaunchEditForm key={script?.updated_at} videoId={video.id} prompt={script?.edit_prompt ?? undefined} type={typography} disabledReason={!footage?.length ? t("Add the raw footage first (step 4).", "Ajoutez d'abord les images brutes (étape 4).") : undefined} />
              )}
              {(jobs ?? []).length > 0 && (
                <ul className="flex flex-col gap-2">
                  {(jobs ?? []).slice(0, 6).map((j) => (
                    <li key={j.id} className="rounded-xl border border-line p-3">
                      <div className="flex flex-wrap items-center gap-2 text-[13px]">
                        <span className="font-medium text-ink">{t(JOB_SOURCE[j.source])}</span>
                        <Badge tone={JOB_STATUS[j.status].tone}>{t(JOB_STATUS[j.status].label)}</Badge>
                        <span className="ml-auto text-xs text-muted">
                          <LocalDate value={j.created_at} preset="short" />
                        </span>
                        {(j.status === "queued" || j.status === "running") && (
                          <form action={cancelEditJob}>
                            <input type="hidden" name="jobId" value={j.id} />
                            <button className="text-xs text-muted hover:text-danger">{t("Cancel", "Annuler")}</button>
                          </form>
                        )}
                        {j.status === "failed" && openJobs.length === 0 && (
                          <form action={retryEditJob}>
                            <input type="hidden" name="jobId" value={j.id} />
                            <button className="text-xs font-medium text-accent hover:underline">{t("Retry", "Réessayer")}</button>
                          </form>
                        )}
                      </div>
                      {j.status === "running" && j.progress && (
                        <p className="mt-1.5 flex items-center gap-2 text-[13px] text-accent">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
                          {j.progress}…
                        </p>
                      )}
                      {j.status === "failed" && j.error && <p className="mt-1.5 text-[13px] text-danger">{friendlyError(j.error, t.lang)}</p>}
                      {j.instructions && <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap text-[13px] text-ink-2">{j.instructions}</p>}
                    </li>
                  ))}
                </ul>
              )}
              {openJobs.length > 0 && (
                <details className="rounded-xl bg-surface-2 p-4 text-[13px] text-ink-2">
                  <summary className="cursor-pointer font-medium text-ink">{t("Upload a render yourself instead", "Téléverser plutôt votre propre rendu")}</summary>
                  <p className="mt-2">
                    {t(
                      "The engine is on it; this page updates when the draft is ready. Cutting by hand? Upload your render here: it goes to editor check, never straight to the client.",
                      "Le moteur s'en occupe; cette page se met à jour quand le brouillon est prêt. Vous montez à la main? Téléversez votre rendu ici : il passe par la vérification du monteur, jamais directement au client.",
                    )}
                  </p>
                  <div className="mt-3">
                    <DraftUpload videoId={video.id} />
                  </div>
                </details>
              )}
            </div>
          </StepCard>

          {/* 6. Sound */}
          <StepCard
            step="sound"
            state={states.sound}
            title={t("Sound", "Son")}
            description={
              sound
                ? t(`What the sound designer chose for v${scored?.number}.`, `Ce que le concepteur sonore a choisi pour la v${scored?.number}.`)
                : t("Once a cut is locked, the sound designer picks the music, the sound effects and the trending sound to post with.", "Une fois le montage figé, le concepteur sonore choisit la musique, les effets sonores et le son tendance pour la publication.")
            }
            actions={
              soundOn && (
                <Link href="/sounds" className="text-[13px] text-accent hover:underline">
                  {t("Libraries", "Bibliothèques")}
                </Link>
              )
            }
          >
            {sound ? <SoundView sound={sound} /> : null}
          </StepCard>

          {/* 7. Review & delivery */}
          <StepCard
            step="review"
            state={states.review}
            title={t("Review & delivery", "Révision et livraison")}
            description={
              <>
                {t(`${changeRounds} of ${client?.revision_limit ?? 0} included revision rounds used`, `Révisions incluses utilisées : ${changeRounds} sur ${client?.revision_limit ?? 0}`)}
                {client && changeRounds > client.revision_limit && <span className="text-warning">{t(" · extra rounds are billable", " · les révisions supplémentaires sont facturables")}</span>}
              </>
            }
            actions={video.status === "approved" ? <DeliverButton videoId={video.id} /> : undefined}
            bodyClassName={versions?.length ? "" : undefined}
          >
            {!versions?.length ? (
              <EmptyState title={t("No versions yet", "Aucune version")}>{t("Drafts appear here once the edit is back.", "Les brouillons apparaissent ici après le montage.")}</EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {versions.map((v) => (
                  <li key={v.id}>
                    <Link href={`/review/${video.id}?v=${v.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
                      <span className="font-mono text-sm text-ink">v{v.number}</span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                        {v.made_by === "claude" ? t("Edit engine", "Moteur de montage") : t("Editor", "Monteur")} · <LocalDate value={v.created_at} preset="short" />
                      </span>
                      <VersionStatusBadge status={v.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </StepCard>
        </div>

        <div className="flex flex-col gap-6">
          <section className="frost rounded-[22px]">
            <div className="border-b border-white/[0.07] px-5 py-4">
              <h2 className="text-[15px] font-semibold text-ink">{t("Details", "Détails")}</h2>
            </div>
            <div className="p-5">
              <VideoDetailsForm
                isAdmin={viewer.role === "admin"}
                video={{
                  id: video.id,
                  title: video.title,
                  brief: video.brief ?? "",
                  dueOn: video.due_on ?? "",
                  format: video.format,
                  aspect: video.aspect,
                  editorId: video.editor_id ?? "",
                  videographerId: video.videographer_id ?? "",
                }}
                editors={people("editor")}
                videographers={crew ? people("videographer") : []}
              />
            </div>
          </section>

          <PostingDate videoId={video.id} postAt={video.post_at} platforms={video.post_platforms ?? []} />

          {viewer.role === "admin" && (
            <div className="flex justify-end">
              <DeleteButton action={deleteVideo} field="videoId" id={video.id} to={video.client_id ? `/clients/${video.client_id}` : "/pipeline"} label={t("Delete this video", "Supprimer cette vidéo")} ask={videoAsk(t)} />
            </div>
          )}
        </div>
      </div>
    </WindowPage>
  );
}

function ShotList({ shots, t }: { shots: { text: string; done?: boolean }[]; t: T }) {
  if (!shots.length) return null;
  return (
    <div>
      <h3 className="mb-2 text-[13px] font-medium text-ink-2">{t("Shot list", "Liste de plans")}</h3>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink">
        {shots.map((s, i) => (
          <li key={i} className={s.done ? "text-muted line-through" : undefined}>
            {s.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

type ThreadEntry = {
  id: string;
  kind: RevisionKind;
  request: string | null;
  reply: string | null;
  created_at: string;
  created_by: string | null;
  restored_from: string | null;
};

// The scriptwriter's thread: every version of the script, what was asked and what it
// answered, with a way back to any version.
function ScriptThread({
  videoId,
  entries,
  names,
  clientNote,
  approvedByClient,
  remembers,
  t,
}: {
  videoId: string;
  entries: ThreadEntry[];
  names: Map<string, string>;
  clientNote: string | null;
  approvedByClient: boolean;
  remembers: number;
  t: T;
}) {
  const current = entries.filter((e) => e.kind !== "client").at(-1)?.id;
  const meta = (e: ThreadEntry, align: "start" | "end" | "center") => (
    <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted", { start: "self-start", end: "self-end", center: "self-center" }[align])}>
      <LocalDate value={e.created_at} preset="short" />
      {e.id === current ? (
        <Badge tone="accent">{t("Current", "Actuelle")}</Badge>
      ) : (
        e.kind !== "client" && (
          <form action={restoreScriptRevision}>
            <input type="hidden" name="revisionId" value={e.id} />
            <button className="font-medium text-accent hover:underline">{t("Go back to this version", "Revenir à cette version")}</button>
          </form>
        )
      )}
    </div>
  );
  const studio = (e: ThreadEntry) => (e.created_by && names.get(e.created_by)) || t("The studio", "Le studio");
  const restoredAt = (e: ThreadEntry) => {
    const at = entries.find((x) => x.id === e.restored_from)?.created_at;
    return at ? <LocalDate value={at} preset="short" prefix={t("the version of ", "la version du ")} /> : t("an earlier version", "une version précédente");
  };

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-sm font-medium text-ink">{t("Ask the scriptwriter for changes", "Demander des modifications au scénariste")}</h3>
      <p className="mt-1 text-xs text-muted">
        {t("It changes only what you ask. Every version stays here, so you can go back to any of them.", "Il ne change que ce que vous demandez. Chaque version reste ici : vous pouvez y revenir.")}
        {remembers > 0 &&
          t(
            ` It remembers this client's ${remembers} other video${remembers > 1 ? "s" : ""}.`,
            ` Il connaît ${remembers > 1 ? `les ${remembers} autres vidéos` : "l'autre vidéo"} de ce client.`,
          )}
      </p>
      {entries.length > 0 && (
        <ol className="mt-4 flex flex-col gap-4">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-col gap-1.5">
              {e.kind === "revised" && (
                <>
                  <Bubble who={studio(e)} side="right">{e.request}</Bubble>
                  <Bubble who={t("Scriptwriter", "Scénariste")} side="left">{e.reply ?? t("Done.", "Terminé.")}</Bubble>
                  {meta(e, "start")}
                </>
              )}
              {e.kind === "client" && (
                <>
                  <Bubble who={`${e.created_by ? names.get(e.created_by) ?? t("Client", "Client") : t("Client", "Client")} · client`} side="right">{e.request}</Bubble>
                  {meta(e, "end")}
                </>
              )}
              {e.kind === "written" && (
                <>
                  {e.request && <Bubble who={studio(e)} side="right">{e.request}</Bubble>}
                  <Bubble who={t("Scriptwriter", "Scénariste")} side="left">{e.reply ? t(`New version: ${e.reply}`, `Nouvelle version : ${e.reply}`) : t("Wrote this version.", "A écrit cette version.")}</Bubble>
                  {meta(e, "start")}
                </>
              )}
              {e.kind === "pasted" && (
                <>
                  <p className="self-center text-xs text-muted">
                    {studio(e)} {t("pasted the studio's script", "a collé le script du studio")}
                    {e.request ? t(`: “${e.request}”`, ` : « ${e.request} »`) : ""}
                  </p>
                  {e.reply && <Bubble who={t("Scriptwriter", "Scénariste")} side="left">{e.reply}</Bubble>}
                  {meta(e, e.reply ? "start" : "center")}
                </>
              )}
              {e.kind === "edited" && (
                <>
                  <p className="self-center text-xs text-muted">{e.created_by ? t(`${studio(e)} edited it by hand`, `${studio(e)} l'a modifié à la main`) : t("The script before these changes", "Le script avant ces modifications")}</p>
                  {meta(e, "center")}
                </>
              )}
              {e.kind === "restored" && (
                <>
                  <p className="self-center text-xs text-muted">
                    {studio(e)} {t("went back to", "est revenu à")} {restoredAt(e)}
                  </p>
                  {meta(e, "center")}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      <ReviseScriptForm videoId={videoId} clientNote={clientNote} approvedByClient={approvedByClient} />
    </div>
  );
}

function Bubble({ who, side, children }: { who: string; side: "left" | "right"; children: ReactNode }) {
  return (
    <div
      className={cx(
        "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
        side === "right" ? "self-end rounded-br-md bg-accent-soft text-ink" : "self-start rounded-bl-md bg-surface-2 text-ink-2",
      )}
    >
      <div className="mb-0.5 text-[11px] font-medium text-muted">{who}</div>
      <p className="whitespace-pre-wrap">{children}</p>
    </div>
  );
}
