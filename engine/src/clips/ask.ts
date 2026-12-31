// Mass clipping: one question to the model, answered through a tool call whose shape is checked
// here (the way plan.ts asks for an edit). An answer that doesn't fit goes back once with what was
// wrong. For training, CLIPS_ASK_DIR makes the questions files instead: each is written there, and
// read back once someone has answered it, so the prompts can be tried without the API.

import Anthropic from "@anthropic-ai/sdk";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { countTokens, forStudio } from "../agency.ts";
import { config } from "../config.ts";
import { streamMessage } from "../plan.ts";
import type { Skill } from "../skills.ts";

export type Question<T extends z.ZodType> = {
  // What the answer is for (the usage log and the training files are named after it).
  name: string;
  system: string;
  text: string;
  answer: T;
  effort?: "low" | "medium" | "high";
  // What is wrong with an answer whose shape is right (it names things that don't exist), or null.
  // It goes back once with that; the second answer is returned as it is, for the caller to judge.
  check?: (answer: z.infer<T>) => string | null;
};

// Thrown in training when a question has no answer yet.
export class Unanswered extends Error {}

const SUBMIT = "submit";

export const withSkills = (system: string, skills: Skill[]) =>
  forStudio(skills.length ? `${system}\n\n# Skills\n\n${skills.map((s) => `<skill name="${s.name}">\n${s.body.trim()}\n</skill>`).join("\n\n")}` : system);

export async function ask<T extends z.ZodType>(q: Question<T>): Promise<z.infer<T>> {
  const { $schema: _, ...schema } = z.toJSONSchema(q.answer) as Record<string, unknown>;
  const training = process.env.CLIPS_ASK_DIR;
  if (training) return fromFile(q, schema, training);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw new Error("Claude isn't connected: the edit engine has no ANTHROPIC_API_KEY.");
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: [{ type: "text", text: q.text }] }];
  try {
    for (let attempt = 0; ; attempt++) {
      const message = await streamMessage(client, {
        model: config.model,
        max_tokens: 64_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: q.effort ?? "medium" },
        // The skills are the same for every question of a batch: kept, they cost a tenth.
        system: [{ type: "text", text: q.system, cache_control: { type: "ephemeral" } }],
        tools: [{ name: SUBMIT, description: "Submit your finished answer. Call it exactly once.", input_schema: schema as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true }],
        tool_choice: { type: "auto" },
        messages,
      });
      countTokens(q.name, message.model, message.usage);
      if (message.stop_reason === "refusal") throw new Error("Claude declined to work on this footage.");
      // Cut off in the middle: what arrived may look whole and miss its end.
      if (message.stop_reason === "max_tokens") throw new Error("Claude's answer came back incomplete.");
      const call = message.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === SUBMIT);
      const parsed = q.answer.safeParse(call?.input);
      const amiss = parsed.success ? (q.check?.(parsed.data) ?? null) : z.prettifyError(parsed.error);
      if (parsed.success && (!amiss || attempt >= 1)) return parsed.data;
      if (attempt >= 1) throw new Error("Claude's answer came back incomplete.");
      messages.push({ role: "assistant", content: message.content });
      const wrong = call ? `That answer doesn't fit: ${amiss!.slice(0, 1500)}\nSubmit it again, corrected and complete.` : `Submit your answer with the ${SUBMIT} tool.`;
      messages.push({ role: "user", content: call ? [{ type: "tool_result", tool_use_id: call.id, is_error: true, content: wrong }] : wrong });
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the engine's API key. Check ANTHROPIC_API_KEY.");
    if (err instanceof Anthropic.RateLimitError) throw new Error("Claude is busy right now (rate limited). Retry in a minute.");
    if (err instanceof Anthropic.APIConnectionError) throw new Error("The engine couldn't reach Claude. Check its network connection, then retry.");
    if (err instanceof Anthropic.APIError) throw new Error(`Claude returned an error (${err.status}): ${err.message}`);
    throw err;
  }
}

async function fromFile<T extends z.ZodType>(q: Question<T>, schema: Record<string, unknown>, dir: string): Promise<z.infer<T>> {
  await mkdir(dir, { recursive: true });
  const name = q.name.replace(/[^\w-]+/g, "-");
  const answered = await readFile(path.join(dir, `${name}.answer.json`), "utf8").catch(() => null);
  if (answered) {
    const parsed = q.answer.safeParse(JSON.parse(answered));
    const amiss = parsed.success ? (q.check?.(parsed.data) ?? null) : z.prettifyError(parsed.error);
    if (parsed.success && !amiss) return parsed.data;
    throw new Error(`${name}: ${amiss}`);
  }
  await writeFile(path.join(dir, `${name}.question.md`), `${q.system}\n\n---\n\n${q.text}\n\n---\n\nAnswer with one JSON object that fits this schema:\n\n${JSON.stringify(schema)}\n`);
  throw new Unanswered(name);
}
