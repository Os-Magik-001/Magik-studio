import { getBrand, requireApp } from "@/lib/brand-server";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { answeredCount, QUESTIONS, readAnswers } from "@/lib/questionnaire";
import { asCharte, asDesignBrief, asFindings, asPillars, asPlan, asReels, asReferenceBreakdown, asShootPlan, asSoundReport, asTrendAudio } from "@/lib/agent-types";
import { ROSTER } from "@/lib/agent-roster";
import { agencySkills, type AgentKey } from "@/lib/skills";
import { kickQueue } from "@/lib/production";
import { PLATFORM_LABEL, type ReferencePlatform } from "@/lib/reference-links";
import { parseShotList } from "@/lib/workflow";
import { AutoRefresh } from "@/components/auto-refresh";
import { EmptyState, LinkButton, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { AgentHud, type HudEvent, type HudLink, type HudNode, type NodeId, type NodeState } from "@/components/agents/hud";
import { DesignBriefView, FindingsView, ShootPlanView, SoundView, StrategyView } from "@/components/agents/views";
import { StudioAgents } from "@/components/agents/studio-agents";
import { WindowPage } from "@/components/desktop/window-page";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import { l, plural, type L } from "@/lib/i18n";
import { VERSION_STATUS_LABEL } from "@/lib/workflow";
import { progressText } from "@/lib/progress";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Agents", "Agents") };
}

const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
// The names in the comm log, in capitals.
const WHO: Record<string, L> = {
  client: l("CLIENT", "CLIENT"),
  studio: l("STUDIO", "STUDIO"),
  strategist: l("STRATEGIST", "STRATÈGE"),
  brandStrategist: l("BRAND STRATEGIST", "STRATÈGE DE MARQUE"),
  researcher: l("RESEARCHER", "CHERCHEUR"),
  planner: l("PLANNER", "PLANIFICATEUR"),
  contentPlanner: l("CONTENT PLANNER", "PLANIFICATEUR"),
  scriptwriter: l("SCRIPTWRITER", "SCÉNARISTE"),
  references: l("REFERENCES", "RÉFÉRENCES"),
  motion: l("MOTION DIRECTOR", "DIRECTEUR MOTION"),
  engine: l("ENGINE", "MOTEUR"),
  editEngine: l("EDIT ENGINE", "MOTEUR DE MONTAGE"),
  videographer: l("VIDEOGRAPHER", "VIDÉASTE"),
  sound: l("SOUND DESIGNER", "CONCEPTEUR SONORE"),
  video: l("VIDEO", "VIDÉO"),
};
const JOB_SOURCE: Record<string, L> = { launch: l("Edit", "Montage"), editor_fix: l("Editor fixes", "Corrections du monteur"), client_changes: l("Client changes", "Changements du client") };
const JOB_STATUS: Record<string, L> = { queued: l("queued", "en file"), running: l("editing", "en montage"), done: l("done", "terminé"), failed: l("failed", "échoué"), cancelled: l("cancelled", "annulé") };
// Something that happened in the last two minutes fires a burst on its track.
const isFresh = (iso: string) => Date.now() - Date.parse(iso) < 120_000;
const busy = (status?: string | null) => status === "queued" || status === "running";

