"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { Button, Input, Select } from "@/components/ui";
import { addSoundLibrary } from "@/app/actions/sounds";
import { useT } from "@/components/i18n";
import { l } from "@/lib/i18n";

// The licence stays in English: the sound designer reads it.
const PIXABAY = "Pixabay Content License: commercial use, no credit needed";
const PRESETS = {
  none: { name: l("", ""), kind: "music", license: "" },
  pixabay: { name: l("Pixabay music", "Musique Pixabay"), kind: "music", license: PIXABAY },
  pixabaySfx: { name: l("Pixabay sound effects", "Effets sonores Pixabay"), kind: "sfx", license: PIXABAY },
};

export function AddLibraryForm({ driveEmail }: { driveEmail: string | null }) {
  // A preset fills the fields; they remount when it changes or after an add.
  const [preset, setPreset] = useState<keyof typeof PRESETS>("none");
  const [round, setRound] = useState(0);
  const t = useT();
  if (!driveEmail) {
    return <p className="text-[13px] text-muted">{t("Google Drive isn't connected yet: ask an admin to add the service account key.", "Google Drive n'est pas encore connecté : demandez à un administrateur d'ajouter la clé du compte de service.")}</p>;
  }
  const p = PRESETS[preset];
  return (
    <ActionForm
      action={addSoundLibrary}
      onSuccess={() => {
        setPreset("none");
        setRound((r) => r + 1);
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={preset === "pixabay" ? "primary" : "secondary"} onClick={() => setPreset("pixabay")}>
          {t(PRESETS.pixabay.name)}
        </Button>
        <Button type="button" size="sm" variant={preset === "pixabaySfx" ? "primary" : "secondary"} onClick={() => setPreset("pixabaySfx")}>
          {t(PRESETS.pixabaySfx.name)}
        </Button>
      </div>
      <div key={`${preset}:${round}`} className="flex flex-col gap-4">
        <Field label={t("Name", "Nom")}>
          <Input name="name" required defaultValue={t(p.name)} placeholder={t("Pixabay funk, Studio whooshes", "Funk Pixabay, whooshs du studio")} />
        </Field>
        <Field
          label={t("Google Drive folder", "Dossier Google Drive")}
          hint={t(`Share it with ${driveEmail} first (Viewer is enough). Subfolders count too.`, `Partagez-le d'abord avec ${driveEmail} (Lecteur suffit). Les sous-dossiers comptent aussi.`)}
        >
          <Input name="link" required placeholder="https://drive.google.com/drive/folders/…" />
        </Field>
        <Field label={t("Holds", "Contenu")}>
          <Select name="kind" defaultValue={p.kind}>
            <option value="music">{t("Music", "Musique")}</option>
            <option value="sfx">{t("Sound effects", "Effets sonores")}</option>
          </Select>
        </Field>
        <Field label={t("Licence", "Licence")} hint={t("What the studio may do with these files.", "Ce que le studio peut faire avec ces fichiers.")}>
          <Input name="license" defaultValue={p.license} placeholder={t("Pixabay Content License, bought on Artlist…", "Licence Pixabay, acheté sur Artlist…")} />
        </Field>
      </div>
      <div>
        <SubmitButton pendingText={t("Adding…", "Ajout…")}>{t("Add the library", "Ajouter la bibliothèque")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
