"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { ASPECTS, FORMAT_LABEL } from "@/lib/workflow";
import { startMadeVideo } from "@/app/actions/make";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";

const SHAPE: Record<(typeof ASPECTS)[number], L> = { "9:16": l("Vertical 9:16", "Vertical 9:16"), "1:1": l("Square 1:1", "Carré 1:1"), "16:9": l("Wide 16:9", "Horizontal 16:9") };

export function NewVideoForm({ clients }: { clients: { id: string; name: string }[] }) {
  const t = useT();
  return (
    <ActionForm action={startMadeVideo} className="flex flex-col gap-4">
      <Field label={t("Name", "Nom")}>
        <Input name="title" required maxLength={160} placeholder={t("Mercedes B: the dealership", "Mercedes B : la concession")} />
      </Field>
      <Field label={t("For", "Pour")} hint={t("A client's brand kit styles it. Clients never see these videos.", "L'identité de marque du client lui donne son style. Les clients ne voient jamais ces vidéos.")}>
        <Select name="clientId" defaultValue="">
          <option value="">{t("The studio (no client)", "Le studio (sans client)")}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Format", "Format")}>
          <Select name="format" defaultValue="social_short">
            {Object.entries(FORMAT_LABEL).map(([v, label]) => (
              <option key={v} value={v}>
                {t(label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Shape", "Forme")}>
          <Select name="aspect" defaultValue="9:16">
            {ASPECTS.map((a) => (
              <option key={a} value={a}>
                {t(SHAPE[a])}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <SubmitButton pendingText={t("Starting…", "Création…")} className="self-start">
        {t("Start", "Commencer")}
      </SubmitButton>
    </ActionForm>
  );
}
