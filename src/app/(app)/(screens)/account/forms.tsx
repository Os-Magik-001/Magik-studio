"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input } from "@/components/ui";
import { Field } from "@/components/field";
import { changeMyPassword, updateMyName } from "@/app/actions/account";
import { useT } from "@/components/i18n";

export function NameForm({ fullName }: { fullName: string }) {
  const t = useT();
  return (
    <ActionForm action={updateMyName} className="flex flex-col gap-4">
      <Field label={t("Full name", "Nom complet")}>
        <Input name="fullName" defaultValue={fullName} autoComplete="name" />
      </Field>
      <SubmitButton variant="secondary">{t("Save name", "Enregistrer le nom")}</SubmitButton>
    </ActionForm>
  );
}

export function ChangePasswordForm() {
  const t = useT();
  return (
    <ActionForm action={changeMyPassword} resetOnSuccess className="flex flex-col gap-4">
      <Field label={t("Current password", "Mot de passe actuel")}>
        <Input name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label={t("New password", "Nouveau mot de passe")} hint={t("At least 8 characters.", "Au moins 8 caractères.")}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
      </Field>
      <Field label={t("Repeat new password", "Répétez le nouveau mot de passe")}>
        <Input name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
      </Field>
      <SubmitButton pendingText={t("Changing…", "Modification…")}>{t("Change password", "Changer le mot de passe")}</SubmitButton>
    </ActionForm>
  );
}
