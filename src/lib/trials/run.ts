import "server-only";
import type { Database, Json } from "@/lib/database.types";
import { ProviderError, inBatches } from "@/lib/analytics/http";
import { canPublish, type MetaKeys } from "@/lib/analytics/meta";
import { unseal } from "@/lib/analytics/secrets";
import { validZone } from "@/lib/analytics/time";
import { asBeats } from "@/lib/agent-types";
import { tell, type Words } from "@/lib/notify";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import { TrialRefused, findReel, heldState, holdReel, keysFor, linkOf, numbersOf, publishReel, withKey } from "./instagram";
import { PROBLEM, type Problem } from "./problems";
import { AHEAD_DAYS, HOUR, TRIAL_HOURS, asHistory, captionFrom, grown, hoursOf, numbersDue } from "./rules";

// What happens on its own: the automatic mode plans the next week, the trial reels whose hour has
// come go out, their numbers are read, and people are told what needs them. Run every fifteen
// minutes by the timer (/api/trials/run) and by the Trial reels app while it is open.

type Row = Database["public"]["Tables"]["trial_reels"]["Row"];

// A run that started this long ago and never finished is taken to have stopped.
const CLAIM_MS = 7 * 60_000;
// A run hands over what isn't finished to the next one, before the server stops it.
const RUN_MS = 230_000;
// Between two looks at a video Instagram is fetching.
const LOOKS_MS = [4_000, 8_000, 15_000, 30_000, 60_000, 60_000, 60_000];
const TRIES = 5;
// Waiting on Instagram's limit stops being worth it after this long.
const LATE_MS = 5 * 24 * HOUR;
// How long Instagram has to fetch the video.
const LINK_S = 12 * 3600;

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Studios that are open and keep the app.
async function openAgencies(only?: string): Promise<string[]> {
  let q = createPlatformClient().from("agencies").select("id, brand, paused_at");
  if (only) q = q.eq("id", only);
  const { data } = await q;
  return (data ?? []).filter((a) => !a.paused_at && !(a.brand as { hiddenApps?: string[] } | null)?.hiddenApps?.includes("trials")).map((a) => a.id);
}

export async function runTrials(only?: string) {
  const until = Date.now() + RUN_MS;
  for (const agency of await openAgencies(only)) {
    const db = scopedClient(agency);
    await fillPlans(db).catch((e) => console.error("[trials] plans", e));
    await sendDue(db, until).catch((e) => console.error("[trials] send", e));
    await readNumbers(db).catch((e) => console.error("[trials] numbers", e));
    await remind(db).catch((e) => console.error("[trials] remind", e));
  }
}

// ---------------------------------------------------------------- telling people

async function people(db: Db, createdBy: (string | null)[]) {
  const { data } = await db.from("profiles").select("id, role, preferences, paused_at").in("role", ["admin", "editor"]);
  return (data ?? []).filter((p) => p.role === "admin" || createdBy.includes(p.id));
}
async function say(db: Db, trial: Pick<Row, "video_id" | "client_id" | "created_by">, kind: string, words: (title: string) => Words) {
  const { data: video } = await db.from("videos").select("title").eq("id", trial.video_id).maybeSingle();
  await tell(db, await people(db, [trial.created_by]), { kind, client_id: trial.client_id, video_id: trial.video_id }, words(video?.title ?? ""));
}

// ---------------------------------------------------------------- the automatic mode

type Candidate = { video: string; version: string; client: string | null; title: string; beats: unknown; cover: string | null };

