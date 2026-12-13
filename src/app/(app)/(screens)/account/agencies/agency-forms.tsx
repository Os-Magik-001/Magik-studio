"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input } from "@/components/ui";
import { Field } from "@/components/field";
import { NewPasswordField } from "@/components/password-tools";
import { copyStarterLibrary, createAgency, saveAgencyDomains, saveAgencyEngine } from "@/app/actions/agency";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";

const toSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export function NewAgencyForm() {
  const t = useT();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [typed, setTyped] = useState(false);
  return (
    <ActionForm action={createAgency} resetOnSuccess className="grid gap-4 @min-[40rem]:grid-cols-2">
      <Field label={t("Agency name", "Nom de l'agence")}>
        <Input
          name="name"
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!typed) setSlug(toSlug(e.target.value));
          }}
          placeholder="North Studio"
          autoComplete="off"
        />
      </Field>
      <Field label={t("Short name", "Nom court")} hint={t("Lower-case letters, digits and dashes. It can't be changed later.", "Minuscules, chiffres et tirets. Il ne pourra plus être changé.")}>
        <Input
          name="slug"
          required
          maxLength={40}
          value={slug}
          onChange={(e) => {
            setTyped(true);
            setSlug(e.target.value.toLowerCase());
          }}
          placeholder="north-studio"
          autoComplete="off"
        />
      </Field>
      <Field label={t("Address", "Adresse")} hint={t("Where its people sign in. Several: separate them with spaces.", "Où ses personnes se connectent. Plusieurs : séparez-les par des espaces.")} className="@min-[40rem]:col-span-2">
        <Input name="domains" required placeholder="north.yourdomain.com" autoComplete="off" />
      </Field>
      <Field label={t("First studio manager", "Premier gestionnaire du studio")}>
        <Input name="fullName" placeholder={t("Their full name", "Son nom complet")} autoComplete="off" />
      </Field>
      <Field label={t("Their email", "Son courriel")}>
        <Input name="email" type="email" required placeholder="manager@northstudio.com" autoComplete="off" />
      </Field>
      <div className="@min-[40rem]:col-span-2">
        <NewPasswordField />
      </div>
      <div className="@min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Creating…", "Création…")}>{t("Create the agency", "Créer l'agence")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DomainsForm({ agencyId, domains, first }: { agencyId: string; domains: string[]; first: boolean }) {
  const t = useT();
  return (
    <ActionForm action={saveAgencyDomains} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="agencyId" value={agencyId} />
      <Field
        label={t("Addresses", "Adresses")}
        hint={first ? t("The first agency also answers at every address no other agency claims.", "La première agence répond aussi à toute adresse qu'aucune autre agence ne réclame.") : t("An account of this agency only opens at one of these.", "Un compte de cette agence ne s'ouvre qu'à l'une de ces adresses.")}
        className="min-w-[240px] flex-1"
      >
        <Input name="domains" defaultValue={domains.join(" ")} placeholder="studio.example.com" autoComplete="off" />
      </Field>
      <SubmitButton variant="secondary">{t("Save", "Enregistrer")}</SubmitButton>
    </ActionForm>
  );
}

const SETS: { id: string; label: L; note: L }[] = [
  { id: "freepd", label: l("FreePD", "FreePD"), note: l("public domain", "domaine public") },
  { id: "incompetech", label: l("Incompetech", "Incompetech"), note: l("the post must credit the track", "la publication doit créditer la piste") },
  { id: "studio", label: l("Studio picks", "Choix du studio"), note: l("Magik's own selection", "la sélection maison") },
  { id: "mixkit", label: l("Mixkit", "Mixkit"), note: l("music and effects; check its licence before sharing", "musique et effets; vérifiez sa licence avant de partager") },
];

// What the edit engine does for this agency.
export function EngineForm({ agencyId, maxRunningEdits, soundSets }: { agencyId: string; maxRunningEdits: number; soundSets: string[] }) {
  const t = useT();
  return (
    <ActionForm action={saveAgencyEngine} className="flex flex-col gap-3">
      <input type="hidden" name="agencyId" value={agencyId} />
      <div className="flex flex-wrap items-end gap-4">
        <Field label={t("Edits at once", "Montages simultanés")} hint={t("The most the engine runs for this agency at a time.", "Le maximum que le moteur de montage traite à la fois pour cette agence.")}>
          <Input name="maxRunningEdits" type="number" min={1} max={8} step={1} defaultValue={maxRunningEdits} className="w-28" />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[13px] font-medium text-ink-2">{t("Built-in music and effects it may use", "Musique et effets intégrés permis")}</legend>
        {SETS.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" name="soundSets" value={s.id} defaultChecked={soundSets.includes(s.id)} className="h-4 w-4 accent-[var(--accent)]" />
            {t(s.label)} <span className="text-muted">({t(s.note)})</span>
          </label>
        ))}
      </fieldset>
      <div>
        <SubmitButton variant="secondary">{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// The starter set (and, for another agency, the first one's reference videos and motion
// prompts), copied into this agency.
export function StarterLibraryForm({ agencyId }: { agencyId: string }) {
  const t = useT();
  return (
    <ActionForm action={copyStarterLibrary} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="agencyId" value={agencyId} />
      <SubmitButton variant="secondary" pendingText={t("Copying…", "Copie…")}>
        {t("Add the starter library", "Ajouter la bibliothèque de départ")}
      </SubmitButton>
      <span className="text-[12.5px] text-muted">
        {t("Adds the reference videos and motion prompts it doesn't have yet. New agencies get them at creation.", "Ajoute les vidéos de référence et les prompts d'animation qui lui manquent. Une nouvelle agence les reçoit à sa création.")}
      </span>
    </ActionForm>
  );
}
