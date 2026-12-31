// Runs real edit jobs against the linked Supabase project, with a stand-in for
// Claude's planner. Opt in with ENGINE_INTEGRATION=1; cleans up after itself.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { db } from "../src/config.ts";
import { processJob, type Job } from "../src/job.ts";
import type { designPass } from "../src/design.ts";
import type { CheckInput, checkSkills } from "../src/skillcheck.ts";
import type { scoreSound } from "../src/sound.ts";
import { timelineOf, type EditPlan, type PlanInput } from "../src/plan.ts";
import { runThumbnails, type ThumbnailRow } from "../src/thumbnails.ts";
import type { Preview } from "../src/preview.ts";
import type { Typography } from "../src/typefaces.ts";
import { CUT, EXTRAS, makeClip, makeLogo, shot, txt } from "./fixtures.ts";

const enabled = process.env.ENGINE_INTEGRATION === "1";
const tag = `engine-it-${Date.now().toString(36)}`;
let dir: string;
let clientId: string;
let videoId: string;
let editorId: string;

// A look the studio picked: nothing the engine would choose by itself.
const LOOK: Typography = {
  fonts: { title: "bebas", accent: "caveat", text: "inter" },
  colors: { title: "#FFFFFF", accent: "#FF5C8A", text: "#FFFFFF", highlight: "#FF5C8A", background: "#101018" },
  writing: "classic",
  source: "video",
};

async function queue(fields: Partial<Job> & { source: Job["source"] }) {
  const { data, error } = await db
    .from("edit_jobs")
    .insert({ video_id: videoId, source: fields.source, instructions: fields.instructions ?? null, base_version_id: fields.base_version_id ?? null, restyle: fields.restyle ?? false, status: "running", attempts: 1, started_at: new Date().toISOString() })
    .select("id, video_id, source, instructions, base_version_id, attempts, restyle")
    .single();
  if (error) throw error;
  return data as Job;
}

before(async () => {
  if (!enabled) return;
  dir = await mkdtemp(path.join(os.tmpdir(), "magik-it-"));
  const { data: u } = await db.auth.admin.createUser({ email: `${tag}@example.com`, email_confirm: true });
  editorId = u.user!.id;
  // Everything belongs to an agency: the first one here.
  const { data: agency } = await db.from("agencies").select("id").eq("slug", "magik").single();
  const agency_id = agency!.id;
  await db.from("profiles").insert({ id: editorId, email: `${tag}@example.com`, role: "editor", full_name: "IT editor", agency_id, preferences: { lang: "en" } });
  const { data: c } = await db.from("clients").insert({ name: tag, agency_id }).select("id").single();
  clientId = c!.id;
  const logo = path.join(dir, "logo.png");
  await makeLogo(logo);
  await db.storage.from("brand").upload(`${clientId}/logo.png`, await readFile(logo), { contentType: "image/png" });
  await db.from("brand_kits").insert({ client_id: clientId, colors: ["#1E1D1B", "#F2C14E"], fonts: ["Inter"], style_rules: "Captions always on.", logo_path: `${clientId}/logo.png` });
  const { data: v } = await db.from("videos").insert({ client_id: clientId, title: "IT launch", aspect: "9:16", status: "editing", editor_id: editorId }).select("id").single();
  videoId = v!.id;
  await db.from("scripts").insert({ video_id: videoId, body: "Hook on the pour. End with Available now.", shot_list: [{ text: "Pour" }, { text: "Barista" }], status: "approved" });
  for (const [i, spec] of [
    { label: "POUR", w: 1280, h: 720, seconds: 4, tone: 440, color: "#8B5A2B" },
    { label: "BARISTA", w: 720, h: 1280, seconds: 3, tone: null, color: "#2E6BD8" },
  ].entries()) {
    const file = path.join(dir, `take${i}.mp4`);
    await makeClip({ ...spec, file });
    const storagePath = `${videoId}/take${i}.mp4`;
    await db.storage.from("footage").upload(storagePath, await readFile(file), { contentType: "video/mp4" });
    await db.from("footage").insert({ video_id: videoId, storage_path: storagePath, file_name: `take${i}.mp4` });
  }
});

after(async () => {
  if (!enabled) return;
  for (const [bucket, folder] of [["footage", videoId], ["versions", videoId], ["versions", `${videoId}/preview`], ["versions", `${videoId}/thumbs`]]) {
    const { data } = await db.storage.from(bucket).list(folder);
    if (data?.length) await db.storage.from(bucket).remove(data.map((o) => `${folder}/${o.name}`));
  }
  await db.storage.from("brand").remove([`${clientId}/logo.png`]);
  await db.from("clients").delete().eq("id", clientId);
  await db.auth.admin.deleteUser(editorId);
  await rm(dir, { recursive: true, force: true });
});

