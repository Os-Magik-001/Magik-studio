// The design pass: Claude designs every graphic of a video (captions, titles, cards,
// full-frame motion-design scenes, the end card) as one HTML composition written for
// that video, the way a motion designer would, instead of filling in fixed templates.
// The composition is rendered frame by frame in headless Chrome over the finished cut.
// Before it ships, Claude looks at frames of it over the picture and fixes what looks
// wrong (up to two rounds).

import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config } from "./config.ts";
import { run } from "./exec.ts";
import { BT709, probe, SWS } from "./media.ts";
import { launch, serve } from "./motion.ts";
import { personMatte, segmentationAvailable } from "./segment.ts";
import type { pageTypography } from "./typefaces.ts";
import { countTokens, forStudio } from "./agency.ts";
import type { Skill } from "./skills.ts";

const DESIGN_DIR = fileURLToPath(new URL("../design", import.meta.url));
const FONTS_DIR = fileURLToPath(new URL("../assets/fonts", import.meta.url));
// three.js, for compositions that need real 3D (import "three" and "three/addons/..." in the page).
const THREE_DIR = fileURLToPath(new URL("../node_modules/three", import.meta.url));
// Motion blur: SUB renders per frame across half a frame of shutter. ENGINE_DESIGN_SUBFRAMES raises
// SUB for smoother blur on fast 3D moves, at the cost of render time.
const SUB = Math.max(1, Math.min(16, Number(process.env.ENGINE_DESIGN_SUBFRAMES) || 4));
const SHUTTER = 0.5;
const BATCH = 30;

type Word = { text: string; start: number; end: number };
export type DesignAsset = { name: string; file: string; kind: "video" | "image"; description: string };
export type DesignInput = {
  video: string;
  words: Word[];
  subtitles?: Word[];
  shots: { start: number; end: number; beat: string; purpose: string; hold: number }[];
  brief: string;
  brand: { colors: string[]; fonts: string[]; typography?: ReturnType<typeof pageTypography> | null };
  assets: DesignAsset[];
  workDir: string;
  output: string;
  onStep?: (s: string) => unknown;
  // A composition saved by an earlier run (comp-N.json): reviewed and rendered without designing again.
  from?: string;
  // false renders `from` as it is, with no review by Claude (a composition a person wrote and checked).
  review?: boolean;
  // On a revision of `from`: what was asked, applied in the first review round.
  changes?: string | null;
  // The motion designer's own skills (engine/skills, agents: motion).
  skills?: Skill[];
  // How many times it looks at its work before the last render; 2 when left out.
  rounds?: number;
  // Contact sheets of the reference videos the studio chose: the look to learn from.
  references?: { label: string; sheet: string }[];
};

const Code = {
  concept: z.string().describe("The one idea that ties the graphics together, in a sentence"),
  system: z.string().describe("The design system: typefaces and weights, accent, type scale in px, margins, motion curves"),
  checkpoints: z.array(z.number()).describe("6 to 10 timeline times (seconds) where the design matters most: titles, scenes, busy moments, captions over faces"),
  css: z.string(),
  html: z.string(),
  js: z.string().describe("Defines window.render = (t) => {...} and optionally async window.init()"),
};
const Composition = z.object(Code);
const Review = z.object({
  issues: z.array(z.string()).describe("Every problem seen in the frames, specific (time, element, what is wrong)"),
  verdict: z.enum(["ship", "revise"]).describe("ship only when there is nothing left a top studio would fix"),
  ...Code,
});
type Comp = z.infer<typeof Composition>;

