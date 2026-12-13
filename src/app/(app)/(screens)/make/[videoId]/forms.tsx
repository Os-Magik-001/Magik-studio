"use client";

import { Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { TypographyPicker } from "@/components/typography/typography-picker";
import type { Typography } from "@/lib/typography";
import { makeVideo } from "@/app/actions/make";
import { useT } from "@/components/i18n";

type Type = { initial: Typography; brandKit: Typography | null; title: string; clientName: string };

// The first edit: what to make, an optional script, the fonts and colors. After a version:
// what to change (the fonts and colors stay one click away).
export function MakeForm({ videoId, changes, script, notes = "", type, blocked }: { videoId: string; changes: boolean; script: string; notes?: string; type: Type; blocked?: string }) {
  const t = useT();
  return (
    <ActionForm action={makeVideo} className="flex flex-col gap-4">
      <input type="hidden" name="videoId" value={videoId} />
      {changes ? (
        <>
          <Field label={t("What should change?", "Que faut-il changer?")}>
            <Textarea name="notes" rows={3} required placeholder={t("Shorter intro, end on the logo, French captions", "Intro plus courte, finir sur le logo, sous-titres en français")} />
          </Field>
          <details className="group rounded-[14px] border border-white/[0.08] p-3 [&[open]]:p-0 [&[open]]:border-0">
            <summary className="cursor-pointer text-[13px] font-medium text-ink-2 group-open:mb-3 group-open:px-1 hover:text-ink">{t("Fonts & colors", "Polices et couleurs")}</summary>
            <TypographyPicker {...type} />
          </details>
        </>
      ) : (
        <>
          <Field label={t("What should it be?", "Que doit-elle être?")} hint={t("Length, hook, mood, captions' language: anything the engine must know.", "Durée, accroche, ambiance, langue des sous-titres : tout ce que le moteur doit savoir.")}>
            <Textarea name="notes" rows={4} defaultValue={notes} placeholder={t("A 30-second reel: open on the reveal, cut on the beat, English captions", "Un reel de 30 secondes : ouvrir sur la révélation, couper sur le rythme, sous-titres en français")} />
          </Field>
          <details className="group rounded-[14px] border border-white/[0.08] p-3" open={!!script}>
            <summary className="cursor-pointer text-[13px] font-medium text-ink-2 hover:text-ink">{t("Script or lines (optional)", "Script ou répliques (facultatif)")}</summary>
            <Textarea name="script" rows={6} defaultValue={script} placeholder={t("Paste the script or the lines in order: the engine cuts to it.", "Collez le script ou les répliques dans l'ordre : le moteur monte en suivant.")} className="mt-3 text-[13px]" />
          </details>
          <TypographyPicker {...type} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText={t("Sending…", "Envoi…")} disabled={!!blocked}>
          <Sparkles size={14} aria-hidden /> {changes ? t("Make the changes", "Faire les modifications") : t("Make the video", "Faire la vidéo")}
        </SubmitButton>
        {blocked && <span className="text-xs text-muted">{blocked}</span>}
      </div>
    </ActionForm>
  );
}