const firstCut: EditPlan = {
  ...EXTRAS,
  look: "natural",
  summary: "Pour hook, then the barista, then the end card.",
  segments: [
    shot("C1", 0.5, 2.5, "hook: pour"),
    shot("C2", 0, 2, "barista"),
  ],
  on_screen_text: [txt("Pumpkin latte is back", 0, 2, "title", "top")],
  end_card: { include: true, headline: "Available now", seconds: 1.5, transition: CUT },
  open_questions: ["Is the barista shot bright enough?"],
};

// A sound designer that keeps the dialogue alone, so no test calls Claude.
const quiet: typeof scoreSound = async (_req, plan) => ({
  plan: { ...plan, music: { ...plan.music, track: null } },
  report: { concept: "dialogue only", notes: "", track: null, start: 0, at: 0, align: "start", sfx: [], trend: null, credits: [], limits: [] },
  problems: [],
  usage: "stub sound",
});

// A motion designer that can't draw: the engine's own graphics go out instead.
let drawn = 0;
const noDesigner: typeof designPass = async () => {
  drawn++;
  throw new Error("no designer in the tests");
};

// The look back at the cut: one thing left to do the first two times, nothing after.
const checks: CheckInput[] = [];
const checker: typeof checkSkills = async (input) => {
  checks.push(input);
  const done = checks.length > 2;
  return {
    check: { asked: [{ ask: "Keep it short", done: done ? "yes" : "partly", at: 1, fix: done ? "" : "Shorten the pour" }], skills: input.request.skills.map((k) => ({ name: k.name, state: "applied" as const, weight: "better" as const, at: null, fix: "" })), verdict: "" } as unknown as Awaited<ReturnType<typeof checkSkills>>["check"],
    usage: "stub check",
  };
};

test("first edit: Claude's inputs, the rendered draft and the hand-off", { skip: !enabled }, async () => {
  await db.from("videos").update({ edit_wishes: { captions: "none", show: "The pour", rubbish: 1 } }).eq("id", videoId);
  const job = await queue({ source: "launch", instructions: "Keep it short" });
  let seen: PlanInput | null = null;
  const passes: PlanInput[] = [];
  await processJob(
    job,
    async (input) => {
      seen ??= input; // the first pass; the self-review comes after
      passes.push(input);
      return { plan: firstCut, usage: "stub" };
    },
    quiet,
    noDesigner,
    checker,
  );

  // Planned, looked at, gone over with what was missing, looked at again, gone over once more.
  assert.equal(passes.length, 3);
  assert.equal(checks.length, 2, "looked at twice, never more");
  assert.ok(checks[0].request.skills.length > 10 && !checks[0].onlyAsked, "every skill the editor had is checked");
  assert.match(passes[1].previous!.comments.map((c) => c.body).join("\n"), /\[must\].*Keep it short.*Shorten the pour/);
  assert.match(passes[0].wishes ?? "", /The pour/, "the choices made at launch reach the editor");
  assert.equal(drawn, 1, "a first version goes to the motion designer");

  assert.ok(seen, "planner was called");
  const input = seen as PlanInput;
  assert.equal(input.clips.length, 2);
  assert.ok(input.clips.every((c) => c.sheets.length > 0), "every clip has contact sheets");
  assert.equal(input.clips[1].hasAudio, false);
  assert.deepEqual(input.shots, ["Pour", "Barista"]);
  assert.equal(input.brandKit?.hasLogo, true);
  assert.equal(input.previous, null);

  const { data: j } = await db.from("edit_jobs").select("status, error, result_version_id").eq("id", job.id).single();
  assert.equal(j?.status, "done", j?.error ?? "");
  const { data: version } = await db.from("versions").select("number, status, made_by, notes, edit_plan, storage_path, sound").eq("id", j!.result_version_id!).single();
  assert.equal((version?.sound as { concept?: string } | null)?.concept, "dialogue only");
  assert.match(version?.notes ?? "", /No music/);
  assert.equal(version?.number, 1);
  assert.equal(version?.status, "draft");
  assert.equal(version?.made_by, "claude");
  assert.match(version?.notes ?? "", /barista shot bright/);
  assert.equal((version?.edit_plan as EditPlan).segments.length, 2);
  assert.equal((version?.edit_plan as EditPlan).captions.mode, "off", "no captions were asked for");
  const { data: obj } = await db.storage.from("versions").list(videoId);
  assert.ok(obj?.some((o) => version!.storage_path.endsWith(o.name)), "render uploaded");
  // What the editor walks through: a strip of frames, and the picture without its words.
  const { data: seenBy } = await db.from("versions").select("preview").eq("id", j!.result_version_id!).single();
  const preview = seenBy?.preview as Preview | null;
  assert.ok(preview?.strip && preview.clean && preview.duration > 5, JSON.stringify(preview)?.slice(0, 300));
  assert.ok(preview.peaks.length > 20, "the sound's peaks");
  const { count: asked } = await db.from("thumbnail_jobs").select("id", { count: "exact", head: true }).eq("video_id", videoId).eq("status", "queued");
  assert.equal(asked, 1, "covers are asked for with the first version");
  const { data: v } = await db.from("videos").select("status").eq("id", videoId).single();
  assert.equal(v?.status, "editor_check");
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", editorId).ilike("title", "%v1 is ready%");
  assert.equal(count, 1);
});