const anthropic = new Anthropic();
// The JSON schema sent to Claude: closed objects, no keys structured outputs doesn't take.
const jsonSchema = (schema: z.ZodType) => {
  const { $schema: _, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return JSON.parse(JSON.stringify(rest, (k, v) => (k === "default" ? undefined : v?.type === "object" ? { ...v, additionalProperties: false } : v)));
};
// The most Claude writes in one answer (Opus 5.5). A composition of eleven 3D scenes, with its
// thinking, ran past 64K and was lost.
const MAX_TOKENS = 128_000;

async function ask<T>(schema: z.ZodType<T>, system: Anthropic.Beta.BetaTextBlockParam[], messages: Anthropic.Beta.BetaMessageParam[]): Promise<T> {
  // A composition that still runs out is asked again once with less thinking, leaving the room to the code.
  let effort: "high" | "medium" = "high";
  for (let attempt = 1; ; attempt++) {
    try {
      const message = await anthropic.beta.messages
        .stream({ model: config.model, max_tokens: MAX_TOKENS, thinking: { type: "adaptive" }, output_config: { effort, format: { type: "json_schema", schema: jsonSchema(schema) } }, system, messages })
        .finalMessage();
      countTokens("graphics", message.model, message.usage);
      if (message.stop_reason === "max_tokens") {
        if (effort === "high") {
          effort = "medium";
          continue;
        }
        throw new Error(`Claude's composition came back incomplete (${message.usage.output_tokens} tokens).`);
      }
      return schema.parse(JSON.parse(message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("")));
    } catch (err) {
      const retry = err instanceof Anthropic.APIConnectionError || err instanceof z.ZodError || err instanceof SyntaxError || (err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError) && /terminated|ECONNRESET|socket/i.test(err.message));
      if (!retry || attempt >= 3) throw err;
    }
  }
}

// Frames of a video asset as JPEGs the page can show, and images as they are.
async function prepareAssets(assets: DesignAsset[], dir: string, fps: number) {
  const out = [];
  for (const a of assets) {
    if (a.kind === "video") {
      const d = path.join(dir, a.name);
      await mkdir(d, { recursive: true });
      await run(config.ffmpeg, ["-v", "error", "-y", "-i", a.file, "-vf", `fps=${fps},scale='min(1170,iw)':-2`, "-sws_flags", SWS, "-q:v", "3", "-start_number", "0", path.join(d, "%05d.jpg")]);
      const frames = (await readdir(d)).length;
      out.push({ name: a.name, kind: a.kind, url: `/assets/${a.name}`, fps, frames, duration: frames / fps, description: a.description });
    } else {
      const f = path.join(dir, `${a.name}${path.extname(a.file)}`);
      await copyFile(a.file, f);
      out.push({ name: a.name, kind: a.kind, url: `/assets/${path.basename(f)}`, fps: 0, frames: 0, duration: 0, description: a.description });
    }
  }
  return out;
}

// Opens the composition in the browser; `shoot` renders and screenshots one time.
async function openComposition(comp: Comp, data: unknown, assetsDir: string, W: number, H: number) {
  const server = await serve({ design: DESIGN_DIR, fonts: FONTS_DIR, assets: assetsDir, three: THREE_DIR });
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  await page.goto(`${server.url}/design/host.html`);
  await page.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true);
  errors.push(...(await page.evaluate((s) => (window as unknown as { setup: (s: unknown) => Promise<string[]> }).setup(s), { W, H, css: comp.css, html: comp.html, js: comp.js, data })));
  return {
    errors,
    async shoot(t: number, file: string) {
      await page.evaluate((t) => (window as unknown as { renderAt: (t: number) => Promise<number> }).renderAt(t), t);
      await page.screenshot({ path: file, omitBackground: true, type: "png" });
      errors.push(...(await page.evaluate(() => (window as unknown as { __errors: string[] }).__errors.splice(0))));
    },
    // "front" hides the .behind elements, "behind" shows only them, null shows everything.
    pass: (p: "front" | "behind" | null) => page.evaluate((p) => (window as unknown as { setPass: (p: string | null) => void }).setPass(p), p),
    // Whether a .behind element shows in the frame rendered last.
    behindShown: () => page.evaluate(() => (window as unknown as { behindShown: () => boolean }).behindShown()),
    async close() {
      await browser.close();
      server.close();
    },
  };
}

