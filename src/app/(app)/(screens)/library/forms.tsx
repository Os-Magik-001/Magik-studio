"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Textarea, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { addLibraryItem, updateLibraryItem } from "@/app/actions/library";
import { useT } from "@/components/i18n";

export function AddLibraryItemForm() {
  const t = useT();
  const [cover, setCover] = useState<string | null>(null);
  return (
    <ActionForm action={addLibraryItem} resetOnSuccess onSuccess={() => setCover(null)} className="flex flex-col gap-4">
      <Field label={t("Link", "Lien")} hint={t("Instagram, TikTok, YouTube or Vimeo.", "Instagram, TikTok, YouTube ou Vimeo.")}>
        <Input name="link" required placeholder="https://www.instagram.com/reel/…" />
      </Field>
      <Field label={t("Title", "Titre")} hint={t("What clients see: the style, not the account.", "Ce que voient les clients : le style, pas le compte.")}>
        <Input name="title" required placeholder={t("Fast cuts, bold captions", "Coupes rapides, sous-titres audacieux")} />
      </Field>
      <Field label={t("Tags", "Étiquettes")} hint={t("Comma separated.", "Séparées par des virgules.")}>
        <Input name="tags" placeholder={t("dynamic, talking head, restaurant", "dynamique, face caméra, restaurant")} />
      </Field>
      <Field label={t("What it shows (optional)", "Ce qu'elle montre (facultatif)")}>
        <Textarea name="note" rows={2} placeholder={t("Hook in the first second, captions on every word, a reveal at the end.", "Accroche dès la première seconde, sous-titres sur chaque mot, une révélation à la fin.")} />
      </Field>
      <label className={cx("flex cursor-pointer items-center gap-3 rounded-[14px] border border-dashed px-4 py-3 text-[13px]", cover ? "border-accent/60 text-ink" : "border-white/20 text-muted hover:bg-white/[0.04]")}>
        <span className="flex-1 truncate">{cover ?? t("Cover image (optional): YouTube and TikTok get theirs automatically", "Image de couverture (facultatif) : YouTube et TikTok ont la leur automatiquement")}</span>
        <input type="file" name="cover" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setCover(e.target.files?.[0]?.name ?? null)} />
      </label>
      <div className="flex justify-end">
        <SubmitButton pendingText={t("Adding…", "Ajout…")}>{t("Add to the library", "Ajouter à la bibliothèque")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditLibraryItemForm({ item }: { item: { id: string; title: string; note: string | null; tags: string[] } }) {
  const t = useT();
  return (
    <ActionForm action={updateLibraryItem} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={item.id} />
      <Input name="title" defaultValue={item.title} aria-label={t("Title", "Titre")} />
      <Input name="tags" defaultValue={item.tags.join(", ")} aria-label={t("Tags", "Étiquettes")} placeholder={t("Tags", "Étiquettes")} />
      <Textarea name="note" rows={2} defaultValue={item.note ?? ""} aria-label={t("What it shows", "Ce qu'elle montre")} />
      <div className="flex justify-end">
        <SubmitButton size="sm" pendingText={t("Saving…", "Enregistrement…")}>
          {t("Save", "Enregistrer")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
