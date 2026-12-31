// The quality lead: watches the cut the editor just made, with every skill the editor had in hand,
// and answers for each one of them. Loading a skill isn't using it: a prompt of forty techniques
// leaves most of them unapplied and nobody the wiser. Here each skill gets a verdict against the
// rendered picture, each thing the team asked for gets a yes or a no, and what is missing goes back
// to the editor as notes on the timeline, before anyone sees a first version.

import { readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { countTokens } from "./agency.ts";
import { config } from "./config.ts";
import { SHEET_COLS, SHEET_ROWS } from "./media.ts";
import { buildSystem, editTools, streamMessage, type EditPlan, type PlanInput } from "./plan.ts";
import type { ReviewNote } from "./review.ts";

export const CHECK = "submit_check";

const At = z.number().nullable().describe("Seconds on the finished timeline where it shows, or null for the whole video");
export const Check = z.object({
  asked: z
    .array(
      z.object({
        ask: z.string().describe("One thing the team, the client or the brief asked for, in a few words"),
        done: z.enum(["yes", "partly", "no"]).describe("What the frames and the words show, not what the plan's summary claims"),
        at: At,
        fix: z.string().describe("When it isn't fully done: exactly what the editor must change, with the shot, words or seconds. Empty when done."),
      }),
    )
    .describe("Every separate thing asked for in the notes, the team's choices, the brief and the brand's rules. One entry each, none left out."),
  skills: z
    .array(
      z.object({
        name: z.string().describe("The skill's name, exactly as given"),
        state: z.enum(["applied", "missing", "not_for_this_video"]).describe("applied = its rules can be seen or heard in this cut; missing = this video would be better with it and it isn't there, or a rule of it is broken; not_for_this_video = it is about something this footage, format or brand doesn't have, or the team's choices rule it out"),
        at: At,
        weight: z.enum(["must", "better"]).describe("must = a viewer would notice or leave; better = a real improvement, not a necessity"),
        fix: z.string().describe("When missing: the one change that applies it, as an order the editor can carry out with its tools (which shot, which words, what, when). Empty otherwise."),
      }),
    )
    .describe("One entry for every skill listed, in the same order, none left out."),
});
export type Check = z.infer<typeof Check>;

const ROLE = `You are the studio's quality lead. The editor has cut this video with the skills above; you decide whether it can be shown as a first version. The studio wants a first version nobody has to send back.

Watch the frames of the render in order, read what is said with its times, and compare with the plan. Then:
1. List every separate thing that was asked for (the team's choices, the notes, the brief, the script, the brand's rules) and say whether the render does it. Judge the frames and the words, never the plan's own summary.
2. Go through the skills one by one, all of them, and give each its verdict. Be honest both ways: a skill that doesn't concern this video is "not_for_this_video", and most videos leave many of those; a skill that would have made it better and isn't there is "missing".
3. For what is missing, write the change itself: precise, small, possible with the footage listed and the editor's tools. Don't ask for what the footage doesn't have. Two skills asking for the same change: put it once, on the first.
Never ask for something the team ruled out. Don't invent problems to look thorough: a cut that is ready gets no "must".`;

export type CheckInput = {
  request: Omit<PlanInput, "clips" | "music" | "references">;
  plan: EditPlan;
  words: { text: string; start: number; end: number }[];
  sheets: { files: string[]; interval: number };
  // What was measured on the render: gaps, repeats, faces covered, length.
  measured: string[];
  // Graphics are drawn after the cut by the motion designer: their absence isn't a fault.
  drawnLater: boolean;
  // A revision: only what was asked matters, the rest was already accepted.
  onlyAsked: boolean;
};

// The words with a time every few seconds, so a remark can be placed.
export function saidLines(words: CheckInput["words"]) {
  const lines: string[] = [];
  let from = 0;
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (next && next.start - w.end < 0.6 && next.start - words[from].start < 6) return;
    lines.push(`${words[from].start.toFixed(1)}–${w.end.toFixed(1)}: ${words.slice(from, i + 1).map((x) => x.text).join(" ")}`);
    from = i + 1;
  });
  return lines.join("\n");
}

// What is wrong with an answer: a skill nobody answered for.
export const unanswered = (check: Check, names: string[]) => names.filter((n) => !check.skills.some((s) => s.name.trim().toLowerCase() === n.toLowerCase()));