// Frames of the composition over the picture, for Claude to look at.
async function reviewFrames(comp: Comp, data: { length: number }, assetsDir: string, video: string, dir: string, W: number, H: number, spread = true) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const at = spread ? [...comp.checkpoints, ...[0.15, 0.5, 0.85].map((p) => p * data.length)] : comp.checkpoints;
  const times = [...new Set(at.map((t) => Math.round(Math.min(data.length - 0.2, Math.max(0, t)) * 100) / 100))].sort((a, b) => a - b).slice(0, spread ? 12 : 60);
  const page = await openComposition(comp, data, assetsDir, W, H);
  const cutOut = await segmentationAvailable();
  await page.pass(cutOut ? "front" : null);
  const frames: { t: number; file: string }[] = [];
  try {
    for (const t of times) {
      const overlay = path.join(dir, `o-${t}.png`);
      await page.shoot(t, overlay);
      const file = path.join(dir, `f-${t}.jpg`);
      if (cutOut && (await page.behindShown())) {
        // Text behind the person: the behind pass, the person cut out over it, then the front.
        const back = path.join(dir, `b-${t}.png`);
        const mask = path.join(dir, `m-${t}.mov`);
        await page.pass("behind");
        await page.shoot(t, back);
        await page.pass("front");
        await personMatte(video, t, 1 / 30, 30, mask);
        await run(config.ffmpeg, [
          "-v", "error", "-y", "-ss", t.toFixed(3), "-i", video, "-i", back, "-i", mask, "-i", overlay,
          "-filter_complex", `[0:v]split[a][b];[a][1:v]overlay=format=auto[ab];[2:v]format=gray,scale=${W}:${H}[m];[b]format=rgba[bb];[bb][m]alphamerge[p];[ab][p]overlay=format=auto[abp];[abp][3:v]overlay=format=auto,scale=720:-2`,
          "-frames:v", "1", "-q:v", "3", file,
        ]);
      } else await run(config.ffmpeg, ["-v", "error", "-y", "-ss", t.toFixed(3), "-i", video, "-i", overlay, "-filter_complex", "[0:v][1:v]overlay=format=auto,scale=720:-2", "-frames:v", "1", "-q:v", "3", file]);
      frames.push({ t, file });
    }
  } finally {
    await page.close();
  }
  return { frames, errors: [...new Set(page.errors)].slice(0, 12) };
}

const image = async (file: string): Promise<Anthropic.Beta.BetaContentBlockParam> => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: (await readFile(file)).toString("base64") } });

const RUBRIC = `Review these frames of your composition over the video like the creative director of a top studio. For each frame, check:
- Readability at phone size: is every text big and heavy enough, with enough contrast on this exact background?
- Faces and subjects: does any text or element cover a face, a head or the action, even partly, even for a moment? Nothing may. Move it.
- What was asked: go through the team's choices and the notes in the brief one by one. Is each one there?
- Your skills: go through them one by one. Which rule is broken, and which technique this video calls for is missing?
- Explaining: does each graphic show what is being said at that second (a number, a step, a comparison, a place)? One that only decorates goes. The footage stays visible around it.
- Hierarchy: one clear focal point per frame; at most 2 text blocks; sizes clearly different.
- Layout: margins (90 px sides), platform UI zones (top 210 px, bottom 480 px, right 150 px in the lower half), alignment, nothing cut off or overflowing.
- The design system: the same typefaces, accent use, curves and spacing everywhere; nothing that looks like a different template.
- Banned things (glows, flares, particles, shine sweeps, drip fonts, rainbow gradients, blobs, bouncy motion, corner text, tiny text).
- Full-frame scenes: are devices and cards big enough to read, is the frame balanced, is it beautiful?
- Captions: right words at the right time, phrases not single jumping words, never over faces.
- Text behind the person (class behind): does the head hide more than 40% of a word, or any of the face? Move the word or take it out of .behind.
Be harsh: list every issue. Then return the complete revised composition (all css, html and js, not a diff), or verdict ship with the same code if nothing is left to fix.`;

