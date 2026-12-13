"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input, Select, Textarea } from "@/components/ui";
import { addMotionPrompt } from "@/app/actions/prompts";
import { useT } from "@/components/i18n";

// `tags`: the stored value (English) and its name in the viewer's language.
export function AddPromptForm({ tags, titleExample }: { tags: { value: string; label: string }[]; titleExample: string }) {
  const t = useT();
  return (
    <ActionForm action={addMotionPrompt} resetOnSuccess className="flex flex-col gap-4">
      <Field label={t("Link", "Lien")} hint={t("The Prompt Motion page it comes from: the creator is read from it.", "La page Prompt Motion d'où il vient : le créateur y est lu.")}>
        <Input name="link" placeholder="https://prompt-motion.com/…" />
      </Field>
      <Field label={t("Title", "Titre")}>
        <Input name="title" required placeholder={titleExample} />
      </Field>
      <Field label={t("Prompt", "Prompt")} hint={t("On the Prompt Motion page, press Copy and paste it here as it is.", "Sur la page Prompt Motion, cliquez sur Copier et collez-le ici tel quel.")}>
        <Textarea name="prompt" required rows={7} className="font-mono text-[13px]" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Type", "Type")}>
          <Select name="kind" defaultValue="prompt">
            <option value="prompt">{t("Prompt", "Prompt")}</option>
            <option value="skill">{t("Skill", "Compétence")}</option>
          </Select>
        </Field>
        <Field label={t("Creator", "Créateur")}>
          <Input name="creator" placeholder={t("@handle", "@compte")} />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-medium text-ink-2">{t("Tags", "Étiquettes")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {tags.map((tag) => (
            <label key={tag.value} className="flex items-center gap-2 text-[13px] text-ink-2">
              <input type="checkbox" name="tags" value={tag.value} className="h-4 w-4 accent-[var(--accent)]" />
              {tag.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("What it's good for (optional)", "À quoi il sert (facultatif)")} hint={t("The scriptwriter reads this too.", "Le scénariste le lit aussi.")}>
        <Input name="notes" placeholder={t("Website reveals for service businesses", "Présentations de sites web pour entreprises de services")} />
      </Field>
      <div>
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{t("Save the prompt", "Enregistrer le prompt")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