export async function checkSkills(input: CheckInput): Promise<{ check: Check; usage: string }> {
  const { request: r, plan } = input;
  const names = input.onlyAsked ? [] : r.skills.map((s) => s.name);
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    {
      type: "text",
      text: [
        ROLE,
        `Client: ${r.clientName}. Video: ${r.title}. Format: ${r.format}, ${r.aspect}.`,
        r.wishes,
        r.instructions && `Notes for this edit:\n${r.instructions}`,
        input.onlyAsked && r.previous?.comments.length && `Comments on the version before, to be dealt with in this one:\n${r.previous.comments.map((c) => `- ${c.timecodeMs === null ? "general" : `${(c.timecodeMs / 1000).toFixed(1)}s of the version before`}: ${c.body}`).join("\n")}`,
        r.brief && `Client brief:\n${r.brief}`,
        r.script && `Script:\n${r.script}`,
        r.brandKit?.styleRules && `The brand's rules: ${r.brandKit.styleRules}`,
        r.typography && `The look chosen for the video (fonts, colours): it is set by the engine, never a fault.`,
        input.drawnLater && "The captions, titles, cards and every other graphic are drawn after this cut by the motion designer, over it: they aren't in these frames and that isn't a fault. Judge the plan's captions, on_screen_text and motion as the instructions it leaves for them: something asked for in text, drawings or graphics is done (yes) once the plan orders it with its words and its time, however briefly, and a skill about graphics is applied the same way.",
        `The plan that was rendered:\n${JSON.stringify(plan)}`,
        `What is said, on the finished timeline:\n${saidLines(input.words) || "(no speech)"}`,
        input.measured.length && `Measured on the render:\n${input.measured.map((m) => `- ${m}`).join("\n")}`,
      ].filter(Boolean).join("\n\n"),
    },
  ];
  const per = SHEET_COLS * SHEET_ROWS;
  for (const [s, file] of input.sheets.files.entries()) {
    content.push({ type: "text", text: `Render, frames at ${Array.from({ length: per }, (_, k) => `${((s * per + k) * input.sheets.interval).toFixed(1)}s`).join(", ")}:` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: (await readFile(file)).toString("base64") } });
  }
  content.push({
    type: "text",
    text: names.length
      ? `The ${names.length} skills to answer for, each of them: ${names.join(", ")}.\n\nSubmit your check with ${CHECK}.`
      : `This is a revision: only check what was asked for this time (leave "skills" empty). Submit your check with ${CHECK}.`,
  });

  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }];
  let used = { in: 0, kept: 0, out: 0 };
  for (let attempt = 0; ; attempt++) {
    const message = await streamMessage(client, {
      model: config.model,
      max_tokens: 64_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      // The same opening as the plan's own request: the skills are read again for a tenth.
      system: buildSystem(r.skills),
      tools: editTools(),
      tool_choice: { type: "auto" },
      messages,
    });
    countTokens("edit check", message.model, message.usage);
    used = { in: used.in + message.usage.input_tokens, kept: used.kept + (message.usage.cache_read_input_tokens ?? 0), out: used.out + message.usage.output_tokens };
    if (message.stop_reason === "refusal" || message.stop_reason === "max_tokens") throw new Error(`the check came back ${message.stop_reason === "refusal" ? "declined" : "incomplete"}`);
    const call = message.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === CHECK);
    const parsed = Check.safeParse(call?.input);
    const left = parsed.success ? unanswered(parsed.data, names) : [];
    if (parsed.success && (!left.length || attempt >= 1)) return { check: parsed.data, usage: `${message.model}: ${used.in} in, ${used.kept} kept, ${used.out} out (skills check)` };
    if (attempt >= 1) throw new Error("the check didn't match its format twice");
    const wrong = parsed.success ? `These skills have no verdict: ${left.join(", ")}. Submit the whole check again with all of them.` : `The check doesn't fit: ${parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}. Submit it again with ${CHECK}.`;
    messages.push({ role: "assistant", content: message.content }, { role: "user", content: call ? [{ type: "tool_result", tool_use_id: call.id, is_error: true, content: wrong }] : wrong });
  }
}

// The verdicts as notes on the timeline for the editor: what was asked first, then the skills.
export function checkNotes(check: Check): { must: ReviewNote[]; better: ReviewNote[] } {
  const note = (at: number | null, body: string): ReviewNote => ({ timecodeMs: at === null ? null : Math.max(0, Math.round(at * 1000)), body, fromClient: false });
  const undone = check.asked.filter((a) => a.done !== "yes" && a.fix.trim());
  const missing = check.skills.filter((s) => s.state === "missing" && s.fix.trim());
  return {
    must: [...undone.map((a) => note(a.at, `[must] Asked for and ${a.done === "no" ? "not done" : "only partly done"}: ${a.ask}. ${a.fix}`)), ...missing.filter((s) => s.weight === "must").map((s) => note(s.at, `[must] ${s.name}: ${s.fix}`))],
    better: missing.filter((s) => s.weight === "better").map((s) => note(s.at, `[better] ${s.name}: ${s.fix}`)),
  };
}

export function checkLine(check: Check) {
  const of = (state: Check["skills"][number]["state"]) => check.skills.filter((s) => s.state === state);
  const undone = check.asked.filter((a) => a.done !== "yes");
  return [
    `asked: ${check.asked.length - undone.length} of ${check.asked.length} done${undone.length ? ` (left: ${undone.map((a) => a.ask).join("; ")})` : ""}`,
    check.skills.length && `skills: ${of("applied").length} applied, ${of("missing").length} missing, ${of("not_for_this_video").length} not for this video`,
    of("missing").length && `missing: ${of("missing").map((s) => `${s.name} (${s.weight})`).join(", ")}`,
  ].filter(Boolean).join(" | ");
}
