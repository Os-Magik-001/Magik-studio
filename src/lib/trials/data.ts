import "server-only";
import { asBeats } from "@/lib/agent-types";
import { canPublish } from "@/lib/analytics/meta";
import { pagePictures } from "@/lib/analytics/pictures";
import { addDays, partsIn, today, validZone } from "@/lib/analytics/time";
import { requireRole, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import type { Database } from "@/lib/database.types";
import { parsePreview } from "@/lib/edit-timeline";
import { signedUrls } from "@/lib/storage";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import type { TrialNumbers } from "./instagram";
import { asHistory, captionFrom, compare, stageOf, type Point, type Stage, type Verdict } from "./rules";
import { usableVersion } from "./run";

// What the Trial reels app shows. Everything is read as the signed-in person: a manager sees every
// account, an editor the ones of their clients and the studio's own.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: string | undefined | null): v is string => !!v && UUID.test(v);

export async function trialsViewer(): Promise<Viewer> {
  await requireApp("trials");
  return requireRole("admin", "editor");
}

// ---------------------------------------------------------------- the accounts

export type TrialAccount = {
  id: string;
  clientId: string | null;
  client: string | null;
  name: string;
  handle: string;
  picture: string | null;
  followers: number | null;
  zone: string;
  // "connect": signed in for the numbers only; "ended": the sign-in is over.
  state: "ready" | "connect" | "ended";
  plan: { active: boolean; days: number[]; time: string; graduation: "auto" | "manual" } | null;
};

// The Instagram accounts turned on in Analytics (`found`: also the ones a sign-in brought that
// nobody uses yet).
export async function trialAccounts(viewer: Viewer, found = false): Promise<(TrialAccount & { active: boolean })[]> {
  const supabase = await createClient();
  let q = supabase.from("analytics_accounts").select("id, client_id, connection_id, name, handle, kind, picture_url, followers, timezone, active, clients(name)").eq("kind", "instagram").order("created_at").limit(500);
  if (!found) q = q.eq("active", true);
  const [{ data: accounts }, { data: plans }] = await Promise.all([q, supabase.from("trial_plans").select("account_id, active, days, post_time, graduation")]);
  if (!accounts?.length) return [];
  const [{ data: links }, faces, pictures] = await Promise.all([
    (await agencyDb()).from("analytics_connections").select("id, provider, status, scopes").in("id", [...new Set(accounts.map((a) => a.connection_id))]),
    clientFaces(),
    pagePictures(
      viewer.agencyId,
      accounts.map((a) => ({ id: a.id, kind: "instagram" as const, picture_url: a.picture_url })),
    ),
  ]);
  const linkOf = new Map((links ?? []).map((c) => [c.id, c]));
  return accounts.flatMap((a) => {
    const link = linkOf.get(a.connection_id);
    // The example numbers of Analytics are no account.
    if (!link || link.provider !== "meta") return [];
    const plan = plans?.find((p) => p.account_id === a.id);
    return [
      {
        id: a.id,
        clientId: a.client_id,
        client: a.clients?.name ?? null,
        name: a.clients?.name ?? a.name,
        handle: a.handle ?? a.name,
        picture: pictures.get(a.id) ?? (a.client_id ? (faces.get(a.client_id) ?? null) : null),
        followers: a.followers,
        zone: validZone(a.timezone),
        active: a.active,
        state: link.status !== "active" ? ("ended" as const) : canPublish(link.scopes) ? ("ready" as const) : ("connect" as const),
        plan: plan ? { active: plan.active, days: plan.days, time: plan.post_time.slice(0, 5), graduation: plan.graduation === "auto" ? "auto" : "manual" } : null,
      },
    ];
  });
}

// ---------------------------------------------------------------- the trials

export type Trial = {
  id: string;
  // How its video starts; its letter among the ones of the same video.
  start: "whole" | "start" | "moment";
  from: number | null;
  letter: string;
  making: boolean;
  stage: Stage;
  auto: boolean;
  caption: string;
  coverPath: string | null;
  cover: string | null;
  video: string | null;
  postAt: string;
  graduation: "auto" | "manual";
  problem: string | null;
  note: string | null;
  tryAfter: string | null;
  link: string | null;
  postedAt: string | null;
  sharedAt: string | null;
  metrics: TrialNumbers;
  history: Point[];
  numbersAt: string | null;
  numbersProblem: string | null;
};
// The trials of one video on one account: one card, one page.
export type TrialGroup = { id: string; videoId: string; title: string; accountId: string | null; handle: string; client: string | null; clientId: string | null; stage: Stage; at: string; trials: Trial[]; verdict: Verdict | null };

const LETTERS = "ABCDEFGH";
// The stage of a group: what needs someone first, then what is happening.
const ORDER: Stage[] = ["failed", "sending", "running", "planned", "done", "skipped"];

const FIELDS = "*, videos(id, title), clients(name), versions(storage_path), trial_openings(kind, from_s, status, storage_path)" as const;
type Row = Database["public"]["Tables"]["trial_reels"]["Row"] & {
  videos: { id: string; title: string } | null;
  clients: { name: string } | null;
  versions: { storage_path: string } | null;
  trial_openings: { kind: string; from_s: number; status: string; storage_path: string | null } | null;
};

export async function loadTrials({ accountId, videoId, withVideo }: { accountId?: string; videoId?: string; withVideo?: boolean } = {}): Promise<TrialGroup[]> {
  const supabase = await createClient();
  let q = supabase.from("trial_reels").select(FIELDS).neq("status", "skipped").order("post_at", { ascending: false }).limit(300);
  if (accountId) q = q.eq("account_id", accountId);
  if (videoId) q = q.eq("video_id", videoId);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  const paths = rows.flatMap((r) => [r.cover_path, ...(withVideo || !r.cover_path ? [r.trial_openings?.storage_path ?? r.versions?.storage_path] : [])]).filter((p): p is string => !!p);
  const urls = await signedUrls("versions", [...new Set(paths)]);
  const now = Date.now();

  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = `${r.video_id}:${r.account_id ?? r.account_name}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].map((of) => {
    const inOrder = [...of].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const trials = inOrder.map((r, i): Trial => {
      const video = r.trial_openings?.storage_path ?? r.versions?.storage_path ?? null;
      return {
        id: r.id,
        start: r.opening_id ? (r.trial_openings?.kind === "moment" ? "moment" : "start") : "whole",
        from: r.trial_openings ? Number(r.trial_openings.from_s) : null,
        letter: LETTERS[i] ?? String(i + 1),
        making: !!r.trial_openings && ["queued", "running"].includes(r.trial_openings.status),
        stage: stageOf(r, now),
        auto: r.auto,
        caption: r.caption,
        coverPath: r.cover_path,
        cover: r.cover_path ? (urls.get(r.cover_path) ?? null) : null,
        video: video ? (urls.get(video) ?? null) : null,
        postAt: r.post_at,
        graduation: r.graduation === "auto" ? "auto" : "manual",
        problem: r.problem,
        note: r.problem_note,
        tryAfter: r.try_after,
        link: r.permalink,
        postedAt: r.posted_at,
        sharedAt: r.shared_at,
        metrics: (r.metrics ?? {}) as TrialNumbers,
        history: asHistory(r.history),
        numbersAt: r.numbers_at,
        numbersProblem: r.numbers_problem,
      };
    });
    const first = inOrder[0];
    const stage = ORDER.find((s) => trials.some((t) => t.stage === s)) ?? "planned";
    const inStage = trials.filter((t) => t.stage === stage);
    return {
      id: first.id,
      videoId: first.video_id,
      title: first.videos?.title ?? "",
      accountId: first.account_id,
      handle: first.account_name,
      client: first.clients?.name ?? null,
      clientId: first.client_id,
      stage,
      at: stage === "planned" || stage === "sending" || stage === "failed" ? inStage.map((t) => t.postAt).sort()[0] : inStage.map((t) => t.postedAt ?? t.postAt).sort().at(-1)!,
      trials,
      verdict: compare(trials.filter((t) => t.postedAt)),
    };
  });
}

// The page of one trial: its video's, on that account. By the id of any of them.
export async function loadGroup(id: string): Promise<TrialGroup | null> {
  if (!isId(id)) return null;
  const { data } = await (await createClient()).from("trial_reels").select("video_id, account_id").eq("id", id).maybeSingle();
  if (!data) return null;
  const all = await loadTrials({ videoId: data.video_id, withVideo: true });
  return all.find((g) => g.trials.some((t) => t.id === id)) ?? null;
}

// ---------------------------------------------------------------- choosing a video

export type VideoChoice = { id: string; title: string; cover: string | null; video: string | null; tried: "planned" | "out" | null; approvedAt: string | null };

// The vertical videos an account can try: its client's approved ones, or the studio's own.
export async function videoChoices(account: Pick<TrialAccount, "id" | "clientId">): Promise<VideoChoice[]> {
  const supabase = await createClient();
  let q = supabase.from("videos").select("id, title, versions(id, number, status, storage_path, decided_at, created_at), thumbnails(storage_path, picked)").eq("aspect", "9:16").order("updated_at", { ascending: false }).limit(120);
  q = account.clientId ? q.eq("client_id", account.clientId).eq("internal", false).in("status", ["approved", "delivered"]) : q.is("client_id", null);
  const [{ data: videos }, { data: had }] = await Promise.all([q, supabase.from("trial_reels").select("video_id, posted_at").eq("account_id", account.id).neq("status", "skipped").limit(2000)]);
  const out = new Set((had ?? []).filter((t) => t.posted_at).map((t) => t.video_id));
  const planned = new Set((had ?? []).map((t) => t.video_id));
  const rows = (videos ?? []).flatMap((v) => {
    const version = usableVersion(v.versions, !account.clientId);
    return version ? [{ v, version, cover: v.thumbnails?.find((x) => x.picked)?.storage_path ?? null }] : [];
  });
  const urls = await signedUrls("versions", [...new Set(rows.map((r) => r.cover ?? r.version.storage_path))]);
  return rows
    .map(({ v, version, cover }) => ({ id: v.id, title: v.title, cover: cover ? (urls.get(cover) ?? null) : null, video: cover ? null : (urls.get(version.storage_path) ?? null), tried: out.has(v.id) ? ("out" as const) : planned.has(v.id) ? ("planned" as const) : null, approvedAt: version.decided_at }))
    .sort((a, b) => Number(!!a.tried) - Number(!!b.tried));
}

// The day a new trial starts on: today, or tomorrow once six o'clock is close.
export const firstDay = (zone: string) => (partsIn(Date.now(), zone).hour >= 17 ? addDays(today(zone), 1) : today(zone));

export type OpeningView = { id: string; kind: "start" | "moment"; from: number; to: number | null; status: string; video: string | null; seconds: number | null; error: string | null };
export type VideoToTry = {
  id: string;
  title: string;
  versionId: string;
  video: string | null;
  seconds: number | null;
  covers: { id: string; url: string }[];
  picked: string | null;
  caption: string;
  openings: OpeningView[];
};

export async function videoToTry(videoId: string, account: Pick<TrialAccount, "clientId">): Promise<VideoToTry | null> {
  if (!isId(videoId)) return null;
  const supabase = await createClient();
  const { data: v } = await supabase
    .from("videos")
    .select("id, title, client_id, internal, status, aspect, versions(id, number, status, storage_path, preview), thumbnails(id, storage_path, picked, created_at), scripts(beats)")
    .eq("id", videoId)
    .maybeSingle();
  if (!v || v.client_id !== account.clientId || v.aspect !== "9:16") return null;
  if (v.client_id && (v.internal || !["approved", "delivered"].includes(v.status))) return null;
  const version = usableVersion(v.versions, !v.client_id);
  if (!version) return null;
  const { data: openings } = await supabase.from("trial_openings").select("id, kind, from_s, to_s, status, storage_path, seconds, error").eq("version_id", version.id).order("created_at");
  const covers = [...(v.thumbnails ?? [])].sort((a, b) => Number(b.picked) - Number(a.picked) || a.created_at.localeCompare(b.created_at));
  const urls = await signedUrls("versions", [version.storage_path, ...covers.map((c) => c.storage_path), ...(openings ?? []).flatMap((o) => (o.storage_path ? [o.storage_path] : []))]);
  return {
    id: v.id,
    title: v.title,
    versionId: version.id,
    video: urls.get(version.storage_path) ?? null,
    seconds: parsePreview(version.preview)?.duration ?? null,
    covers: covers.flatMap((c) => (urls.get(c.storage_path) ? [{ id: c.id, url: urls.get(c.storage_path)! }] : [])),
    picked: covers.find((c) => c.picked)?.id ?? null,
    caption: captionFrom(asBeats(v.scripts?.beats), v.title),
    openings: (openings ?? []).map((o) => ({ id: o.id, kind: o.kind === "moment" ? "moment" : "start", from: Number(o.from_s), to: o.to_s === null ? null : Number(o.to_s), status: o.status, video: o.storage_path ? (urls.get(o.storage_path) ?? null) : null, seconds: o.seconds === null ? null : Number(o.seconds), error: o.error })),
  };
}