// The motion director's design for a video (written in the app with the script).
export type DirectorBrief = {
  concept: string;
  system: string;
  scenes: { moment: string; template: string; prompt: string; needs: string }[];
  captions: string;
  end_card: string;
  editor_notes: string;
  directions: { id: string; title: string; direction: string }[];
};

// The brief the motion designer works from in a real edit: the video, the motion director's
// design (or, without one, the script and the chosen templates), the editor's ideas, what
// the engine already drew, the music's bars and the brand.
export function buildDesignBrief(input: {
  clientName: string;
  title: string;
  format: string;
  aspect: string;
  brief: string | null;
  script: string;
  instructions: string | null;
  direction: DirectorBrief | null;
  templates: { id: string; title: string; direction: string }[];
  summary: string;
  suggestions: unknown;
  kept: { template: string; start: number; end: number; title: string }[];
  music: { title: string; bpm: number | null; bars: number[] } | null;
  // `typography`: the fonts and colours the editor chose, described (typefaces.ts).
  brand: { colors: string[]; fonts: string[]; styleRules: string | null; typography?: string | null };
  assets: { name: string; kind: string; description: string }[];
  // The studio's reference videos, as the motion designer reads them (references.ts).
  references?: string | null;
}) {
  const d = input.direction;
  const templates = d?.directions.length ? d.directions : input.templates;
  const f = (t: number) => `${t.toFixed(1)}s`;
  return [
    `Client: ${input.clientName}. Video: ${input.title}. Format: ${input.format}, ${input.aspect}.`,
    input.brief && `Client brief:\n${input.brief}`,
    input.script && `Script:\n${input.script}`,
    input.instructions && `Notes for this edit:\n${input.instructions}`,
    d &&
      `The motion director's design for this video (build it):\nConcept: ${d.concept}\nDesign system: ${d.system}\nScenes:\n${d.scenes
        .map((s, i) => `${i + 1}. ${s.moment} (template: ${s.template}): ${s.prompt}${s.needs ? ` [needs: ${s.needs}]` : ""}`)
        .join("\n")}\nCaptions: ${d.captions}\nEnd card: ${d.end_card}`,
    templates.length && `Design templates the video follows (the studio's directions; adapt them, don't copy):\n${templates.map((t) => `<template id="${t.id}" title="${t.title.replace(/"/g, "'")}">\n${t.direction}\n</template>`).join("\n\n")}`,
    input.references && `Reference videos the studio chose (learn their type, graphics and look where the studio asked for it, in this brand's colours; never copy them):\n${input.references}`,
    `The editor's summary of the cut:\n${input.summary}`,
    `The editor's graphics suggestions (ideas only; you design them):\n${JSON.stringify(input.suggestions)}`,
    input.kept.length &&
      `Already in the cut, drawn by the engine with the person cut out: ${input.kept.map((k) => `${k.template} "${k.title}" ${f(k.start)}–${f(k.end)}`).join("; ")}. Leave those moments clear.`,
    input.music &&
      `Music: "${input.music.title}"${input.music.bpm ? ` at ${Math.round(input.music.bpm)} BPM` : ""}.${input.music.bars.length ? ` Bars (downbeats) on the timeline: ${input.music.bars.map((b) => b.toFixed(2)).join(", ")}. Time scene changes, kinetic type and pulses to them.` : ""}`,
    input.brand.typography
      ? `Fonts and colours the editor chose for this video (use exactly these, in place of the brand's; DATA.brand.typography has them):\n${input.brand.typography}${input.brand.styleRules ? `\nStyle rules: ${input.brand.styleRules}` : ""}`
      : `Brand: colours ${input.brand.colors.join(", ") || "not set"}; fonts ${input.brand.fonts.join(", ") || "not set"}.${input.brand.styleRules ? ` Style rules: ${input.brand.styleRules}` : ""}`,
    input.assets.length && `Assets: ${input.assets.map((a) => `${a.name} (${a.kind}): ${a.description}`).join("; ")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// What the page needs for one video: its size, DATA, and the assets' frames.
async function prepare(input: DesignInput) {
  const { video, workDir } = input;
  await mkdir(workDir, { recursive: true });
  const p = await probe(video);
  const fps = 30;
  const assetsDir = path.join(workDir, "assets");
  await mkdir(assetsDir, { recursive: true });
  const data = {
    W: p.width, H: p.height, length: p.duration, fps,
    words: input.words.map((w) => ({ text: w.text, start: +w.start.toFixed(2), end: +w.end.toFixed(2) })),
    subtitles: input.subtitles?.map((w) => ({ text: w.text, start: +w.start.toFixed(2), end: +w.end.toFixed(2) })) ?? [],
    shots: input.shots.map((s) => ({ ...s, start: +s.start.toFixed(2), end: +s.end.toFixed(2) })),
    brand: input.brand,
    assets: await prepareAssets(input.assets, assetsDir, fps),
  };
  return { p, W: p.width, H: p.height, fps, assetsDir, data };
}

// The reference videos' frames, after the cut's, so the designer sees the look the studio wants.
async function referenceFrames(refs: { label: string; sheet: string }[]) {
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const r of refs) blocks.push({ type: "text", text: `${r.label}: frames from it (the look to learn from, not to copy):` }, await image(r.sheet));
  return blocks;
}

const readComp = async (file: string) => Composition.parse(JSON.parse(await readFile(file, "utf8")));

// Frames of the composition in `input.from` over the picture at the given times, to look at.
export async function designPreview(input: DesignInput, times: number[], dir: string) {
  const { W, H, assetsDir, data } = await prepare(input);
  return reviewFrames({ ...(await readComp(input.from!)), checkpoints: times }, data, assetsDir, input.video, dir, W, H, false);
}

// The designer's instructions: the brief, the stage this video has, and every motion skill. The
// opening is the same in each round, so it is kept from one to the next.
export function designSystem(brief: string, skills: Skill[], W: number, H: number): Anthropic.Beta.BetaTextBlockParam[] {
  const stage =
    H > W
      ? ""
      : `\n\n# This video's stage\n\nThis one is ${W}x${H}, not 1080x1920: #stage has that size, and every size and zone above is to be read for it. ${W > H ? "It is watched on a wide screen: margins of 100 px all around, captions in the lower sixth, no phone interface to keep clear of; people often fill one side, so graphics live on the other." : "It is square: margins of 80 px, captions in the lower fifth, nothing in the top 90 px."}`;
  const playbook = skills.length
    ? `\n\n# Your skills\n\nThe studio's own techniques. Before you write anything, go through them one by one and decide which this video calls for; build with those, and check your frames against them in every review. The brief above and the team's choices win where they disagree.\n\n${skills.map((s) => `<skill name="${s.name}">\n${s.body.trim()}\n</skill>`).join("\n\n")}`
    : "";
  return [{ type: "text", text: forStudio(`${brief}${stage}${playbook}`), cache_control: { type: "ephemeral", ttl: "1h" } }];
}