// The approved vertical videos an account hasn't had yet, the ones waiting longest first. For the
// studio's own account: the videos it made for itself.
export async function candidates(db: Db, account: { id: string; client_id: string | null }): Promise<Candidate[]> {
  let q = db
    .from("videos")
    .select("id, title, client_id, internal, post_at, versions(id, number, status, decided_at, created_at), thumbnails(storage_path, picked), scripts(beats)")
    .eq("aspect", "9:16")
    .order("updated_at")
    .limit(400);
  q = account.client_id ? q.eq("client_id", account.client_id).eq("internal", false).in("status", ["approved", "delivered"]) : q.is("client_id", null);
  const [{ data: videos }, { data: had }] = await Promise.all([q, db.from("trial_reels").select("video_id").eq("account_id", account.id).limit(2000)]);
  const seen = new Set((had ?? []).map((t) => t.video_id));
  const now = Date.now();
  return (videos ?? [])
    .flatMap((v) => {
      const version = usableVersion(v.versions, !account.client_id);
      // One already out for everyone isn't a trial any more.
      if (seen.has(v.id) || !version || (v.post_at && Date.parse(v.post_at) <= now)) return [];
      return [{ at: version.decided_at ?? version.created_at, c: { video: v.id, version: version.id, client: v.client_id, title: v.title, beats: v.scripts?.beats, cover: v.thumbnails?.find((x) => x.picked)?.storage_path ?? null } }];
    })
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((x) => x.c);
}

// The latest version the client approved; for the studio's own videos, nobody else approves: the
// latest one.
export function usableVersion<V extends { number: number; status: string }>(versions: V[] | null, own: boolean): V | null {
  return (versions ?? []).filter((v) => own || v.status === "approved").sort((a, b) => b.number - a.number)[0] ?? null;
}

// Plans the hours of the next week that are still free, for every account in automatic mode. Only
// clients' accounts have one: it posts what they approved, and nobody approves the studio's own.
export async function fillPlans(db: Db, accountId?: string) {
  let q = db.from("trial_plans").select("account_id, days, post_time, graduation, analytics_accounts(id, client_id, name, handle, timezone, active, analytics_connections(status, scopes))").eq("active", true);
  if (accountId) q = q.eq("account_id", accountId);
  const { data: plans } = await q;
  for (const plan of plans ?? []) {
    const account = plan.analytics_accounts;
    if (!account?.active || !account.client_id || account.analytics_connections?.status !== "active" || !canPublish(account.analytics_connections.scopes)) continue;
    const hours = hoursOf(plan, validZone(account.timezone), Date.now());
    if (!hours.length) continue;
    const { data: taken } = await db
      .from("trial_reels")
      .select("post_at")
      .eq("account_id", account.id)
      .gte("post_at", iso(Date.now() - HOUR))
      .lte("post_at", iso(Date.now() + (AHEAD_DAYS + 1) * 24 * HOUR));
    // One that someone planned within the hour counts for that hour.
    const free = hours.filter((h) => !(taken ?? []).some((x) => Math.abs(Date.parse(x.post_at) - Date.parse(h)) < HOUR));
    if (!free.length) continue;
    const next = await candidates(db, account);
    const rows = free.slice(0, next.length).map((post_at, i) => ({
      account_id: account.id,
      account_name: account.handle ?? account.name,
      client_id: next[i].client,
      video_id: next[i].video,
      version_id: next[i].version,
      caption: captionFrom(asBeats(next[i].beats), next[i].title),
      cover_path: next[i].cover,
      post_at,
      graduation: plan.graduation,
      auto: true,
    }));
    for (const row of rows) {
      const { error } = await db.from("trial_reels").insert(row);
      // 23505: another run planned that hour, or that video, first.
      if (error && error.code !== "23505") console.error("[trials] plan", error.message);
    }
  }
}

// ---------------------------------------------------------------- sending

export async function anythingDue(db: Db): Promise<boolean> {
  const now = iso();
  const { data } = await db.from("trial_reels").select("id").in("status", ["planned", "sending"]).lte("post_at", now).or(`try_after.is.null,try_after.lte.${now}`).limit(1);
  return !!data?.length;
}

