"use client";

import { Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { StylePicker, type StyleChoice } from "@/components/typography/style-picker";
import { EditChoices } from "@/components/edit-choices";
import type { EditWishes } from "@/lib/edit-wishes";
import { makeVideo } from "@/app/actions/make";
import { useT } from "@/components/i18n";

// The first edit: the style, what to make, an optional script. Changes come after, in the editor.
export function MakeForm({ videoId, script, notes, style, wishes, shape, blocked }: { videoId: string; script: string; notes: string; style: StyleChoice; wishes: EditWishes; shape: string; blocked?: string }) {
  const t = useT();
  return (
    <ActionForm action={makeVideo} className="flex flex-col gap-5">
      <input type="hidden" name="videoId" value={videoId} />
      <StylePicker {...style} />
      <EditChoices first={wishes} shape={shape} />
      <Field label={t("What should it be?", "Que doit-elle être ?")}>
        <Textarea name="notes" rows={3} defaultValue={notes} placeholder={t("A 30-second reel: open on the reveal, cut on the beat, English captions", "Un reel de 30 secondes : ouvrir sur la révélation, couper sur le rythme, sous-titres en français")} />
      </Field>
      <details className="lg-row rounded-[14px] p-3" open={!!script}>
        <summary className="cursor-pointer text-[13px] font-medium text-ink-2 hover:text-ink">{t("Script (optional)", "Script (facultatif)")}</summary>
        <Textarea name="script" rows={6} defaultValue={script} placeholder={t("Paste the script or the lines, in order", "Collez le script ou les répliques, dans l'ordre")} className="mt-3 text-[13px]" />
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText={t("Sending…", "Envoi…")} disabled={!!blocked}>
          <Sparkles size={14} aria-hidden /> {t("Make the video", "Faire la vidéo")}
        </SubmitButton>
        {blocked && <span className="text-xs text-muted">{blocked}</span>}
      </div>
    </ActionForm>
  );
}
