"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input } from "@/components/ui";
import { Field } from "@/components/field";
import { createClientAccount } from "@/app/actions/studio";
import { useT } from "@/components/i18n";

export function NewClientForm() {
  const t = useT();
  return (
    <ActionForm action={createClientAccount} className="flex flex-col gap-3">
      <Field label={t("Client name", "Nom du client")}>
        <Input name="name" required placeholder={t("Corner Bakery", "Boulangerie du Coin")} />
      </Field>
      <Field label="Instagram" hint={t("Gives them their picture.", "Pour avoir sa photo.")}>
        <Input name="instagram" placeholder="@acmecoffee" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-no-dictation />
      </Field>
      <SubmitButton pendingText={t("Creating…", "Création…")}>{t("Create client", "Créer le client")}</SubmitButton>
    </ActionForm>
  );
}