async function sendDue(db: Db, until: number) {
  const now = iso();
  const stale = iso(Date.now() - CLAIM_MS);
  const { data: due } = await db
    .from("trial_reels")
    .select("id")
    .in("status", ["planned", "sending"])
    .lte("post_at", now)
    .or(`try_after.is.null,try_after.lte.${now}`)
    .or(`claimed_at.is.null,claimed_at.lt.${stale}`)
    .order("post_at")
    .limit(40);
  await inBatches(due ?? [], 4, async ({ id }) => {
    if (Date.now() > until - 20_000) return;
    // Taken by one run only.
    const { data: trial } = await db.from("trial_reels").update({ status: "sending", claimed_at: iso() }).eq("id", id).in("status", ["planned", "sending"]).or(`claimed_at.is.null,claimed_at.lt.${stale}`).select("*").maybeSingle();
    if (trial) await sendOne(db, trial, until).catch((e) => failed(db, trial, e));
  });
}

// Takes one trial as far as it goes. It can be stopped anywhere and taken up again by a later run:
// what Instagram gave is written down at once, and Instagram is asked where things are before
// anything is sent again.
async function sendOne(db: Db, trial: Row, until: number) {
  const keep = async (fields: Database["public"]["Tables"]["trial_reels"]["Update"]) => {
    const { error } = await db.from("trial_reels").update(fields).eq("id", trial.id);
    if (error) throw new Error(error.message);
    Object.assign(trial, fields);
  };
  const [{ data: account }, { data: video }, { data: opening }] = await Promise.all([
    trial.account_id ? db.from("analytics_accounts").select("external_id, client_id, details, active, analytics_connections(status, scopes, secrets)").eq("id", trial.account_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("videos").select("client_id, internal, status, versions(id, number, status, storage_path)").eq("id", trial.video_id).maybeSingle(),
    trial.opening_id ? db.from("trial_openings").select("status, storage_path").eq("id", trial.opening_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!account?.active || account.client_id !== trial.client_id) throw new TrialRefused("account", "stop");
  const connection = account.analytics_connections;
  const signedIn = unseal<MetaKeys>(connection?.secrets);
  if (connection?.status !== "active" || !signedIn) throw new TrialRefused("signin", "stop");
  const keys = keysFor(signedIn, (account.details as { page?: string } | null)?.page);

  // Already with Instagram: where is it?
  let held: Awaited<ReturnType<typeof heldState>> | null = null;
  if (trial.container_id) {
    held = await withKey(keys, (key) => heldState(key, trial.container_id!)).catch(async (e) => {
      // A container that failed never went out: a new one is made, now or later.
      if (e instanceof TrialRefused && !e.unsure && e.problem !== "signin" && e.problem !== "permission") await keep({ container_id: null, publishing_at: null });
      throw e;
    });
    if (held === "expired") {
      await keep({ container_id: null, publishing_at: null });
      held = null;
    }
  }

  if (!trial.container_id) {
    if (!canPublish(connection.scopes)) throw new TrialRefused("permission", "stop");
    if (Date.now() - Date.parse(trial.post_at) > LATE_MS) throw new TrialRefused("late", "stop");
    // Only what the client approved goes out, as they last approved it, whatever happened since it
    // was planned. The studio's own video goes out as it was picked.
    const own = !video?.client_id;
    const version = own || trial.opening_id ? video?.versions.find((v) => v.id === trial.version_id) : usableVersion(video!.versions, false);
    if (!video || !version || (!own && (video.internal || version.status !== "approved" || !["approved", "delivered"].includes(video.status)))) throw new TrialRefused("approval", "stop");
    let path = version.storage_path;
    if (trial.opening_id) {
      if (!opening || opening.status === "failed") throw new TrialRefused("opening", "stop");
      if (opening.status !== "ready" || !opening.storage_path) {
        // Still being made: looked at again by the next run.
        await keep({ status: "planned", claimed_at: null, problem: null });
        return;
      }
      path = opening.storage_path;
    }
    const [{ data: file }, { data: cover }] = await Promise.all([
      db.storage.from("versions").createSignedUrl(path, LINK_S),
      trial.cover_path ? db.storage.from("versions").createSignedUrl(trial.cover_path, LINK_S) : Promise.resolve({ data: null }),
    ]);
    if (!file?.signedUrl) throw new TrialRefused("video", "stop");
    const container = await withKey(keys, (key) => holdReel(key, account.external_id, { video: file.signedUrl, cover: cover?.signedUrl ?? null, caption: trial.caption, graduation: trial.graduation === "auto" ? "auto" : "manual" }));
    await keep({ container_id: container, publishing_at: null });
  }

  for (let look = 0; held !== "ready" && held !== "published"; look++) {
    const pause = LOOKS_MS[Math.min(look, LOOKS_MS.length - 1)];
    if (Date.now() + pause > until) {
      // Instagram is still fetching it: the next run goes on from here.
      await keep({ claimed_at: null });
      return;
    }
    await wait(pause);
    held = await withKey(keys, (key) => heldState(key, trial.container_id!)).catch(async (e) => {
      if (e instanceof TrialRefused && e.unsure) return "waiting" as const;
      if (e instanceof TrialRefused && e.problem !== "signin" && e.problem !== "permission") await keep({ container_id: null, publishing_at: null });
      throw e;
    });
    if (held === "expired") throw new TrialRefused("meta", "soon");
  }

  let media: { id: string; link: string | null } | null = null;
  if (held === "ready") {
    await keep({ publishing_at: iso() });
    const id = await withKey(keys, (key) => publishReel(key, account.external_id, trial.container_id!)).catch(async (e) => {
      // A plain no: it isn't out. Without one, it may be.
      if (e instanceof TrialRefused && !e.unsure) await keep({ publishing_at: null });
      throw e;
    });
    if (id) media = { id, link: await linkOf(keys[0], id) };
  }
  const since = trial.publishing_at ?? iso();
  if (!media) {
    // The starts of one video carry the same caption: the ones already known aren't this one.
    const { data: known } = await db.from("trial_reels").select("media_id").eq("account_id", trial.account_id!).not("media_id", "is", null).gte("posted_at", iso(Date.parse(since) - 24 * HOUR));
    media = await withKey(keys, (key) => findReel(key, account.external_id, trial.caption, since, (known ?? []).map((k) => k.media_id!))).catch(() => null);
  }
  await keep({ status: "posted", posted_at: held === "published" ? since : iso(), media_id: media?.id ?? null, permalink: media?.link ?? null, claimed_at: null, problem: null, problem_note: null, try_after: null, numbers_problem: media ? null : "unlinked" });
  await say(db, trial, "trial_posted", (title) => (fr) => ({ title: fr ? `Reel d'essai publié : ${title}` : `Trial reel posted: ${title}`, body: fr ? "Ses chiffres arrivent demain." : "Its numbers come in tomorrow." }));
}

// What a refusal leads to: again in a few minutes, tomorrow, or a person.
async function failed(db: Db, trial: Row, e: unknown) {
  const refusal = e instanceof TrialRefused ? e : new TrialRefused("meta", "soon", null);
  if (!(e instanceof TrialRefused)) console.error("[trials]", trial.id, e);
  const tries = trial.tries + 1;
  const late = Date.now() - Date.parse(trial.post_at) > LATE_MS;
  // Instagram has the video, or may even have published it: it is asked again, never sent again.
  const held = !!trial.container_id;
  const again = !late && (refusal.next === "tomorrow" || (refusal.next === "soon" && tries < TRIES)) ? (refusal.next === "tomorrow" ? 24 * HOUR : tries * 10 * 60_000) : null;
  const problem: Problem = late && refusal.next !== "stop" ? "late" : refusal.problem;
  await db
    .from("trial_reels")
    .update({ status: again ? (held && refusal.next === "soon" ? "sending" : "planned") : "failed", claimed_at: null, tries: refusal.next === "tomorrow" ? 0 : tries, try_after: again ? iso(Date.now() + again) : null, problem, problem_note: refusal.note?.slice(0, 300) ?? null, ...(refusal.next === "tomorrow" ? { container_id: null, publishing_at: null } : {}) })
    .eq("id", trial.id);
  // A few minutes' wait isn't news; a day's is, once.
  if (again && (problem !== "limit" || trial.problem === "limit")) return;
  await say(db, trial, "trial_failed", (title) => (fr) => {
    const words = PROBLEM[problem];
    return { title: fr ? `${words.title.fr} : ${title}` : `${words.title.en}: ${title}`, body: fr ? words.what.fr : words.what.en };
  });
}

// ---------------------------------------------------------------- numbers

async function readNumbers(db: Db) {
  const now = Date.now();
  const { data } = await db
    .from("trial_reels")
    .select("id, media_id, posted_at, numbers_at, metrics, history, analytics_accounts(details, analytics_connections(status, secrets))")
    .eq("status", "posted")
    .not("media_id", "is", null)
    .not("account_id", "is", null)
    .gte("posted_at", iso(now - 31 * 24 * HOUR))
    .order("numbers_at", { nullsFirst: true })
    .limit(300);
  const due = (data ?? []).filter((t) => numbersDue(t.posted_at!, t.numbers_at, now)).slice(0, 60);
  await inBatches(due, 5, async (t) => {
    // Written first: two runs at once don't read the same one.
    let claim = db.from("trial_reels").update({ numbers_at: iso() }).eq("id", t.id);
    claim = t.numbers_at ? claim.eq("numbers_at", t.numbers_at) : claim.is("numbers_at", null);
    const { data: mine } = await claim.select("id");
    if (!mine?.length) return;
    const account = t.analytics_accounts;
    const signedIn = account?.analytics_connections?.status === "active" ? unseal<MetaKeys>(account.analytics_connections.secrets) : null;
    if (!signedIn) return void (await db.from("trial_reels").update({ numbers_problem: "signin" }).eq("id", t.id));
    let last: unknown = null;
    // The Page's own key first: the Instagram numbers of Analytics are read with it.
    for (const key of keysFor(signedIn, (account!.details as { page?: string } | null)?.page).reverse()) {
      try {
        const metrics = await numbersOf(key, t.media_id!);
        const hours = (Date.now() - Date.parse(t.posted_at!)) / HOUR;
        const history = metrics.views === undefined ? asHistory(t.history) : grown(asHistory(t.history), hours, metrics.views);
        await db.from("trial_reels").update({ metrics: { ...(t.metrics as object), ...metrics } as Json, history: history as unknown as Json, numbers_problem: null }).eq("id", t.id);
        return;
      } catch (e) {
        last = e;
      }
    }
    // A passing trouble is tried again at the next reading; a refusal is said on the screen.
    if (last instanceof ProviderError && last.busy) return;
    if (!(last instanceof ProviderError)) console.error("[trials] numbers", last);
    await db.from("trial_reels").update({ numbers_problem: last instanceof ProviderError && last.expired ? "signin" : "refused" }).eq("id", t.id);
  });
}

// ---------------------------------------------------------------- the end of a trial

// Three days on, a trial that waits for a person says so. The starts of one video are one notice.
async function remind(db: Db) {
  const { data } = await db
    .from("trial_reels")
    .update({ reminded_at: iso() })
    .eq("status", "posted")
    .eq("graduation", "manual")
    .is("reminded_at", null)
    .is("shared_at", null)
    .lte("posted_at", iso(Date.now() - TRIAL_HOURS * HOUR))
    .select("video_id, client_id, created_by, account_id, posted_at");
  const told = new Set<string>();
  for (const t of data ?? []) {
    const key = `${t.video_id}:${t.account_id}`;
    // One found a week late (the app was off) is no news.
    if (told.has(key) || Date.now() - Date.parse(t.posted_at!) > 10 * 24 * HOUR) continue;
    told.add(key);
    await say(db, t, "trial_done", (title) => (fr) => ({ title: fr ? `Essai terminé : ${title}` : `Trial over: ${title}`, body: fr ? "Regardez ses chiffres, puis partagez-le à tous dans l'app Instagram." : "Look at its numbers, then share it with everyone in the Instagram app." }));
  }
}
