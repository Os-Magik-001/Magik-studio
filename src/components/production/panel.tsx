import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, ChevronRight, CircleAlert, Clapperboard, FileText, Palette, Upload, Video } from "lucide-react";
import { displayName, type Viewer } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { notConnected } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { answeredCount, readAnswers } from "@/lib/questionnaire";
import { asFindings, asPlan, asReels } from "@/lib/agent-types";
import { ROSTER, type RosterKey } from "@/lib/agent-roster";
import { kickQueue, planMonthLabel } from "@/lib/production";
import { SCRIPT_STATUS_LABEL, type ScriptStatus } from "@/lib/workflow";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { ScriptPdfLink } from "@/components/scripts/pdf-link";
import { ScriptDocument } from "@/components/scripts/script-document";
import { readBeats } from "@/lib/script-view";
import { cx } from "@/components/ui";
import { CreateVideosForm, PlanForm, ResearchForm, ScriptActions, ShootDayForm, StartProductionButton } from "./forms";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import { l, plural, type L, type Lang } from "@/lib/i18n";

// A client's production, from the onboarding to the shoot, on their page: the five steps, what
// the agents are doing now, and one button for each next move. It starts by itself when the
// client finishes onboarding (@/lib/production).

// current: the next thing to do; ready: can be done now too (videos move at their own pace).
type State = "done" | "busy" | "current" | "ready" | "todo" | "failed";
const busy = (status?: string | null) => status === "queued" || status === "running";
// "3 videos" / "3 vidéos"; en() and fr() for counts inside a sentence of one language.
const count = (lang: Lang, n: number, one: L, many: L) => `${n} ${plural(lang, n, one, many)}`;
const en = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fr = (n: number, one: string, many: string) => `${n} ${n <= 1 ? one : many}`;
const VIDEO = [l("video", "vidéo"), l("videos", "vidéos")] as const;
// The plan's month (planMonthLabel in @/lib/production), in French.
const frenchMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + (now.getDate() > 20 ? 1 : 0), 1).toLocaleDateString("fr-CA", { month: "long", year: "numeric" });
};

function Dot({ n, state }: { n: number; state: State }) {
  return (
    <span
      aria-hidden
      className={cx(
        "relative z-[1] inline-flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums",
        state === "done" && "bg-success text-success-ink",
        state === "busy" && "bg-accent text-accent-ink shadow-[0_0_0_4px_rgb(var(--accent-rgb)/0.18),0_0_22px_rgb(var(--accent-rgb)/0.45)]",
        state === "current" && "bg-accent text-accent-ink shadow-[0_0_0_4px_rgb(var(--accent-rgb)/0.18)]",
        state === "ready" && "bg-accent-soft text-accent shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.6)]",
        state === "failed" && "bg-danger text-white",
        state === "todo" && "bg-white/8 text-muted",
      )}
    >
      {state === "done" ? <Check size={15} strokeWidth={2.75} /> : state === "failed" ? "!" : n}
      {state === "busy" && <span className="absolute inset-0 animate-ping rounded-full bg-accent/40" />}
    </span>
  );
}

const STATE_LABEL: Record<State, L> = {
  done: l("Done", "Terminé"),
  busy: l("Working", "En cours"),
  current: l("Next", "Suivant"),
  ready: l("Ready", "Prêt"),
  todo: l("Later", "Plus tard"),
  failed: l("Needs you", "À vous"),
};