// Mission control: the agents, the references, the videographer and the edit engine for one
// client (and one of their videos), read live from the database.
export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ client?: string; video?: string }> }) {
  const t = await getT();
  await requireApp("agents");
  const viewer = await requireRole("admin", "editor");
  // "3 ideas" / "3 idées", in the viewer's language.
  const count = (n: number, one: L, many: L) => `${n} ${plural(t.lang, n, one, many)}`;
  const who = (...names: (keyof typeof WHO)[]) => names.map((k) => t(WHO[k])).join(" → ");
  const oops = (e: string | null | undefined) => friendlyError(e, t.lang) ?? t("unknown error", "erreur inconnue");
  const platform = (p: string) => (PLATFORM_LABEL[p as ReferencePlatform] ? t(PLATFORM_LABEL[p as ReferencePlatform]) : p);
  // ": " in English, " : " in French.
  const sep = t(": ", " : ");
  const madeBy = (m: string) => (m === "claude" ? t("edit engine", "moteur de montage") : t("editor", "monteur"));
  const { client: clientParam, video: videoParam } = await searchParams;
  const supabase = await createClient();
  const [{ data: clients }, faces] = await Promise.all([supabase.from("clients").select("id, name").order("name"), clientFaces()]);
  if (!clients?.length) {
    return (
      <WindowPage>
        <PageHeader title={t("Agents", "Agents")} />
        <EmptyState title={t("No clients yet", "Aucun client")}>{t("Add a client to see their agents at work.", "Ajoutez un client pour voir ses agents au travail.")}</EmptyState>
      </WindowPage>
    );
  }
  const client = clients.find((c) => c.id === clientParam) ?? clients[0];

  const [{ data: form }, { data: strategy }, { data: reports }, { data: videos }, { data: kit }, { data: allRefs }, { data: runs }, library] = await Promise.all([
    supabase.from("brand_questionnaires").select("answers, updated_at").eq("client_id", client.id).maybeSingle(),
    supabase.from("brand_strategies").select("*").eq("client_id", client.id).maybeSingle(),
    supabase
      .from("trend_reports")
      .select("id, status, hashtags, accounts, progress, error, created_at, started_at, finished_at, findings, reels, audio")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("videos").select("id, title, status, footage_complete_at, created_at").eq("client_id", client.id).eq("internal", false).order("created_at", { ascending: false }),
    supabase.from("brand_kits").select("style_rules, graphics").eq("client_id", client.id).maybeSingle(),
    supabase
      .from("reference_videos")
      .select("id, video_id, url, platform, focus, note, status, progress, error, watched, title, owner, analysis, created_at, finished_at")
      .eq("client_id", client.id)
      .order("created_at"),
    supabase.from("agent_runs").select("id, agent, status, progress, error, video_id, output, created_at, started_at, finished_at").eq("client_id", client.id).order("created_at", { ascending: false }).limit(60),
    agencySkills(),
  ]);
  await kickQueue();
  const video = (videos ?? []).find((v) => v.id === videoParam) ?? videos?.[0] ?? null;
  // The references this video's agents work from: its own and the client's.
  const refs = (allRefs ?? []).filter((r) => !r.video_id || r.video_id === video?.id);
  const refsDone = refs.filter((r) => r.status === "done");
  const refsPending = refs.filter((r) => r.status === "queued" || r.status === "running");
  const [{ data: script }, { data: footage }, { data: jobs }, { data: versions }, { data: asks }] = video
    ? await Promise.all([
        supabase.from("scripts").select("body, shot_list, shoot_plan, edit_prompt, updated_at, design_brief, design_templates").eq("video_id", video.id).maybeSingle(),
        supabase.from("footage").select("file_name, created_at").eq("video_id", video.id).order("created_at"),
        supabase.from("edit_jobs").select("id, source, status, progress, error, created_at, started_at, finished_at").eq("video_id", video.id).order("created_at"),
        supabase.from("versions").select("number, status, made_by, created_at, sound").eq("video_id", video.id).order("number"),
        supabase.from("script_revisions").select("kind, request, reply, created_at").eq("video_id", video.id).in("kind", ["revised", "client"]).order("created_at"),
      ])
    : [{ data: null }, { data: null }, { data: null }, { data: null }, { data: null }];

  // ------------------------------------------------------------ state of each card
  const skills = (agent: AgentKey) => library.filter((s) => s.agents.includes(agent)).map((s) => ({ name: s.name, description: s.description }));
  const answers = readAnswers(form?.answers);
  const answered = answeredCount(answers);
  const latestReport = reports?.[0] ?? null;
  const doneReport = (reports ?? []).find((r) => r.status === "done") ?? null;
  const findings = asFindings(doneReport?.findings);
  const reels = asReels(doneReport?.reels);
  const trendAudio = asTrendAudio(doneReport?.audio);
  const scored = [...(versions ?? [])].reverse().find((v) => asSoundReport(v.sound));
  const sound = asSoundReport(scored?.sound);
  const charte = asCharte(strategy?.charte);
  const shootPlan = asShootPlan(script?.shoot_plan);
  const shots = parseShotList(script?.shot_list);
  const openJob = (jobs ?? []).find((j) => j.status === "queued" || j.status === "running");
  const scoring = !!openJob?.progress && /sound designer/i.test(openJob.progress);
  const designBrief = asDesignBrief(script?.design_brief);
  const designed = kit?.graphics === "designed" || !!script?.design_templates?.length;
  const drawing = !!openJob?.progress && /design|graphics/i.test(openJob.progress);
  const lastJob = jobs?.at(-1);
  const researching = busy(latestReport?.status);
  const plays = reels.reduce((a, r) => a + Math.max(0, r.plays ?? 0), 0);
  const runsOf = (agent: string) => (runs ?? []).filter((r) => r.agent === agent);
  const strategistRun = runsOf("strategist")[0] ?? null;
  const plannerRun = runsOf("planner")[0] ?? null;
  const planRun = runsOf("planner").find((r) => r.status === "done") ?? null;
  const monthPlan = asPlan(planRun?.output);
  const created = monthPlan?.ideas.filter((i) => i.video_id).length ?? 0;
  const writers = runsOf("scriptwriter");
  const writing = writers.filter((r) => busy(r.status));
  const writingNow = writing.find((r) => r.status === "running");
  const lastWrite = writers[0] ?? null;

  const st = (working: boolean, done: boolean, failed = false): NodeState => (working ? "busy" : failed ? "failed" : done ? "done" : "idle");
  const nodes: HudNode[] = [
    { id: "client", kind: t("Input", "Entrée"), title: t("Client", "Client"), role: t("The brand questionnaire, answered during onboarding.", "Le questionnaire de marque, rempli à l'accueil client."), meta: t(`${answered} of ${QUESTIONS.length} answers`, `${answered} ${answered > 1 ? "réponses" : "réponse"} sur ${QUESTIONS.length}`), state: st(false, answered >= 4) },
    {
      id: "refs",
      kind: t("Input", "Entrée"),
      title: t("References", "Références"),
      role: t("Reels and videos the studio picked: the look to match.", "Reels et vidéos choisis par le studio : le style à suivre."),
      meta: refs.length ? `${count(refs.length, l("reference", "référence"), l("references", "références"))} · ${count(refsDone.filter((r) => r.watched).length, l("watched", "regardée"), l("watched", "regardées"))}` : t("none yet", "aucune"),
      state: st(refsPending.length > 0, refsDone.length > 0, refs.length > 0 && refs.every((r) => r.status === "failed")),
      progress: progressText(refsPending.find((r) => r.status === "running")?.progress, t.lang) ?? (refsPending.length ? t("Waiting for the edit engine", "En attente du moteur de montage") : null),
    },
    {
      id: "strategist",
      kind: "Agent 01",
      title: t(ROSTER.strategist.name),
      role: t(ROSTER.strategist.does),
      meta: strategy ? (strategy.niche ?? t("strategy ready", "stratégie prête")) : answered >= 4 ? t("ready to start", "prêt à commencer") : t("waiting for the answers", "en attente des réponses"),
      state: st(busy(strategistRun?.status), !!strategy, !strategy && strategistRun?.status === "failed"),
      progress: busy(strategistRun?.status) ? (progressText(strategistRun?.progress, t.lang) ?? t("Starting", "Démarrage")) : null,
      skills: skills("strategist"),
    },
    {
      id: "researcher",
      kind: "Agent 02",
      title: t(ROSTER.researcher.name),
      role: t(ROSTER.researcher.does),
      meta: doneReport ? `${count(reels.length, l("reel", "reel"), l("reels", "reels"))} · ${compact(plays)} ${t("plays", "vues")}` : strategy ? t("ready to search", "prêt à chercher") : t("waiting for the strategy", "en attente de la stratégie"),
      state: st(researching, !!doneReport, latestReport?.status === "failed"),
      progress: researching ? (progressText(latestReport?.progress, t.lang) ?? t("Waiting for the edit engine", "En attente du moteur de montage")) : null,
      skills: skills("researcher"),
    },
    {
      id: "planner",
      kind: "Agent 03",
      title: t(ROSTER.planner.name),
      role: t(ROSTER.planner.does),
      meta: monthPlan ? `${count(monthPlan.ideas.length, l("idea", "idée"), l("ideas", "idées"))} · ${count(created, l("video made", "vidéo créée"), l("videos made", "vidéos créées"))}` : strategy ? t("ready to plan", "prêt à planifier") : t("waiting for the strategy", "en attente de la stratégie"),
      state: st(busy(plannerRun?.status), !!monthPlan, !monthPlan && plannerRun?.status === "failed"),
      progress: busy(plannerRun?.status) ? (progressText(plannerRun?.progress, t.lang) ?? t("Starting", "Démarrage")) : null,
      skills: skills("planner"),
    },
    {
      id: "scriptwriter",
      kind: "Agent 04",
      title: t(ROSTER.scriptwriter.name),
      role: t(ROSTER.scriptwriter.does),
      meta: shootPlan ? `${count(shootPlan.scenes.length, l("scene", "scène"), l("scenes", "scènes"))} · ${Math.round(shootPlan.length_seconds)} s` : script?.body.trim() ? t("script only", "script seulement") : t("waiting for a brief", "en attente d'un brief"),
      state: st(writing.length > 0, !!script?.edit_prompt, !writing.length && lastWrite?.status === "failed"),
      progress: writing.length ? `${progressText(writingNow?.progress, t.lang) ?? t("Writing", "Écriture")}${sep}${count(writing.length, l("script to go", "script restant"), l("scripts to go", "scripts restants"))}` : null,
      skills: skills("scriptwriter"),
    },
    {
      id: "motion",
      kind: "Agent 05",
      title: t(ROSTER.motion.name),
      role: t(ROSTER.motion.does),
      meta: designBrief ? count(designBrief.scenes.length, l("scene designed", "scène conçue"), l("scenes designed", "scènes conçues")) : designed ? t("waiting for the script", "en attente du script") : t("engine templates", "modèles du moteur"),
      state: st(drawing, !!designBrief),
      progress: drawing ? progressText(openJob?.progress, t.lang) : null,
      skills: skills("motion"),
    },
    {
      id: "shoot",
      kind: t("Human", "Humain"),
      title: t("Videographer", "Vidéaste"),
      role: t("Shoots from the shoot plan and drops the footage.", "Tourne selon le plan de tournage et dépose les images."),
      meta: footage?.length ? count(footage.length, l("file", "fichier"), l("files", "fichiers")) : count(shots.length, l("shot to get", "plan à tourner"), l("shots to get", "plans à tourner")),
      state: st(!!footage?.length && !video?.footage_complete_at, !!video?.footage_complete_at),
    },
    {
      id: "engine",
      kind: t("Engine", "Moteur"),
      title: t(ROSTER.engine.name),
      role: t(ROSTER.engine.does),
      meta: openJob ? t("editing", "en montage") : versions?.length ? t(`v${versions.at(-1)!.number} rendered`, `v${versions.at(-1)!.number} exportée`) : t("waiting for footage", "en attente des images"),
      state: st(!!openJob, !!versions?.length, !openJob && lastJob?.status === "failed"),
      progress: openJob ? (progressText(openJob.progress, t.lang) ?? t("Queued", "En file")) : null,
      skills: skills("editor"),
    },
    {
      id: "sound",
      kind: "Agent 06",
      title: t(ROSTER.sound.name),
      role: `${t(ROSTER.sound.does)} ${t("It also reads the research's trending sounds.", "Il lit aussi les sons tendance de la recherche.")}`,
      meta: sound ? (sound.track ? sound.track.title : t("dialogue only", "dialogue seulement")) : trendAudio.length ? count(trendAudio.length, l("trending sound in", "son tendance reçu"), l("trending sounds in", "sons tendance reçus")) : t("waiting for a cut", "en attente d'un montage"),
      state: st(scoring, !!sound),
      progress: scoring ? progressText(openJob?.progress, t.lang) : null,
      skills: skills("sound"),
    },
    {
      id: "video",
      kind: t("Output", "Sortie"),
      title: t("Video", "Vidéo"),
      role: video?.title ?? t("No video yet", "Aucune vidéo"),
      meta: versions?.length ? `v${versions.at(-1)!.number} · ${t(VERSION_STATUS_LABEL[versions.at(-1)!.status])}` : video ? video.title : "—",
      state: st(false, !!versions?.length),
    },
  ];
  const links: HudLink[] = [
    { id: "client-strategist", label: t("info", "infos"), active: answered > 0 },
    { id: "strategist-researcher", label: strategy ? strategy.keywords.slice(0, 2).map((k) => `#${k}`).join(" ") || t("hashtags", "mots-clics") : t("hashtags", "mots-clics"), active: !!latestReport },
    { id: "strategist-planner", label: t("pillars + goals", "piliers + objectifs"), active: !!strategy && !!monthPlan },
    { id: "researcher-planner", label: findings ? count(findings.ideas.length, l("idea that works", "idée qui fonctionne"), l("ideas that work", "idées qui fonctionnent")) : t("what works", "ce qui fonctionne"), hot: true, active: !!findings && !!monthPlan },
    { id: "researcher-scriptwriter", label: findings ? count(findings.hooks.length, l("hook", "accroche"), l("hooks", "accroches")) : t("hooks + structures", "accroches + structures"), hot: true, active: !!findings && !!script?.body.trim() },
    { id: "planner-scriptwriter", label: created ? count(created, l("brief", "brief"), l("briefs", "briefs")) : t("briefs", "briefs"), active: created > 0 },
    { id: "refs-scriptwriter", label: refsDone.length ? count(refsDone.length, l("breakdown", "analyse"), l("breakdowns", "analyses")) : t("breakdowns", "analyses"), hot: true, active: refsDone.length > 0 && !!script?.body.trim() },
    { id: "refs-motion", label: t("look to match", "style à suivre"), active: refsDone.length > 0 && !!designBrief },
    { id: "scriptwriter-motion", label: t("script", "script"), active: !!designBrief },
    { id: "scriptwriter-shoot", label: t("shoot plan", "plan de tournage"), active: !!shootPlan },
    { id: "scriptwriter-engine", label: t("edit prompt", "prompt de montage"), hot: true, active: !!script?.edit_prompt },
    { id: "motion-engine", label: designBrief ? count(designBrief.scenes.length, l("design prompt", "prompt de design"), l("design prompts", "prompts de design")) : t("design prompts", "prompts de design"), hot: true, active: !!designBrief },
    { id: "shoot-engine", label: t("footage", "images"), active: !!footage?.length },
    { id: "sound-engine", label: t("music + effects", "musique + effets"), hot: true, active: !!sound },
    { id: "engine-video", label: t("render", "rendu"), active: !!versions?.length },
  ];

  // ------------------------------------------------------------ the comm log, from timestamps
  const short = (s: string | null, n = 160) => ((s ?? "").length > n ? `${s!.slice(0, n - 1)}…` : (s ?? ""));
  const events: HudEvent[] = [];
  const failed = (e: string | null | undefined) => `${t("Failed", "Échec")}${sep}${oops(e)}`;
  if (form) events.push({ at: form.updated_at, who: who("client", "strategist"), msg: count(answered, l("questionnaire answer", "réponse au questionnaire"), l("questionnaire answers", "réponses au questionnaire")), link: "client-strategist" });
  for (const r of [...runsOf("strategist")].reverse()) {
    if (r.status === "failed" && r.finished_at) events.push({ at: r.finished_at, who: who("brandStrategist"), msg: failed(r.error), tone: "bad" });
  }
  if (strategy) {
    events.push({ at: strategy.updated_at, who: who("strategist", "researcher"), msg: `${t("Niche", "Niche")}${sep}${strategy.niche}`, link: "strategist-researcher" });
    events.push({ at: strategy.updated_at, who: who("strategist", "planner"), msg: `${t("Charte graphique", "Charte graphique")} + ${count(asPillars(strategy.pillars).length, l("content pillar", "pilier de contenu"), l("content pillars", "piliers de contenu"))}`, link: "strategist-planner" });
  }
  for (const r of [...(reports ?? [])].reverse()) {
    const q = [...r.hashtags.map((h) => `#${h}`), ...r.accounts.map((a) => `@${a}`)].join(" ");
    events.push({ at: r.created_at, who: who("studio", "researcher"), msg: `${t("Research requested", "Recherche demandée")}${sep}${q}` });
    if (r.started_at) events.push({ at: r.started_at, who: who("researcher"), msg: `${t("Searching Instagram", "Recherche sur Instagram")}${sep}${q}`, link: "strategist-researcher" });
    if (r.status === "done" && r.finished_at) {
      const f = asFindings(r.findings);
      events.push({ at: r.finished_at, who: who("researcher"), msg: count(asReels(r.reels).length, l("top reel watched", "meilleur reel regardé"), l("top reels watched", "meilleurs reels regardés")) });
      if (f)
        events.push({
          at: r.finished_at,
          who: who("researcher", "scriptwriter"),
          msg: `${count(f.hooks.length, l("hook", "accroche"), l("hooks", "accroches"))}, ${count(f.structures.length, l("structure", "structure"), l("structures", "structures"))}, ${count(f.ideas.length, l("idea", "idée"), l("ideas", "idées"))}`,
          link: "researcher-scriptwriter",
        });
    }
    if (r.status === "failed" && r.finished_at) events.push({ at: r.finished_at, who: who("researcher"), msg: failed(r.error), tone: "bad" });
  }
  for (const r of [...runsOf("planner")].reverse()) {
    const p = asPlan(r.output);
    if (r.status === "done" && r.finished_at && p) events.push({ at: r.finished_at, who: who("planner", "studio"), msg: `${count(p.ideas.length, l("video idea", "idée de vidéo"), l("video ideas", "idées de vidéos"))} ${t("for", "pour")} ${p.month}`, link: "researcher-planner" });
    if (r.status === "failed" && r.finished_at) events.push({ at: r.finished_at, who: who("contentPlanner"), msg: failed(r.error), tone: "bad" });
  }
  const titleOf = new Map((videos ?? []).map((v) => [v.id, v.title]));
  for (const r of [...writers].reverse()) {
    const title = titleOf.get(r.video_id ?? "") ?? t("a video", "une vidéo");
    if (r.status === "done" && r.finished_at) events.push({ at: r.finished_at, who: who("scriptwriter"), msg: `${t("Script ready", "Script prêt")}${sep}${title}`, link: "planner-scriptwriter" });
    if (r.status === "failed" && r.finished_at) events.push({ at: r.finished_at, who: who("scriptwriter"), msg: `${t(`Couldn't write ${title}`, `Impossible d'écrire ${title}`)}${sep}${oops(r.error)}`, tone: "bad" });
  }
  for (const r of refs) {
    const name = [platform(r.platform), r.owner].filter(Boolean).join(" ");
    events.push({ at: r.created_at, who: who("studio", "references"), msg: `${name}${r.note ? `${sep}${short(r.note, 90)}` : ""}` });
    if (r.status === "done" && r.finished_at) {
      const b = asReferenceBreakdown(r.analysis);
      events.push({ at: r.finished_at, who: who("references", "scriptwriter"), msg: b ? `${t(`${name} broken down`, `${name} analysé`)}${sep}${short(b.summary, 120)}` : `${name}${sep}${friendlyError(r.error, t.lang) ?? t("link only", "lien seulement")}`, link: "refs-scriptwriter" });
    }
    if (r.status === "failed" && r.finished_at) events.push({ at: r.finished_at, who: who("references"), msg: `${t(`Couldn't watch ${name}`, `Impossible de regarder ${name}`)}${sep}${oops(r.error)}`, tone: "bad" });
  }
  if (designBrief) events.push({ at: designBrief.written_at, who: who("motion", "engine"), msg: `${count(designBrief.scenes.length, l("design prompt", "prompt de design"), l("design prompts", "prompts de design"))}${sep}${designBrief.concept}`, link: "motion-engine" });
  if (script?.edit_prompt) {
    const shotCount = count(shots.length, l("shot", "plan"), l("shots", "plans"));
    events.push({ at: script.updated_at, who: who("scriptwriter", "videographer"), msg: shootPlan ? `${count(shootPlan.scenes.length, l("scene", "scène"), l("scenes", "scènes"))}, ${shotCount}` : shotCount, link: "scriptwriter-shoot" });
    events.push({ at: script.updated_at, who: who("scriptwriter", "engine"), msg: t(`Edit prompt (${script.edit_prompt.split(/\s+/).length} words)`, `Prompt de montage (${script.edit_prompt.split(/\s+/).length} mots)`), link: "scriptwriter-engine" });
  }
  for (const a of asks ?? []) {
    if (a.kind === "client") events.push({ at: a.created_at, who: who("client", "scriptwriter"), msg: `${t("Changes asked", "Changements demandés")}${sep}${short(a.request)}` });
    else {
      events.push({ at: a.created_at, who: who("studio", "scriptwriter"), msg: `${t("Change request", "Demande de changement")}${sep}${short(a.request)}` });
      if (a.reply) events.push({ at: a.created_at, who: who("scriptwriter"), msg: short(a.reply) });
    }
  }
  if (footage?.length) events.push({ at: footage[0].created_at, who: who("videographer", "engine"), msg: `${t("Footage", "Images")}${sep}${count(footage.length, l("file", "fichier"), l("files", "fichiers"))} (${t("first", "premier")}${sep}${footage[0].file_name})`, link: "shoot-engine" });
  if (video?.footage_complete_at) events.push({ at: video.footage_complete_at, who: who("videographer", "engine"), msg: t("All footage is in: start the edit", "Toutes les images sont là : début du montage"), link: "shoot-engine" });
  for (const j of jobs ?? []) {
    events.push({ at: j.created_at, who: who("editEngine"), msg: t(`${t(JOB_SOURCE[j.source] ?? JOB_SOURCE.client_changes)} queued`, `${t(JOB_SOURCE[j.source] ?? JOB_SOURCE.client_changes)} en file`) });
    if (j.started_at) events.push({ at: j.started_at, who: who("editEngine"), msg: t("Editing", "Montage en cours") });
    if (j.finished_at && j.status === "failed") events.push({ at: j.finished_at, who: who("editEngine"), msg: `${t("Failed", "Échec")}${sep}${friendlyError(j.error, t.lang) ?? ""}`, tone: "bad" });
  }
  for (const v of versions ?? []) {
    const s = asSoundReport(v.sound);
    if (s)
      events.push({
        at: v.created_at,
        who: who("sound", "engine"),
        msg: `${s.track ? `${t(`"${s.track.title}"`, `« ${s.track.title} »`)} (${s.track.library})` : t("No music", "Aucune musique")}, ${count(s.sfx.length, l("effect", "effet"), l("effects", "effets"))}${s.trend ? t(`, post with "${s.trend.title}"`, `, à publier avec « ${s.trend.title} »`) : ""}`,
        link: "sound-engine",
      });
    events.push({ at: v.created_at, who: who("engine", "video"), msg: t(`v${v.number} ready (${madeBy(v.made_by)})`, `v${v.number} prête (${madeBy(v.made_by)})`), link: "engine-video" });
  }
  events.sort((a, b) => a.at.localeCompare(b.at));
  for (const e of events) e.fresh = isFresh(e.at);

  // ------------------------------------------------------------ now, or what's next
  const now = nodes.filter((n) => n.state === "busy").map((n) => ({ who: n.title, text: `${n.progress ?? t("working", "au travail")}…`, busy: true }));
  if (!now.length) {
    const next = !strategy
      ? answered >= 4
        ? t("Start production on the client's page.", "Lancez la production sur la page du client.")
        : t("Waiting for the client's answers.", "En attente des réponses du client.")
      : !monthPlan && !(videos ?? []).length
        ? t("Plan the month on the client's Production page.", "Planifiez le mois dans la page Production du client.")
        : !script?.body.trim()
          ? t("Write the scripts on the client's Production page.", "Écrivez les scripts dans la page Production du client.")
          : !versions?.length
            ? t("Shoot: the edit starts once the footage is complete.", "Tournez : le montage démarre quand les images sont complètes.")
            : t("All quiet. Every agent is waiting for its next job.", "Tout est calme. Chaque agent attend sa prochaine tâche.");
    now.push({ who: t("Next", "Ensuite"), text: next, busy: false });
  }

  // ------------------------------------------------------------ panels
  // A studio that turned the Sound app off gets no link to it.
  const soundOn = !(await getBrand()).hiddenApps.includes("sounds");
  const brandLink = `/clients/${client.id}/brand`;
  const productionLink = `/clients/${client.id}/production`;
  const empty = (title: string, body: string, href?: string, action?: string) => (
    <EmptyState title={title}>
      {body}{" "}
      {href && action && (
        <Link href={href} className="text-accent">
          {action}
        </Link>
      )}
    </EmptyState>
  );
  const panels: Partial<Record<NodeId, ReactNode>> = {
    refs: refs.length ? (
      <div className="flex flex-col gap-3 text-sm">
        <ul className="flex flex-col gap-3">
          {refs.map((r) => {
            const b = asReferenceBreakdown(r.analysis);
            return (
              <li key={r.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{[platform(r.platform), r.owner].filter(Boolean).join(" · ")}</span>
                  <span className="text-xs text-muted">{r.video_id ? t("this video", "cette vidéo") : t("all videos", "toutes les vidéos")}</span>
                  <a href={r.url} target="_blank" rel="noreferrer" className="ml-auto text-xs text-accent hover:underline">
                    {t("Open", "Ouvrir")}
                  </a>
                </div>
                {r.note && <p className="mt-1 text-xs text-ink-2">{r.note}</p>}
                <p className={cx("mt-1 text-xs", r.status === "failed" ? "text-danger" : r.status === "done" ? "text-muted" : "text-accent")}>
                  {r.status === "queued"
                    ? t("Waiting for the engine", "En attente du moteur")
                    : r.status === "running"
                      ? `${progressText(r.progress, t.lang) ?? t("Watching it", "Visionnage")}…`
                      : r.status === "failed"
                        ? friendlyError(r.error, t.lang)
                        : b
                          ? b.summary
                          : (friendlyError(r.error, t.lang) ?? t("Link only", "Lien seulement"))}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted">{t("The scriptwriter and the motion director read each breakdown.", "Le scénariste et le directeur motion lisent chaque analyse.")}</p>
        {video && (
          <LinkButton href={`/videos/${video.id}#brief`} size="sm">
            {t("Add a reference", "Ajouter une référence")}
          </LinkButton>
        )}
      </div>
    ) : (
      empty(t("No references yet", "Aucune référence"), t("Add reels this video should feel like, on the video or client page.", "Ajoutez des reels dont cette vidéo doit s'inspirer, sur la page de la vidéo ou du client."), video ? `/videos/${video.id}#brief` : `/clients/${client.id}`, t("Add one", "En ajouter une"))
    ),
    client: answered ? (
      <dl className="flex flex-col gap-2 text-sm">
        {QUESTIONS.filter((q) => answers[q.key]).map((q) => (
          <div key={q.key}>
            <dt className="text-xs text-muted">{t(q.label)}</dt>
            <dd className="text-ink-2">{answers[q.key]}</dd>
          </div>
        ))}
      </dl>
    ) : (
      empty(t("No answers yet", "Aucune réponse"), t("The client answers during onboarding, or you can.", "Le client répond à l'accueil client, ou vous pouvez le faire."), brandLink, t("Open the questionnaire", "Ouvrir le questionnaire"))
    ),
    strategist: strategy ? (
      <StrategyView niche={strategy.niche} keywords={strategy.keywords} accounts={strategy.reference_accounts} business={strategy.business} audience={strategy.audience} needs={strategy.needs} pillars={asPillars(strategy.pillars)} charte={charte} />
    ) : (
      empty(t("Not run yet", "Pas encore lancé"), answered >= 4 ? t("The questionnaire is ready.", "Le questionnaire est prêt.") : t("It needs at least 4 answers first.", "Il faut d'abord au moins 4 réponses."), productionLink, t("Start production", "Lancer la production"))
    ),
    researcher: findings ? (
      <div className="flex flex-col gap-4">
        {latestReport && (
          <p className="text-[13px] text-muted">
            {t("Searched on Instagram, top 10 reels by reach:", "Recherche sur Instagram, 10 meilleurs reels par portée :")} {[...latestReport.hashtags.map((h) => `#${h}`), ...latestReport.accounts.map((a) => `@${a}`)].join(" ")}
          </p>
        )}
        <FindingsView findings={findings} reels={reels} audio={trendAudio} />
      </div>
    ) : researching ? (
      <p className="text-sm text-ink-2">{progressText(latestReport?.progress, t.lang) ?? t("Waiting for the edit engine.", "En attente du moteur de montage.")}</p>
    ) : (
      empty(
        latestReport?.status === "failed" ? t("The last run failed", "La dernière recherche a échoué") : t("No research yet", "Aucune recherche"),
        friendlyError(latestReport?.error, t.lang) ?? t("It starts by itself after the strategy.", "Elle démarre d'elle-même après la stratégie."),
        productionLink,
        t("Open", "Ouvrir"),
      )
    ),
    planner: monthPlan ? (
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-ink-2">{monthPlan.summary}</p>
        <ol className="flex flex-col gap-2">
          {monthPlan.ideas.map((idea, i) => (
            <li key={i} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-medium text-ink">{idea.title}</span>
                <span className="text-xs text-muted">
                  {idea.pillar} · {Math.round(idea.length_seconds)} s
                </span>
                {idea.video_id && (
                  <Link href={`/videos/${idea.video_id}`} className="ml-auto text-xs text-accent hover:underline">
                    {t("Open the video", "Ouvrir la vidéo")}
                  </Link>
                )}
              </div>
              <p className="mt-1 text-xs text-ink-2">
                {t("Hook: ", "Accroche : ")}
                {idea.hook}
              </p>
            </li>
          ))}
        </ol>
        <LinkButton href={productionLink} size="sm">
          {t("Turn ideas into videos", "Transformer les idées en vidéos")}
        </LinkButton>
      </div>
    ) : busy(plannerRun?.status) ? (
      <p className="text-sm text-ink-2">{progressText(plannerRun?.progress, t.lang) ?? t("Planning", "Planification")}…</p>
    ) : (
      empty(
        plannerRun?.status === "failed" ? t("The last plan failed", "Le dernier plan a échoué") : t("No plan yet", "Aucun plan"),
        friendlyError(plannerRun?.error, t.lang) ?? t("It plans the month from the strategy and the research.", "Il planifie le mois à partir de la stratégie et de la recherche."),
        productionLink,
        t("Plan the month", "Planifier le mois"),
      )
    ),
    scriptwriter:
      script?.body.trim() && video ? (
        <div className="flex flex-col gap-4">
          {writing.length > 0 && <p className="text-sm text-accent">{count(writing.length, l("script in progress", "script en cours"), l("scripts in progress", "scripts en cours"))} {t("for this client.", "pour ce client.")}</p>}
          {shootPlan && <ShootPlanView plan={shootPlan} />}
          {script.edit_prompt && (
            <div>
              <div className="kicker mb-2">{t("Edit prompt → engine", "Prompt de montage → moteur")}</div>
              <pre className="rounded-xl bg-black/40 p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-[#c6f0ff]">{script.edit_prompt}</pre>
            </div>
          )}
          <LinkButton href={`/videos/${video.id}#script`} size="sm">
            {t("Read the script", "Lire le script")}
          </LinkButton>
        </div>
      ) : (
        empty(
          writing.length ? count(writing.length, l("script in progress", "script en cours"), l("scripts in progress", "scripts en cours")) : t("No script yet", "Aucun script"),
          video ? t("Write the scripts from the client's Production page or the video page.", "Écrivez les scripts depuis la page Production du client ou la page de la vidéo.") : t("Create the videos first: plan the month on the client's page.", "Créez d'abord les vidéos : planifiez le mois sur la page du client."),
          video ? productionLink : `/clients/${client.id}`,
          t("Open", "Ouvrir"),
        )
      ),
    sound: sound ? (
      <div className="flex flex-col gap-3">
        <div className="kicker">v{scored?.number}</div>
        <SoundView sound={sound} />
      </div>
    ) : (
      empty(
        t("No cut scored yet", "Aucun montage habillé"),
        t("Once a cut is locked, the sound designer adds the music, the effects and a trending sound.", "Une fois le montage figé, le concepteur sonore ajoute la musique, les effets et un son tendance."),
        soundOn ? "/sounds" : undefined,
        t("See the libraries", "Voir les bibliothèques"),
      )
    ),
    motion: designBrief ? (
      <DesignBriefView brief={designBrief} chosen={script?.design_templates ?? []} />
    ) : (
      empty(
        designed ? t("No design brief yet", "Aucun brief de design") : t("Using the engine's templates", "Modèles du moteur utilisés"),
        designed ? t("The motion director designs the scenes once the script is written.", "Le directeur motion conçoit les scènes dès que le script est écrit.") : t("Choose design templates on a video, or in the client's brand kit.", "Choisissez des modèles de design sur une vidéo ou dans l'identité de marque du client."),
        video ? `/videos/${video.id}` : `/clients/${client.id}`,
        t("Open", "Ouvrir"),
      )
    ),
    shoot: (
      <div className="flex flex-col gap-3 text-sm">
        <div className="kicker">{t("Footage", "Images")}</div>
        {footage?.length ? (
          <ul className="flex flex-col gap-1 text-ink-2">
            {footage.map((f, i) => (
              <li key={i}>{f.file_name}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{t("Nothing uploaded yet.", "Rien de téléversé pour l'instant.")}</p>
        )}
        <p className={cx(video?.footage_complete_at ? "text-success" : "text-muted")}>{video?.footage_complete_at ? t("Marked complete: the edit started.", "Marquées complètes : le montage a démarré.") : t("Not marked complete yet.", "Pas encore marquées complètes.")}</p>
        {shots.length > 0 && (
          <>
            <div className="kicker">{t("Shot list", "Liste des plans")}</div>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-ink-2">
              {shots.map((s, i) => (
                <li key={i} className={s.done ? "text-muted line-through" : ""}>
                  {s.text}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    ),
    engine: (
      <div className="flex flex-col gap-3 text-sm">
        {(jobs ?? []).length ? (
          <ul className="flex flex-col gap-2">
            {[...(jobs ?? [])].reverse().map((j) => (
              <li key={j.id} className="rounded-xl border border-line p-2.5">
                <div className="font-medium text-ink">
                  {t(JOB_SOURCE[j.source] ?? l(j.source, j.source))} · {t(JOB_STATUS[j.status] ?? l(j.status, j.status))}
                </div>
                {j.progress && <div className="text-muted">{progressText(j.progress, t.lang)}</div>}
                {j.error && <div className="text-danger">{friendlyError(j.error, t.lang)}</div>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{t("No edit yet. It starts once the footage is marked complete.", "Aucun montage. Il démarre quand les images sont marquées complètes.")}</p>
        )}
        {kit?.style_rules && (
          <>
            <div className="kicker">{t("Brand rules it follows", "Règles de marque suivies")}</div>
            <p className="text-ink-2">{kit.style_rules}</p>
          </>
        )}
      </div>
    ),
    video: video ? (
      <div className="flex flex-col gap-3 text-sm">
        <ul className="flex flex-col gap-1 text-ink-2">
          {(versions ?? []).map((v) => (
            <li key={v.number}>
              v{v.number} · {t(VERSION_STATUS_LABEL[v.status])} · {madeBy(v.made_by)}
            </li>
          ))}
        </ul>
        <LinkButton href={`/videos/${video.id}`} size="sm">
          {t("Open the video", "Ouvrir la vidéo")}
        </LinkButton>
      </div>
    ) : (
      empty(t("No video yet", "Aucune vidéo"), t("Plan the month on the client's Production page.", "Planifiez le mois dans la page Production du client."), productionLink, t("Open the client", "Ouvrir le client"))
    ),
  };

  const meters = [
    { label: t("Questionnaire", "Questionnaire"), value: `${answered}/${QUESTIONS.length}`, fill: answered / QUESTIONS.length },
    { label: t("Reels studied", "Reels étudiés"), value: String(reels.length), fill: reels.length / 10 },
    { label: t("Ideas planned", "Idées planifiées"), value: String(monthPlan?.ideas.length ?? 0), fill: (monthPlan?.ideas.length ?? 0) / 8 },
    { label: t("Hooks found", "Accroches trouvées"), value: String(findings?.hooks.length ?? 0), fill: (findings?.hooks.length ?? 0) / 8 },
    { label: t("Scenes planned", "Scènes planifiées"), value: String(shootPlan?.scenes.length ?? 0), fill: (shootPlan?.scenes.length ?? 0) / 8 },
    { label: t("Versions", "Versions"), value: String(versions?.length ?? 0), fill: Math.min(1, (versions?.length ?? 0) / 3) },
  ];
  const live = nodes.some((n) => n.state === "busy");

  return (
    <WindowPage>
      <PageHeader
        eyebrow={t("Mission control", "Centre de contrôle")}
        title={t("Agents", "Agents")}
        description={t("Who does what for one client, from brief to video. Click a card for details.", "Qui fait quoi pour un client, du brief à la vidéo. Cliquez sur une carte pour les détails.")}
        actions={
          <>
            <LinkButton href={productionLink}>{t("Production", "Production")}</LinkButton>
            <LinkButton href={brandLink}>{t("Brand & strategy", "Marque et stratégie")}</LinkButton>
          </>
        }
      />
      {live && <AutoRefresh seconds={5} />}
      <nav aria-label={t("Client", "Client")} className="mb-3 flex flex-wrap gap-2">
        {clients.map((c) => (
          <Link key={c.id} href={`/agents?client=${c.id}`} className={cx("flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-[13px]", c.id === client.id ? "bg-accent text-accent-ink" : "bg-white/8 text-ink-2 hover:text-ink")}>
            <PageFace src={faces.get(c.id) ?? null} name={c.name} size={22} />
            {c.name}
          </Link>
        ))}
      </nav>
      <StudioAgents viewer={viewer} client={client} />
      {(videos ?? []).length > 1 && (
        <nav aria-label={t("Video", "Vidéo")} className="mb-4 flex flex-wrap gap-2">
          {(videos ?? []).map((v) => (
            <Link key={v.id} href={`/agents?client=${client.id}&video=${v.id}`} className={cx("rounded-full border px-3 py-1 text-xs", v.id === video?.id ? "border-accent text-accent" : "border-line text-muted hover:text-ink")}>
              {v.title}
            </Link>
          ))}
        </nav>
      )}
      <AgentHud nodes={nodes} links={links} events={events} panels={panels} meters={meters} now={now} swatches={(charte?.palette ?? []).map((c) => c.hex)} />
    </WindowPage>
  );
}