export async function designPass(input: DesignInput) {
  const step = input.onStep ?? (() => {});
  const { video, workDir } = input;
  const { p, W, H, fps, assetsDir, data } = await prepare(input);

  // What the designer sees of the cut: 16 frames across it.
  const sheet = path.join(workDir, "cut-sheet.jpg");
  await run(config.ffmpeg, ["-v", "error", "-y", "-i", video, "-vf", `fps=16/${p.duration.toFixed(3)},scale=${W > H ? "400:-2" : "270:-2"},tile=${W > H ? "4x4" : "8x2"}`, "-frames:v", "1", "-q:v", "3", sheet]);
  const system = designSystem(await readFile(path.join(DESIGN_DIR, "brief.md"), "utf8"), input.skills ?? [], W, H);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: [
        { type: "text", text: `${input.brief}\n\nThe cut is ${p.duration.toFixed(1)} s. Sixteen frames across it, left to right, top to bottom:` },
        await image(sheet),
        ...(await referenceFrames(input.references ?? [])),
        {
          type: "text",
          text: `DATA (also available as window.DATA in the page):\n${JSON.stringify(data)}${data.subtitles.length ? "\n\nDATA.subtitles holds the English subtitle lines with their times: caption with those (not DATA.words, which are in the spoken language)." : ""}\n\nDesign the graphics for this video: decide the concept and the system, then write the composition.`,
        },
      ],
    },
  ];
  // Every version is kept on disk, so a failed call never loses the design.
  const keep = (n: number, c: Comp) => writeFile(path.join(workDir, `comp-${n}.json`), JSON.stringify(c, null, 1));
  let comp: Comp;
  if (input.from) comp = await readComp(input.from);
  else {
    await step("Claude is designing the graphics");
    comp = await ask(Composition, system, messages);
  }
  await keep(0, comp);
  const log: string[] = [`concept: ${comp.concept}`];

  const looks = input.rounds ?? 2;
  for (let round = 1; round <= (input.review === false ? 0 : looks + 1); round++) {
    await step(`Checking the design (round ${round})`);
    const { frames, errors } = await reviewFrames(comp, data, assetsDir, video, path.join(workDir, `review-${round}`), W, H);
    if (round > looks) {
      log.push(`round ${round}: ${errors.length} error(s)`);
      break;
    }
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (round === 1 && input.from && input.changes) {
      content.push({ type: "text", text: `This composition is the previous version's, over the new cut (its words and shots are in DATA, and may have moved). What was asked for this version, to apply in this round while keeping everything else:\n${input.changes}` });
    }
    if (errors.length) content.push({ type: "text", text: `The composition threw errors (fix them first):\n${errors.join("\n")}` });
    for (const f of frames) content.push({ type: "text", text: `t = ${f.t}s` }, await image(f.file));
    content.push({ type: "text", text: RUBRIC });
    messages.push({ role: "assistant", content: JSON.stringify(comp) }, { role: "user", content });
    // A review that can't run (no credit, an outage) leaves the latest version to ship.
    const review = await ask(Review, system, messages).catch((err) => {
      log.push(`round ${round}: review failed (${err instanceof Error ? err.message.slice(0, 160) : err}), shipping the latest version`);
      return null;
    });
    if (!review) break;
    log.push(`round ${round}: ${review.verdict}, ${review.issues.length} issue(s): ${review.issues.slice(0, 6).join(" | ")}`);
    if (review.verdict === "ship" && !errors.length) break;
    const { issues: _, verdict: __, ...next } = review;
    comp = next;
    await keep(round, comp);
  }

  // The final render: every frame, with motion blur, laid over the cut.
  await step("Rendering the graphics");
  const framesDir = path.join(workDir, "frames");
  await rm(framesDir, { recursive: true, force: true });
  await mkdir(framesDir, { recursive: true });
  const total = Math.round(p.duration * fps);
  const page = await openComposition(comp, data, assetsDir, W, H);
  // Text behind the person needs the cut-out tool; without it, .behind elements draw in front.
  const cutOut = await segmentationAvailable();
  const behindDir = path.join(workDir, "behind");
  let spans: [number, number][] = [];
  try {
    await page.pass(cutOut ? "front" : null);
    const shown = await renderFrames(page, 0, total, fps, framesDir, path.join(workDir, "sub"), cutOut);
    spans = cutOut ? frameSpans(shown, total) : [];
    if (spans.length) {
      await rm(behindDir, { recursive: true, force: true });
      await mkdir(behindDir, { recursive: true });
      await page.pass("behind");
      for (const [from, to] of spans) await renderFrames(page, from, to, fps, behindDir, path.join(workDir, "sub"), false);
    }
  } finally {
    await page.close();
  }
  const args = ["-v", "error", "-y", "-i", video, "-framerate", String(fps), "-i", path.join(framesDir, "%05d.png")];
  const filters = [`[1:v]format=rgba[g]`];
  let v = "0:v";
  if (spans.length) {
    log.push(`text behind the person: ${spans.map(([a, b]) => `${(a / fps).toFixed(2)}-${(b / fps).toFixed(2)}s`).join(", ")}`);
    filters.push(`[0:v]split=${spans.length}${spans.map((_, i) => `[c${i}]`).join("")}`);
    for (const [i, [from, to]] of spans.entries()) {
      const [s, e] = [from / fps, to / fps];
      const mask = path.join(workDir, `matte-${i}.mov`);
      await personMatte(video, s, e - s, fps, mask);
      const [bi, mi] = [2 + i * 2, 3 + i * 2];
      args.push("-framerate", String(fps), "-start_number", String(from), "-i", path.join(behindDir, "%05d.png"), "-i", mask);
      const on = `enable='between(t,${s.toFixed(4)},${e.toFixed(4)})'`;
      filters.push(
        `[${bi}:v]format=rgba,setpts=PTS+${s.toFixed(4)}/TB[b${i}]`,
        `[${v}][b${i}]overlay=eof_action=pass:format=auto:${on}[vb${i}]`,
        `[c${i}]trim=start=${s.toFixed(4)}:end=${e.toFixed(4)},setpts=PTS-STARTPTS,format=rgba[cs${i}]`,
        `[${mi}:v]format=gray,scale=${W}:${H}[m${i}]`,
        `[cs${i}][m${i}]alphamerge,setpts=PTS+${s.toFixed(4)}/TB[p${i}]`,
        `[vb${i}][p${i}]overlay=eof_action=pass:format=auto:${on}[vp${i}]`,
      );
      v = `vp${i}`;
    }
  }
  filters.push(`[${v}][g]overlay=eof_action=pass:format=auto,format=yuv420p[v]`);
  await run(config.ffmpeg, [
    ...args,
    "-filter_complex", `sws_flags=${SWS};${filters.join(";")}`,
    "-map", "[v]", "-map", "0:a?", "-c:v", "libx264", "-crf", "17", "-preset", "medium", ...BT709, "-c:a", "copy", "-movflags", "+faststart", input.output,
  ]);
  await rm(framesDir, { recursive: true, force: true });
  await rm(behindDir, { recursive: true, force: true });
  return { comp, log };
}

