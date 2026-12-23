import "server-only";
import { displayName, type Viewer } from "@/lib/auth";
import { asCharte, asFindings, asPlan, asReels } from "@/lib/agent-types";
import { getBrand } from "@/lib/brand-server";
import { claudeConfigured } from "@/lib/claude";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import { kickQueue } from "@/lib/production";
import { planMonthStart, type StepKey, type StepState } from "@/lib/production-steps";
import { answeredCount, readAnswers } from "@/lib/questionnaire";
import { createClient } from "@/lib/supabase/server";
import { parseBrandType } from "@/lib/typography";
import type { ScriptStatus } from "@/lib/workflow";

// Where a client's production stands, from the brand to the delivery: what each step holds, what
// the agents are doing now, and which step is next. Read by the card on the client's page and by
// the production page itself (components/production). It starts by itself when the client
// finishes onboarding (@/lib/production).

const busy = (status?: string | null) => status === "queued" || status === "running";
const HEX = /^#[0-9a-f]{6}$/i;
export type ScriptMark = ScriptStatus | "none" | "writing" | "failed";

export async function loadProduction(clientId: string, viewer: Viewer) {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const [{ data: client }, { data: form }, { data: strategy }, { data: kit }, { data: reports }, { data: runs }, { data: videos }, { data: people }, { data: team }] = await Promise.all([
    supabase.from("clients").select("id, name, pack:packs(name, videos_per_month)").eq("id", clientId).maybeSingle(),
    supabase.from("brand_questionnaires").select("answers").eq("client_id", clientId).maybeSingle(),
    supabase.from("brand_strategies").select("niche, keywords, reference_accounts, charte").eq("client_id", clientId).maybeSingle(),
    supabase.from("brand_kits").select("colors").eq("client_id", clientId).maybeSingle(),
    supabase.from("trend_reports").select("id, status, progress, error, reels, findings").eq("client_id", clientId).order("created_at", { ascending: false }).limit(4),
    supabase.from("agent_runs").select("id, agent, status, progress, error, video_id, output").eq("client_id", clientId).order("created_at", { ascending: false }).limit(80),
    supabase.from("videos").select("id, title, status, brief, videographer_id, created_at, scripts(status, body, beats), shoots(starts_at, location)").eq("client_id", clientId).eq("internal", false).order("created_at"),
    supabase.from("profiles").select("id, full_name, email, role").in("role", ["editor", "videographer"]).order("full_name"),
    supabase.from("client_team").select("user_id").eq("client_id", clientId),
  ]);
  if (!client) return null;
  // Work left waiting with no worker on it starts while someone is looking.
  await kickQueue();

  const connected = claudeConfigured();
  const brand = await getBrand();
  const isAdmin = viewer.role === "admin";
  const why = (error: string | null | undefined, fallback: string) => friendlyError(error, t.lang) ?? fallback;

  // ------------------------------------------------------------ the agents' runs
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

  // ------------------------------------------------------------ the people
  const person = (p: { id: string; full_name: string | null; email: string }) => ({ id: p.id, name: displayName(p) });
  const editors = (people ?? []).filter((p) => p.role === "editor").map(person);
  // A studio without a videographer films itself: no shoot step, no videographer to pick.
  const crew = brand.crew;
  const videographers = crew ? (people ?? []).filter((p) => p.role === "videographer").map(person) : [];
  const nameOf = new Map([...editors, ...videographers].map((p) => [p.id, p.name]));
  const teamIds = new Set((team ?? []).map((m) => m.user_id));
  const first = (list: { id: string }[]) => list.find((p) => teamIds.has(p.id))?.id ?? list[0]?.id ?? "";

  // ------------------------------------------------------------ the videos
  const all = videos ?? [];
  type Video = (typeof all)[number];
  const written = (v: Video) => !!v.scripts?.body.trim();
  const preShoot = all.filter((v) => v.status === "script" || v.status === "shoot");
  const idle = preShoot.filter((v) => !writing.has(v.id));
  const mark = (v: Video): ScriptMark => {
    if (writing.has(v.id)) return "writing";
    if (!written(v)) return lastWriter.get(v.id)?.status === "failed" ? "failed" : "none";
    return v.scripts!.status;
  };
  const toWrite = idle.filter((v) => !!v.brief?.trim() && !written(v) && v.scripts?.status !== "approved").length;
  const toRevise = idle.filter((v) => v.scripts?.status === "changes_requested").length;
  const toSend = idle.filter((v) => v.scripts?.status === "draft" && written(v)).length;
  // Finished scripts the studio manager can approve in the client's place.
  const toApprove = isAdmin ? idle.filter((v) => (v.scripts?.status === "draft" || v.scripts?.status === "client_review") && written(v)).length : 0;
  const approved = preShoot.filter((v) => v.scripts?.status === "approved");
  const shot = (v: Video) => v.shoots.length > 0;
  const toShoot = preShoot.filter((v) => !shot(v) && ["approved", "client_review", "changes_requested"].includes(v.scripts?.status ?? ""));
  const recent = (at: string) => Date.parse(at) > Date.now() - 12 * 3600_000;
  const upcoming = all
    .flatMap((v) => v.shoots.filter((s) => recent(s.starts_at)).map((s) => ({ at: s.starts_at, place: s.location, title: v.title, id: v.id, who: v.videographer_id ? (nameOf.get(v.videographer_id) ?? null) : null })))
    .sort((a, b) => a.at.localeCompare(b.at));
  const later = all.filter((v) => !["script", "shoot"].includes(v.status));
  // Approved, waiting for their footage (a studio that films itself).
  const toFilm = crew ? [] : all.filter((v) => v.status === "shoot");

  // ------------------------------------------------------------ each step's state
  const brandBusy = busy(strategist?.status);
  const researchBusy = busy(report?.status);
  const s1: StepState = !strategy && strategist?.status === "failed" ? "failed" : brandBusy || researchBusy ? "busy" : strategy && doneReport ? "done" : strategy && report?.status === "failed" ? "failed" : "current";
  const s2: StepState = busy(planner?.status) ? "busy" : planner?.status === "failed" && !plan ? "failed" : (plan && plan.ideas.some((i) => i.video_id)) || (!plan && all.length > 0) ? "done" : strategy ? "current" : "todo";
  const s3: StepState = writing.size ? "busy" : preShoot.length && preShoot.every((v) => v.scripts?.status === "approved") ? "done" : preShoot.length ? "current" : later.length ? "done" : "todo";
  const s4: StepState = approved.length && approved.every(shot) && !toShoot.length ? "done" : toShoot.length ? "current" : later.length && !preShoot.length ? "done" : "todo";
  const s5: StepState = later.length || toFilm.length ? (all.every((v) => v.status === "delivered") ? "done" : "current") : "todo";
  const keys: StepKey[] = crew ? ["brand", "plan", "scripts", "shoot", "edit"] : ["brand", "plan", "scripts", "edit"];
  const raw: Record<StepKey, StepState> = { brand: s1, plan: s2, scripts: s3, shoot: s4, edit: s5 };
  // The first step not done is "next"; later ones with something to do now are "ready".
  // Once videos exist the reel research can wait: it no longer holds the client on the brand.
  const brandCanWait = !!strategy && all.length > 0 && !brandBusy;
  const next = keys.find((k) => raw[k] !== "done" && !(k === "brand" && brandCanWait)) ?? null;
  const steps = keys.map((key) => ({ key, state: raw[key] === "current" && key !== next ? ("ready" as const) : raw[key] }));

  // ------------------------------------------------------------ the brand's look
  const charte = asCharte(strategy?.charte);
  const order = ["primary", "accent", "secondary", "background", "text"];
  const palette = [...(charte?.palette ?? [])].filter((c) => HEX.test(c.hex)).sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).map((c) => c.hex);
  const colors = palette.length ? palette : (kit?.colors ?? []).filter((c) => HEX.test(c));

  const start = planMonthStart();
  return {
    client: { id: client.id, name: client.name },
    isAdmin,
    connected,
    crew,
    steps,
    // Where to open: the step to do next, or the last one when everything is done.
    next: next ?? keys[keys.length - 1],
    finished: next === null,
    live: steps.some((s) => s.state === "busy"),
    colors,
    type: parseBrandType(charte?.type),
    month: { year: start.getFullYear(), month: start.getMonth(), label: start.toLocaleDateString(t.lang === "fr" ? "fr-CA" : "en-CA", { month: "long", year: "numeric" }) },
    answered: answeredCount(readAnswers(form?.answers)),
    strategy: strategy ? { niche: strategy.niche, hashtags: strategy.keywords, accounts: strategy.reference_accounts } : null,
    strategist: {
      busy: brandBusy,
      progress: strategist?.progress ?? null,
      error: strategist?.status === "failed" ? why(strategist.error, t("The brand strategist couldn't finish.", "Le stratège de marque n'a pas pu terminer.")) : null,
    },
    research: {
      done: !!doneReport,
      busy: researchBusy,
      queued: report?.status === "queued",
      progress: report?.progress ?? null,
      error: report?.status === "failed" ? why(report.error, t("The research couldn't finish.", "La recherche n'a pas pu se terminer.")) : null,
      reels: asReels(doneReport?.reels).length,
      ideas: asFindings(doneReport?.findings)?.ideas.length ?? 0,
    },
    planner: {
      busy: busy(planner?.status),
      progress: planner?.progress ?? null,
      error: planner?.status === "failed" ? why(planner.error, t("The content planner couldn't finish.", "Le planificateur de contenu n'a pas pu terminer.")) : null,
    },
    plan: plan && planRun ? { runId: planRun.id, ideas: plan.ideas.map((idea, index) => ({ ...idea, index })) } : null,
    packCount: client.pack?.videos_per_month || null,
    editors,
    videographers,
    defaultEditor: first(editors),
    defaultVideographer: first(videographers),
    all,
    scripts: preShoot.map((v) => {
      const run = writing.get(v.id) ?? lastWriter.get(v.id);
      return { video: v, mark: mark(v), queued: run?.status === "queued", progress: run?.progress ?? null, error: run?.error ? why(run.error, "") : null };
    }),
    writing: writing.size,
    toWrite: connected ? toWrite : 0,
    toRevise: connected ? toRevise : 0,
    toSend,
    toApprove,
    withClient: idle.filter((v) => v.scripts?.status === "client_review").length,
    approved: approved.length,
    toShoot: toShoot.map((v) => ({ id: v.id, title: v.title, approved: v.scripts?.status === "approved", videographer: v.videographer_id ? (nameOf.get(v.videographer_id) ?? null) : null })),
    upcoming,
    later,
    toFilm,
  };
}

export type Production = NonNullable<Awaited<ReturnType<typeof loadProduction>>>;