// The steps at a glance: one tile each, lit by where it stands; a tile jumps to its step.
function Strip({ items }: { items: { n: number; label: string; icon: ReactNode; state: State }[] }) {
  return (
    <nav aria-hidden className="flex items-start px-3 pt-5 pb-1 @min-[40rem]:px-6">
      {items.map((it, i) => (
        <a key={it.n} href={`#step-${it.n}`} tabIndex={-1} className="group relative flex min-w-0 flex-1 flex-col items-center gap-2">
          {i < items.length - 1 && (
            <span className={cx("absolute top-[23px] left-[calc(50%+30px)] h-[2px] w-[calc(100%-60px)] rounded-full", it.state === "done" ? "bg-success/60" : "bg-white/10")} />
          )}
          <span
            className={cx(
              "relative flex h-12 w-12 items-center justify-center rounded-[15px] transition-transform group-hover:-translate-y-0.5",
              it.state === "done" && "bg-success/15 text-success shadow-[inset_0_0_0_1px_rgba(48,209,88,0.35)]",
              (it.state === "busy" || it.state === "current") && "bg-accent text-accent-ink shadow-[0_0_0_4px_rgb(var(--accent-rgb)/0.16),0_8px_24px_-6px_rgb(var(--accent-rgb)/0.6)]",
              it.state === "ready" && "bg-accent-soft text-accent shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.5)]",
              it.state === "failed" && "bg-danger-soft text-danger shadow-[inset_0_0_0_1.5px_rgba(255,69,58,0.5)]",
              it.state === "todo" && "bg-white/[0.06] text-muted shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]",
            )}
          >
            {it.icon}
            {it.state === "done" && (
              <span className="absolute -top-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-success text-success-ink">
                <Check size={11} strokeWidth={3} />
              </span>
            )}
            {it.state === "busy" && <span className="absolute inset-0 animate-ping rounded-[15px] bg-accent/30" />}
          </span>
          <span className={cx("max-w-full truncate px-1 text-[11.5px] font-medium", it.state === "todo" ? "text-muted" : "text-ink-2")}>{it.label}</span>
        </a>
      ))}
    </nav>
  );
}

// `who`: the agents (and people) who do the step.
async function Step({ n, title, who, state, summary, last, children }: { n: number; title: string; who: string; state: State; summary: ReactNode; last?: boolean; children?: ReactNode }) {
  const t = await getT();
  const open = state !== "done" && state !== "todo";
  return (
    <li id={`step-${n}`} className="relative grid scroll-mt-20 grid-cols-[32px_1fr] gap-x-4 px-5 py-5">
      {!last && <span aria-hidden className={cx("absolute top-[52px] bottom-0 left-[35px] w-px", state === "done" ? "bg-success/50" : "bg-white/10")} />}
      <Dot n={n} state={state} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          <span
            className={cx(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              state === "done" && "bg-success-soft text-success",
              (state === "busy" || state === "current" || state === "ready") && "bg-accent-soft text-accent",
              state === "failed" && "bg-danger-soft text-danger",
              state === "todo" && "bg-white/8 text-muted",
            )}
          >
            {t(STATE_LABEL[state])}
          </span>
          <span className="step-who text-xs text-muted">{who}</span>
        </div>
        <div className="mt-1 text-[13.5px] text-ink-2">{summary}</div>
        {children &&
          (open ? (
            <div className="mt-4 flex flex-col gap-4">{children}</div>
          ) : (
            <details className="mt-2">
              <summary className="cursor-pointer text-[12.5px] font-medium text-accent">{state === "done" ? t("Details and redo", "Détails et reprise") : t("Open", "Ouvrir")}</summary>
              <div className="mt-3 flex flex-col gap-4">{children}</div>
            </details>
          ))}
      </div>
    </li>
  );
}