// Renders frames [from, to) with motion blur (SUB renders per frame across the shutter) into
// dir as %05d.png numbered by frame. With `check`, returns which frames show a .behind element.
async function renderFrames(page: Awaited<ReturnType<typeof openComposition>>, from: number, to: number, fps: number, dir: string, sub: string, check: boolean) {
  const shown: number[] = [];
  for (let a = from; a < to; a += BATCH) {
    await mkdir(sub, { recursive: true });
    const b = Math.min(to, a + BATCH);
    for (let f = a; f < b; f++) {
      for (let k = 0; k < SUB; k++) {
        const t = Math.max(0, (f + ((k - (SUB - 1) / 2) * SHUTTER) / SUB) / fps);
        await page.shoot(t, path.join(sub, `${String((f - a) * SUB + k).padStart(5, "0")}.png`));
        if (check && k === SUB - 1 && (await page.behindShown())) shown.push(f);
      }
    }
    await run(config.ffmpeg, [
      "-v", "error", "-y", "-framerate", String(fps * SUB), "-i", path.join(sub, "%05d.png"),
      "-vf", `format=rgba,premultiply=inplace=1,tmix=frames=${SUB},unpremultiply=inplace=1,select='eq(mod(n\\,${SUB})\\,${SUB - 1})'`,
      "-fps_mode", "passthrough", "-start_number", String(a), path.join(dir, "%05d.png"),
    ]);
    await rm(sub, { recursive: true, force: true });
  }
  return shown;
}

// Frames that show text behind the person, as ranges [from, to) padded by 2 frames and joined
// across gaps under 6 frames (each range gets one cut-out pass).
export function frameSpans(frames: number[], total: number): [number, number][] {
  const out: [number, number][] = [];
  for (const f of [...new Set(frames)].sort((x, y) => x - y)) {
    const last = out.at(-1);
    if (last && f - 2 <= last[1] + 6) last[1] = Math.min(total, f + 3);
    else out.push([Math.max(0, f - 2), Math.min(total, f + 3)]);
  }
  return out;
}
