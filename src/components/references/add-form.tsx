"use client";

import { Link2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input, Textarea } from "@/components/ui";
import { REFERENCE_FOCUS } from "@/lib/reference-links";
import { addReference } from "@/app/actions/references";
import { useT } from "@/components/i18n";

// A reel or a video the agents should learn from: for this video, or for all the client's.
export function AddReferenceForm({ videoId, clientId, clientName }: { videoId?: string; clientId: string; clientName: string }) {
  const t = useT();
  const chip =
    "flex cursor-pointer items-center rounded-full border border-line px-3 py-1 text-xs text-ink-2 transition-colors hover:border-line-strong has-[:checked]:border-accent/60 has-[:checked]:bg-accent-soft has-[:checked]:text-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent";
  return (
    <ActionForm action={addReference} resetOnSuccess className="flex flex-col gap-4">
      {videoId && <input type="hidden" name="videoId" value={videoId} />}
      <input type="hidden" name="clientId" value={clientId} />
      <Field
        label={t("Link", "Lien")}
        hint={t("An Instagram reel, a TikTok, a YouTube or Vimeo video, a Google Drive file, or a video file's address.", "Un reel Instagram, un TikTok, une vidéo YouTube ou Vimeo, un fichier Google Drive ou l'adresse d'un fichier vidéo.")}
      >
        <Input name="link" required inputMode="url" placeholder="https://www.instagram.com/reel/…" />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-medium text-ink-2">{t("What to take from it", "Ce qu'il faut en retenir")}</legend>
        <div className="flex flex-wrap gap-2">
          {REFERENCE_FOCUS.map((f) => (
            <label key={f.value} className={chip}>
              <input type="checkbox" name="focus" value={f.value} className="sr-only" />
              {t(f.label)}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">{t("Pick none and the agents take whatever fits.", "Sans choix, les agents retiennent ce qui convient.")}</p>
      </fieldset>
      <Field label={t("Note for the agents (optional)", "Note pour les agents (facultatif)")}>
        <Textarea name="note" rows={2} placeholder={t("The way the phone tumbles in at the start, and the cuts on every beat", "Le téléphone qui arrive en tournoyant au début, et les coupes sur chaque temps")} />
      </Field>
      {videoId && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
          <legend className="sr-only">{t("Use it for", "L'utiliser pour")}</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" value="video" defaultChecked className="h-4 w-4 accent-[var(--accent)]" />
            {t("This video", "Cette vidéo")}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" value="client" className="h-4 w-4 accent-[var(--accent)]" />
            {t(`All of ${clientName}'s videos`, `Toutes les vidéos de ${clientName}`)}
          </label>
        </fieldset>
      )}
      <div>
        <SubmitButton variant="secondary" pendingText={t("Adding…", "Ajout…")}>
          <Link2 size={14} aria-hidden /> {t("Add the reference", "Ajouter la référence")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