test("client changes: Claude gets the previous cut and comments mapped to shots", { skip: !enabled }, async () => {
  const { data: v1 } = await db.from("versions").select("id").eq("video_id", videoId).eq("number", 1).single();
  const { data: clientUser } = await db.auth.admin.createUser({ email: `${tag}-client@example.com`, email_confirm: true });
  await db.from("profiles").insert({ id: clientUser.user!.id, email: `${tag}-client@example.com`, role: "client", client_id: clientId });
  await db.from("comments").insert({ version_id: v1!.id, author_id: clientUser.user!.id, body: "Longer barista shot please", timecode_ms: 2500, drawing: { strokes: [[[0.2, 0.3], [0.6, 0.5]]] } });
  await db.from("versions").update({ status: "changes_requested" }).eq("id", v1!.id);

  const job = await queue({ source: "client_changes", base_version_id: v1!.id, instructions: "Client note: warmer" });
  let seen: PlanInput | null = null;
  await processJob(
    job,
    async (input) => {
      seen ??= input; // the first pass; the self-review comes after
      return { plan: { ...firstCut, segments: [firstCut.segments[0], shot("C2", 0, 3, "barista, longer")] }, usage: "stub" };
    },
    null,
    noDesigner,
    async (input) => {
      assert.ok(input.onlyAsked, "a revision is only checked for what was asked");
      return { check: { asked: [], skills: [] } as unknown as Awaited<ReturnType<typeof checkSkills>>["check"], usage: "stub check" };
    },
  );
  assert.equal(drawn, 1, "a version with the engine's own graphics keeps them");
  await db.auth.admin.deleteUser(clientUser.user!.id);

  const prev = (seen as PlanInput | null)?.previous;
  assert.equal(prev?.number, 1);
  assert.equal(prev?.comments.length, 1);
  assert.equal(prev?.comments[0].fromClient, true);
  assert.equal(prev?.comments[0].timecodeMs, 2500);
  const pointed = (seen as PlanInput | null)?.noteFrames;
  assert.equal(pointed?.length, 1, "Claude sees the frame the note points at");
  assert.match(pointed![0].label, /2\.50s.*Longer barista.*drawn/);
  const { data: j } = await db.from("edit_jobs").select("status, error").eq("id", job.id).single();
  assert.equal(j?.status, "done", j?.error ?? "");
  const { data: v2 } = await db.from("versions").select("number").eq("video_id", videoId).order("number", { ascending: false }).limit(1).single();
  assert.equal(v2?.number, 2);
});

const planned = async (): Promise<never> => {
  throw new Error("nothing should be planned here");
};

test("a change of look draws the same cut again and plans nothing", { skip: !enabled }, async () => {
  const { data: base } = await db.from("versions").select("id, number, edit_plan, sound").eq("video_id", videoId).order("number", { ascending: false }).limit(1).single();
  await db.from("videos").update({ typography: LOOK }).eq("id", videoId);
  const job = await queue({ source: "editor_fix", base_version_id: base!.id, restyle: true });
  await processJob(job, planned, planned, planned, planned);
  const { data: j } = await db.from("edit_jobs").select("status, error, result_version_id").eq("id", job.id).single();
  assert.equal(j?.status, "done", j?.error ?? "");
  const { data: next } = await db.from("versions").select("number, edit_plan, sound").eq("id", j!.result_version_id!).single();
  assert.equal(next!.number, base!.number + 1);
  const [was, is] = [base!.edit_plan as EditPlan, next!.edit_plan as EditPlan];
  assert.deepEqual(is.segments, was.segments);
  assert.deepEqual(is.on_screen_text, was.on_screen_text);
  assert.equal(timelineOf(is).length, timelineOf(was).length);
  assert.equal(is.captions.preset, "classic", "the look's way of writing captions");
  assert.deepEqual(next!.sound, base!.sound);
  const { data: v } = await db.from("videos").select("typography").eq("id", videoId).single();
  assert.deepEqual(v?.typography, LOOK, "the look stays the one the studio picked");
  const { data: worn } = await db.from("versions").select("preview").eq("video_id", videoId).order("number", { ascending: false }).limit(1).single();
  assert.deepEqual((worn?.preview as Preview).look, LOOK, "the version remembers the look it wears");
});

