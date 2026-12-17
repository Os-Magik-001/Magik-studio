"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { PROMPT_MOTION_TAGS } from "@/lib/motion-prompts";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";

// A Prompt Motion entry's address ends with its creator's handle and a short code
// ("prompt-motion.com/stephanlivera-df17a2"): a fair guess at the creator when none is given.
function creatorFrom(link: string | null) {
  const m = link?.match(/prompt-motion\.com\/([a-z0-9-]+)-[0-9a-f]{6}\/?$/i);
  return m ? `@${m[1]}` : null;
}

// The team saves a prompt it liked (from Prompt Motion or anywhere), with its link and
// creator, so the scriptwriter can adapt it for the engine.
export async function addMotionPrompt(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const title = text(formData, "title");
  const prompt = text(formData, "prompt");
  const link = optionalText(formData, "link");
  if (!title || !prompt) return fail(t("Give it a title and paste the prompt.", "Donnez-lui un titre et collez le prompt."));
  if (prompt.length > 20000) return fail(t("That's over 20,000 characters: keep the part that matters.", "Ça dépasse 20 000 caractères : gardez la partie qui compte."));
  if (link && !/^https?:\/\//.test(link)) return fail(t("The link should start with https://", "Le lien doit commencer par https://"));

  const { error } = await (await agencyDb())
    .from("motion_prompts")
    .insert({
      title: title.slice(0, 120),
      prompt,
      kind: text(formData, "kind") === "skill" ? "skill" : "prompt",
      tags: formData.getAll("tags").map(String).filter((tag) => PROMPT_MOTION_TAGS.includes(tag)),
      source_url: link,
      creator: optionalText(formData, "creator") ?? creatorFrom(link),
      notes: optionalText(formData, "notes"),
      created_by: viewer.id,
    });
  if (error) return fail(t("Couldn't save the prompt.", "Impossible d'enregistrer le prompt."));
  refresh();
  return done(t("Saved. The scriptwriter uses it from the next script on.", "Enregistré. Le scénariste s'en sert dès le prochain script."));
}

export async function deleteMotionPrompt(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const { error, count } = await (await agencyDb()).from("motion_prompts").delete({ count: "exact" }).eq("id", text(formData, "promptId"));
  if (error || !count) return fail(t("Couldn't remove this prompt. Reload the page and try again.", "Impossible de retirer ce prompt. Rechargez la page et réessayez."));
  return done();
}