function Working({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[13px] font-medium text-accent" role="status">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden />
      {children}
    </p>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
      <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

const SCRIPT_TONE: Record<ScriptStatus | "none" | "writing" | "failed", string> = {
  none: "text-muted",
  writing: "text-accent",
  failed: "text-danger",
  draft: "text-ink-2",
  client_review: "text-[#8fb8ff]",
  changes_requested: "text-warning",
  approved: "text-success",
};

export async function ProductionPanel({ clientId, viewer }: { clientId: string; viewer: Viewer }) {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const n = (k: number, one: L, many: L) => count(t.lang, k, one, many);
  const videosN = (k: number) => n(k, ...VIDEO);
  const roster = (keys: RosterKey[]) => keys.map((k) => t(ROSTER[k].name)).join(" · ");
  const [{ data: client }, { data: form }, { data: strategy }, { data: reports }, { data: runs }, { data: videos }, { data: people }, { data: team }] = await Promise.all([
    supabase.from("clients").select("id, name, pack:packs(name, videos_per_month)").eq("id", clientId).single(),
    supabase.from("brand_questionnaires").select("answers").eq("client_id", clientId).maybeSingle(),
    supabase.from("brand_strategies").select("niche, keywords, reference_accounts, pillars, updated_at").eq("client_id", clientId).maybeSingle(),
    supabase.from("trend_reports").select("id, status, progress, error, hashtags, accounts, reels, findings, created_at, finished_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(4),
    supabase.from("agent_runs").select("id, agent, status, progress, error, video_id, output, created_at, finished_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(80),
    supabase.from("videos").select("id, title, status, brief, videographer_id, created_at, scripts(status, body, beats), shoots(starts_at)").eq("client_id", clientId).eq("internal", false).order("created_at"),
    supabase.from("profiles").select("id, full_name, email, role").in("role", ["editor", "videographer"]).order("full_name"),
    supabase.from("client_team").select("user_id").eq("client_id", clientId),
  ]);
  if (!client) return null;
  await kickQueue();

  const connected = claudeConfigured();
  const brand = await getBrand();
  const isAdmin = viewer.role === "admin";
  const answered = answeredCount(readAnswers(form?.answers));
  const runsOf = (agent: string) => (runs ?? []).filter((r) => r.agent === agent);
  const strategist = runsOf("strategist")[0] ?? null;
  const planner = runsOf("planner")[0] ?? null;
  const planRun = runsOf("planner").find((r) => r.status === "done") ?? null;
  const plan = asPlan(planRun?.output);
  const writers = runsOf("scriptwriter");
  const writing = new Map(writers.filter((r) => busy(r.status)).map((r) => [r.video_id, r]));
  const lastWriter = new Map<string, (typeof writers)[number]>();
  for (const r of writers) if (r.video_id && !lastWriter.has(r.video_id)) lastWriter.set(r.video_id, r);
  const report = reports?.[0] ?? null;
  const doneReport = (reports ?? []).find((r) => r.status === "done") ?? null;
  const findings = asFindings(doneReport?.findings);
  const reels = asReels(doneReport?.reels);
  const editors = (people ?? []).filter((p) => p.role === "editor").map((p) => ({ id: p.id, name: displayName(p) }));
  // A studio without a videographer films itself: no shoot step, no videographer to pick.
  const crew = brand.crew;
  const videographers = crew ? (people ?? []).filter((p) => p.role === "videographer").map((p) => ({ id: p.id, name: displayName(p) })) : [];
  const nameOf = new Map([...editors, ...videographers].map((p) => [p.id, p.name]));
  const teamIds = new Set((team ?? []).map((t) => t.user_id));

  const all = videos ?? [];
  const preShoot = all.filter((v) => v.status === "script" || v.status === "shoot");
  const scriptState = (v: (typeof all)[number]): keyof typeof SCRIPT_TONE => {
    if (writing.has(v.id)) return "writing";
    if (!v.scripts?.body.trim()) return lastWriter.get(v.id)?.status === "failed" ? "failed" : "none";
    return v.scripts.status;
  };
  const toWrite = preShoot.filter((v) => !writing.has(v.id) && !!v.brief?.trim() && !v.scripts?.body.trim() && v.scripts?.status !== "approved").length;
  const toRevise = preShoot.filter((v) => !writing.has(v.id) && v.scripts?.status === "changes_requested").length;
  const toSend = preShoot.filter((v) => !writing.has(v.id) && v.scripts?.status === "draft" && !!v.scripts.body.trim()).length;
  // Finished scripts the studio manager can approve in the client's place.
  const toApprove = isAdmin
    ? preShoot.filter((v) => !writing.has(v.id) && (v.scripts?.status === "draft" || v.scripts?.status === "client_review") && !!v.scripts.body.trim()).length
    : 0;
  const approved = preShoot.filter((v) => v.scripts?.status === "approved");
  const soon = (v: (typeof all)[number]) => v.shoots.some((s) => Date.parse(s.starts_at) > Date.now() - 12 * 3600_000);
  const shot = (v: (typeof all)[number]) => v.shoots.length > 0;
  const toShoot = preShoot.filter((v) => !shot(v) && ["approved", "client_review", "changes_requested"].includes(v.scripts?.status ?? ""));
  const upcoming = all
    .flatMap((v) => v.shoots.filter((s) => Date.parse(s.starts_at) > Date.now() - 12 * 3600_000).map((s) => ({ at: s.starts_at, title: v.title, id: v.id, who: v.videographer_id })))
    .sort((a, b) => a.at.localeCompare(b.at));
  const later = all.filter((v) => !["script", "shoot"].includes(v.status));
  // Approved, waiting for their footage (a studio that films itself).
  const toFilm = crew ? [] : all.filter((v) => v.status === "shoot");
  const inStatus = (status: string) => all.filter((v) => v.status === status).length;

  // ------------------------------------------------------------ each step's state
  const s1: State =
    !strategy && strategist?.status === "failed" ? "failed" : busy(strategist?.status) || busy(report?.status) ? "busy" : strategy && doneReport ? "done" : strategy && report?.status === "failed" ? "failed" : "current";
  const s2: State = busy(planner?.status) ? "busy" : planner?.status === "failed" && !plan ? "failed" : (plan && plan.ideas.some((i) => i.video_id)) || (!plan && all.length > 0) ? "done" : strategy ? "current" : "todo";
  const s3: State = writing.size ? "busy" : preShoot.length && preShoot.every((v) => v.scripts?.status === "approved") ? "done" : preShoot.length ? "current" : later.length ? "done" : "todo";
  const s4: State = approved.length && approved.every(shot) && !toShoot.length ? "done" : toShoot.length ? "current" : later.length && !preShoot.length ? "done" : "todo";
  const s5: State = later.length || toFilm.length ? (all.every((v) => v.status === "delivered") ? "done" : "current") : "todo";
  const order = crew ? [s1, s2, s3, s4, s5] : [s1, s2, s3, s5];
  // The first step not done is "next"; later ones with something to do now are "ready".
  const firstOpen = order.findIndex((s) => s !== "done");
  const states = order.map((s, i) => (s === "current" && i !== firstOpen ? "ready" : s)) as State[];
  const live = order.includes("busy");

  // ------------------------------------------------------------ what's happening now
  const now: string[] = [];
  const line = (who: L, what: string) => t(`${who.en}: ${what}`, `${who.fr} : ${what}`);
  if (busy(strategist?.status)) now.push(line(ROSTER.strategist.name, strategist!.progress ?? (strategist!.status === "queued" ? t("starting", "démarrage") : t("at work", "au travail"))));
  if (busy(report?.status)) now.push(line(ROSTER.researcher.name, report!.progress ?? t("waiting for the edit engine", "en attente du moteur de montage")));
  if (busy(planner?.status)) now.push(line(ROSTER.planner.name, planner!.progress ?? t("starting", "démarrage")));
  if (writing.size) {
    const running = [...writing.values()].filter((r) => r.status === "running").length;
    now.push(
      line(
        ROSTER.scriptwriter.name,
        t(`${en(writing.size, "script")} to go${running ? `, ${running} being written` : ""}`, `${fr(writing.size, "script", "scripts")} à écrire${running ? `, ${running} en cours` : ""}`),
      ),
    );
  }
  const month = t.lang === "fr" ? frenchMonth() : planMonthLabel();
  const packCount = client.pack?.videos_per_month ?? 4;
  const defaultEditor = editors.find((e) => teamIds.has(e.id))?.id ?? editors[0]?.id ?? "";
  const defaultVideographer = videographers.find((e) => teamIds.has(e.id))?.id ?? videographers[0]?.id ?? "";
  const dueDefault = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 10);
  })();

  return (
    <section id="production" aria-labelledby="production-title" className="frost scroll-mt-20 overflow-hidden rounded-[22px]">
      {live && <AutoRefresh seconds={5} />}
      <div className="relative border-b border-white/[0.07] px-5 py-4">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_0%,rgb(var(--accent-rgb)/0.12),transparent_55%)]" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="kicker">
              {t("Production", "Production")} · {month}
            </div>
            <h2 id="production-title" className="mt-0.5 font-display text-[20px] font-bold tracking-[-0.01em] text-ink">
              {t("From the onboarding to the shoot", "De l'accueil client au tournage")}
            </h2>
            <p className="prod-sub mt-0.5 max-w-xl text-[13px] text-muted">{t("The agents work in the background; each step is one click.", "Les agents travaillent en arrière-plan; chaque étape se fait en un clic.")}</p>
          </div>
          <Link href={`/agents?client=${client.id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
            {t("Watch the agents", "Voir les agents")} <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
        <div className="relative mt-3 flex flex-col gap-1">
          {!connected ? (
            <p className="text-[13px] text-warning">{notConnected(brand)}</p>
          ) : now.length ? (
            now.map((line) => <Working key={line}>{line}…</Working>)
          ) : null}
        </div>
      </div>

      <Strip
        items={[
          { n: 1, label: t("Brand", "Marque"), icon: <Palette size={21} aria-hidden />, state: states[0] },
          { n: 2, label: t("Plan", "Plan"), icon: <CalendarDays size={21} aria-hidden />, state: states[1] },
          { n: 3, label: t("Scripts", "Scripts"), icon: <FileText size={21} aria-hidden />, state: states[2] },
          ...(crew ? [{ n: 4, label: t("Shoot", "Tournage"), icon: <Video size={21} aria-hidden />, state: states[3] }] : []),
          { n: crew ? 5 : 4, label: t("Edit", "Montage"), icon: <Clapperboard size={21} aria-hidden />, state: states[crew ? 4 : 3] },
        ]}
      />
      <ol>
        {/* 1. The brand and the research */}
        <Step
          n={1}
          title={t("Brand strategy & trend research", "Stratégie de marque et recherche de tendances")}
          who={roster(["strategist", "researcher"])}
          state={states[0]}
          summary={
            strategy ? (
              <>
                {strategy.niche}
                {doneReport && (
                  <span className="text-muted">
                    {" "}
                    ·{" "}
                    {t(
                      `${en(reels.length, "top reel")} studied${findings ? `, ${en(findings.hooks.length, "hook")} and ${en(findings.ideas.length, "idea")} found` : ""}`,
                      `${fr(reels.length, "meilleur reel étudié", "meilleurs reels étudiés")}${findings ? `, ${fr(findings.hooks.length, "accroche", "accroches")} et ${fr(findings.ideas.length, "idée trouvée", "idées trouvées")}` : ""}`,
                    )}
                  </span>
                )}
              </>
            ) : answered < 4 ? (
              t(`Waiting for the client's answers (${answered} of 4 at least), at onboarding or on Brand & strategy.`, `En attente des réponses du client (${answered} sur 4 au moins), à l'accueil client ou dans Marque et stratégie.`)
            ) : (
              t("The questionnaire is ready: the strategist turns it into the strategy, then the researcher studies the niche's top reels.", "Le questionnaire est prêt : le stratège en fait la stratégie, puis le chercheur étudie les meilleurs reels du créneau.")
            )
          }
        >
          {busy(strategist?.status) && <Working>{strategist!.progress ?? t("The brand strategist is starting", "Le stratège de marque démarre")}…</Working>}
          {strategist?.status === "failed" &&
            (strategy ? (
              // Run again over a strategy that exists: say it failed, or the button seems to do nothing.
              <Problem>
                {t("The strategist couldn't update the strategy:", "Le stratège n'a pas pu mettre à jour la stratégie :")}{" "}
                {(friendlyError(strategist.error, t.lang) ?? t("it couldn't finish", "il n'a pas pu terminer")).replace(/\.$/, "")}. {t("The earlier strategy is kept.", "La stratégie précédente est conservée.")}
              </Problem>
            ) : (
              <Problem>{friendlyError(strategist.error, t.lang) ?? t("The brand strategist couldn't finish.", "Le stratège de marque n'a pas pu terminer.")}</Problem>
            ))}
          {busy(report?.status) && (
            <Working>
              {report!.status === "queued"
                ? t("The research waits for the edit engine (it runs on the studio's Mac)", "La recherche attend le moteur de montage (il tourne sur le Mac du studio)")
                : (report!.progress ?? t("Researching", "Recherche en cours"))}
              …
            </Working>
          )}
          {report?.status === "failed" && (
            <Problem>
              {t("The research failed:", "La recherche a échoué :")} {(friendlyError(report.error, t.lang) ?? t("unknown error", "erreur inconnue")).replace(/\.$/, "")}.{" "}
              {t("Try again below, or plan from the strategy alone.", "Réessayez ci-dessous, ou planifiez à partir de la stratégie seule.")}
            </Problem>
          )}
          {!busy(strategist?.status) && (answered >= 4 || strategy) && (
            <div className="flex flex-wrap items-center gap-3">
              <StartProductionButton clientId={client.id} again={!!strategy} />
              <Link href={`/clients/${client.id}/brand`} className="text-[13px] font-medium text-accent hover:underline">
                {strategy ? t("Read the strategy", "Lire la stratégie") : t("Open the questionnaire", "Ouvrir le questionnaire")}
              </Link>
            </div>
          )}
          {answered < 4 && !strategy && (
            <Link href={`/clients/${client.id}/brand`} className="text-[13px] font-medium text-accent hover:underline">
              {t("Open the questionnaire", "Ouvrir le questionnaire")}
            </Link>
          )}
          {strategy && !busy(report?.status) && (
            <ResearchForm clientId={client.id} hashtags={strategy.keywords} accounts={strategy.reference_accounts} label={doneReport ? t("Research again", "Relancer la recherche") : t("Start the research", "Lancer la recherche")} />
          )}
        </Step>

        {/* 2. The month's plan */}
        <Step
          n={2}
          title={t("Plan the month", "Planifier le mois")}
          who={roster(["planner"])}
          state={states[1]}
          summary={
            plan ? (
              <>
                {plan.summary}{" "}
                <span className="text-muted">
                  ({n(plan.ideas.length, l("idea", "idée"), l("ideas", "idées"))},{" "}
                  {n(plan.ideas.filter((i) => i.video_id).length, l("video created", "vidéo créée"), l("videos created", "vidéos créées"))})
                </span>
              </>
            ) : all.length && !plan ? (
              t(`${videosN(all.length)} added by hand. Plan the month for more ideas.`, `${fr(all.length, "vidéo ajoutée", "vidéos ajoutées")} à la main. Planifiez le mois pour plus d'idées.`)
            ) : strategy ? (
              t(
                `The content planner turns the strategy${doneReport ? " and the research" : ""} into ${videosN(packCount)} for ${month}, each with its hook and brief.`,
                `Le planificateur de contenu transforme la stratégie${doneReport ? " et la recherche" : ""} en ${videosN(packCount)} pour ${month}, chacune avec son accroche et son brief.`,
              )
            ) : (
              t("Waiting for the brand strategy.", "En attente de la stratégie de marque.")
            )
          }
        >
          {busy(planner?.status) && <Working>{planner!.progress ?? t("The content planner is starting", "Le planificateur de contenu démarre")}…</Working>}
          {planner?.status === "failed" && !busy(planner.status) && (
            <Problem>{friendlyError(planner.error, t.lang) ?? t("The content planner couldn't finish.", "Le planificateur de contenu n'a pas pu terminer.")}</Problem>
          )}
          {strategy && busy(report?.status) && !plan && (
            <p className="text-[13px] text-muted">
              {t("The research is still running: plan now from the strategy, or wait a few minutes for sharper ideas.", "La recherche est en cours : planifiez maintenant à partir de la stratégie, ou attendez quelques minutes pour des idées plus précises.")}
            </p>
          )}
          {plan && planRun && (
            <CreateVideosForm
              key={planRun.id}
              runId={planRun.id}
              ideas={plan.ideas.map((idea, index) => ({ ...idea, index }))}
              editors={editors}
              videographers={videographers}
              defaultEditor={defaultEditor}
              defaultVideographer={defaultVideographer}
              dueOn={dueDefault}
              canCreate={isAdmin}
            />
          )}
          {strategy && connected && !busy(planner?.status) && <PlanForm clientId={client.id} count={packCount} again={!!plan} />}
        </Step>

        {/* 3. Scripts and the client's approval */}
        <Step
          n={3}
          title={t("Scripts & the client's approval", "Scripts et approbation du client")}
          who={`${roster(["scriptwriter", "motion"])} · ${t("the client approves", "le client approuve")}`}
          state={states[2]}
          summary={
            preShoot.length
              ? (() => {
                  const written = preShoot.filter((v) => v.scripts?.body.trim()).length;
                  return t(
                    `${en(written, "script")} written of ${preShoot.length} · ${approved.length} approved${toSend ? ` · ${toSend} ready to send` : ""}${toRevise ? ` · ${toRevise} with changes asked` : ""}`,
                    `${fr(written, "script écrit", "scripts écrits")} sur ${preShoot.length} · ${fr(approved.length, "approuvé", "approuvés")}${toSend ? ` · ${fr(toSend, "prêt à envoyer", "prêts à envoyer")}` : ""}${toRevise ? ` · ${toRevise} avec modifications demandées` : ""}`,
                  );
                })()
              : later.length
                ? t("Every script is approved.", "Tous les scripts sont approuvés.")
                : t("The scripts come once the videos exist.", "Les scripts viennent une fois les vidéos créées.")
          }
        >
          {preShoot.length > 0 && (
            <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07]">
              {preShoot.map((v) => {
                const st = scriptState(v);
                const run = writing.get(v.id) ?? lastWriter.get(v.id);
                return (
                  <li key={v.id}>
                    <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
                    <ChevronRight size={15} className={cx("shrink-0 text-muted transition-transform group-open:rotate-90", !v.scripts?.body.trim() && "opacity-0")} aria-hidden />
                    <span className="min-w-0 flex-1 basis-56 truncate text-[13.5px] font-medium text-ink">
                      {v.title}
                    </span>
                    <span className={cx("text-[12.5px]", SCRIPT_TONE[st])}>
                      {st === "writing"
                        ? `${run?.status === "queued" ? t("In line", "En file") : (run?.progress ?? t("Writing", "Écriture"))}…`
                        : st === "failed"
                          ? (friendlyError(run?.error, t.lang) ?? t("Couldn't write it", "Impossible de l'écrire"))
                          : st === "none"
                            ? v.brief?.trim()
                              ? t("No script yet", "Pas encore de script")
                              : t("Needs a brief", "Brief requis")
                            : t(SCRIPT_STATUS_LABEL[st])}
                    </span>
                    </summary>
                    {v.scripts?.body.trim() && st !== "writing" ? (
                      <div className="px-4 pt-1 pb-5">
                        <ScriptDocument
                          beats={readBeats(v.scripts.beats, v.scripts.body)}
                          body={v.scripts.body}
                          actions={
                            <>
                              <ScriptPdfLink videoId={v.id} label="PDF" className="h-8 px-3 text-[12.5px]" />
                              <Link href={`/videos/${v.id}#script`} className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium text-accent hover:bg-white/[0.06]">
                                {t("Open", "Ouvrir")} <ArrowRight size={13} aria-hidden />
                              </Link>
                            </>
                          }
                        />
                      </div>
                    ) : (
                      <div className="px-4 pb-3">
                        <Link href={`/videos/${v.id}#script`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                          {t("Open the video", "Ouvrir la vidéo")} <ArrowRight size={13} aria-hidden />
                        </Link>
                      </div>
                    )}
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Writing needs the AI; sending and approving don't. */}
          <ScriptActions clientId={client.id} toWrite={connected ? toWrite : 0} toRevise={connected ? toRevise : 0} toSend={toSend} toApprove={toApprove} />
          {toSend > 0 && (
            <p className="text-xs text-muted">{t("Read them first on their video pages. The client gets one message for all of them.", "Lisez-les d'abord sur la page de chaque vidéo. Le client reçoit un seul message pour tous.")}</p>
          )}
          {toApprove > 0 && (
            <p className="text-xs text-muted">
              {t("Client has no login, or said yes another way? Skip their approval: it counts as the studio's.", "Le client n'a pas de compte, ou a dit oui autrement? Passez son approbation : elle compte comme celle du studio.")}
            </p>
          )}
        </Step>

        {/* 4. The shoot */}
        {crew && (
        <Step
          n={4}
          title={t("Send the shoots to the videographer", "Envoyer les tournages au vidéaste")}
          who={t("The videographer", "Le vidéaste")}
          state={states[3]}
          summary={
            upcoming.length ? (
              <>
                {t("Next shoot:", "Prochain tournage :")} <LocalDate value={upcoming[0].at} preset="full" /> · {videosN(upcoming.filter((u) => u.at === upcoming[0].at).length)}
              </>
            ) : toShoot.length ? (
              t(
                `${videosN(toShoot.length)} to schedule. The videographer gets the script, the shot list and the shoot plan of each.`,
                `${videosN(toShoot.length)} à planifier. Le vidéaste reçoit le script, la liste de plans et le plan de tournage de chacune.`,
              )
            ) : (
              t("Once a script is approved, schedule its shoot here.", "Une fois un script approuvé, planifiez son tournage ici.")
            )
          }
        >
          {upcoming.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {upcoming.map((u, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium text-ink">
                    <LocalDate value={u.at} preset="short" />
                  </span>
                  <Link href={`/videos/${u.id}#shoot`} className="text-ink-2 hover:text-accent">
                    {u.title}
                  </Link>
                  {u.who && <span className="text-muted">· {nameOf.get(u.who) ?? t("videographer", "vidéaste")}</span>}
                </li>
              ))}
            </ul>
          )}
          {toShoot.length > 0 && (
            <ShootDayForm
              clientId={client.id}
              videos={toShoot.map((v) => ({ id: v.id, title: v.title, approved: v.scripts?.status === "approved", videographer: v.videographer_id ? (nameOf.get(v.videographer_id) ?? null) : null }))}
              videographers={videographers}
              isAdmin={isAdmin}
              defaultVideographer={toShoot.every((v) => v.videographer_id) ? "" : defaultVideographer}
            />
          )}
          {!toShoot.length && approved.some((v) => !soon(v)) && (
            <p className="text-[13px] text-muted">{t("Every approved video has had its shoot. Add another on a video's page.", "Chaque vidéo approuvée a eu son tournage. Ajoutez-en un autre sur la page d'une vidéo.")}</p>
          )}
        </Step>
        )}

        {/* 5. The edit and the delivery */}
        <Step
          n={crew ? 5 : 4}
          title={crew ? t("Edit & delivery", "Montage et livraison") : t("Footage, edit & delivery", "Images, montage et livraison")}
          who={`${roster(["engine", "sound"])} · ${t("the editor checks", "le monteur vérifie")}`}
          state={states[crew ? 4 : 3]}
          last
          summary={
            toFilm.length && !later.length
              ? t(`${videosN(toFilm.length)} ready to film: add their footage.`, `${videosN(toFilm.length)} prête${toFilm.length > 1 ? "s" : ""} à filmer : ajoutez les images.`)
              : later.length
              ? [
                  inStatus("footage_in") && t(`${inStatus("footage_in")} with footage in`, `${inStatus("footage_in")} avec images reçues`),
                  inStatus("editing") && t(`${inStatus("editing")} editing`, `${inStatus("editing")} en montage`),
                  inStatus("editor_check") && t(`${inStatus("editor_check")} at the editor's check`, `${inStatus("editor_check")} en vérification du monteur`),
                  inStatus("client_review") && t(`${inStatus("client_review")} with the client`, `${inStatus("client_review")} chez le client`),
                  inStatus("approved") && t(`${inStatus("approved")} approved`, fr(inStatus("approved"), "approuvée", "approuvées")),
                  inStatus("delivered") && t(`${inStatus("delivered")} delivered`, fr(inStatus("delivered"), "livrée", "livrées")),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("The edit starts once the footage is complete; the editor checks each cut before the client sees it.", "Le montage démarre dès que les images sont complètes; le monteur vérifie chaque version avant le client.")
          }
        >
          {toFilm.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {toFilm.map((v) => (
                <li key={v.id}>
                  <Link href={`/videos/${v.id}#shoot`} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-[12.5px] font-medium text-ink shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)] hover:bg-white/[0.12]">
                    <Upload size={13} aria-hidden /> {v.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {later.length > 0 && (
            <Link href="/pipeline" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
              {t("Open the pipeline", "Ouvrir le pipeline")} <ArrowRight size={13} aria-hidden />
            </Link>
          )}
        </Step>
      </ol>
    </section>
  );
}