test("a look asked for in the notes stays on the video", { skip: !enabled }, async () => {
  const { data: base } = await db.from("versions").select("id").eq("video_id", videoId).order("number", { ascending: false }).limit(1).single();
  const job = await queue({ source: "editor_fix", base_version_id: base!.id, instructions: "Titles in yellow" });
  let calls = 0;
  await processJob(job, async () => (calls++, { plan: { ...firstCut, restyle: { title_color: "#FFD60A" } } as EditPlan, usage: "stub" }), null, noDesigner, null);
  const { data: j } = await db.from("edit_jobs").select("status, error").eq("id", job.id).single();
  assert.equal(j?.status, "done", j?.error ?? "");
  assert.equal(calls, 1, "notes on a version change what they ask for: no second pass over the cut");
  const { data: v } = await db.from("videos").select("typography").eq("id", videoId).single();
  const look = v?.typography as Typography;
  assert.equal(look.colors.title, "#FFD60A");
  assert.deepEqual(look.fonts, LOOK.fonts);
});

test("covers: drawn from the clean picture, one picked, reworded in place", { skip: !enabled }, async () => {
  const { data: rows } = await db.from("thumbnail_jobs").select("id, video_id, version_id, instructions, at_ms, base_id, headline, attempts, agency_id").eq("video_id", videoId).order("created_at", { ascending: false });
  const row = rows![0] as ThumbnailRow;
  await db.from("thumbnail_jobs").update({ status: "running" }).eq("id", row.id);
  await runThumbnails(row, async (brief) => {
    assert.match(brief.said, /Pumpkin latte is back/);
    assert.equal(brief.look.colors.title, "#FFD60A", "the video's own look");
    assert.ok(brief.frames.every((f) => !f.seen.text.some((x) => /pumpkin/i.test(x.text))), "no title burnt into the frames");
    return [
      { frame: 0, layout: "plain", lead: "The", main: "Pumpkin latte", accent: "latte", why: "It names the drink." },
      { frame: brief.frames.length - 1, layout: "band", lead: "", main: "Is back", accent: "", why: "" },
    ];
  });
  const { data: j } = await db.from("thumbnail_jobs").select("status, error").eq("id", row.id).single();
  assert.equal(j?.status, "done", j?.error ?? "");
  const { data: covers } = await db.from("thumbnails").select("id, headline, picked, storage_path, spec").eq("video_id", videoId).order("created_at");
  assert.deepEqual(covers!.map((c) => [c.headline, c.picked]), [["The Pumpkin latte", true], ["Is back", false]]);

  const { data: again } = await db.from("thumbnail_jobs").insert({ video_id: videoId, version_id: row.version_id, base_id: covers![0].id, headline: "The Maple latte", status: "running" }).select("id, video_id, version_id, instructions, at_ms, base_id, headline, attempts, agency_id").single();
  await runThumbnails(again as ThumbnailRow, planned);
  const { data: after } = await db.from("thumbnails").select("headline, picked, storage_path, spec").eq("id", covers![0].id).single();
  assert.equal(after?.headline, "The Maple latte");
  assert.equal(after?.picked, true);
  assert.notEqual(after?.storage_path, covers![0].storage_path);
  assert.equal((after?.spec as { main?: string }).main, "Maple latte");
});

test("a planner failure marks the job failed and tells the editor", { skip: !enabled }, async () => {
  const job = await queue({ source: "editor_fix", instructions: "Tighter" });
  await processJob(
    job,
    async () => {
      throw new Error("Claude declined to plan this edit.");
    },
    null,
    noDesigner,
    null,
  );
  const { data: j } = await db.from("edit_jobs").select("status, error").eq("id", job.id).single();
  assert.equal(j?.status, "failed");
  assert.equal(j?.error, "Claude declined to plan this edit.");
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", editorId).ilike("title", "The edit couldn't be finished%");
  assert.equal(count, 1);
});
