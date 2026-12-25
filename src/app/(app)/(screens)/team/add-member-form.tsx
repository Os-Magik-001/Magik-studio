"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { ROLE_LABEL } from "@/lib/workflow";
import { NewPasswordField } from "@/components/password-tools";
import { addTeamMember } from "@/app/actions/studio";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";

export function AddMemberForm({ clients }: { clients: { id: string; name: string }[] }) {
  const t = useT();
  const [role, setRole] = useState("editor");
  const brand = useBrand();
  return (
    <ActionForm action={addTeamMember} resetOnSuccess className="flex flex-col gap-4">
      <Field label={t("Name", "Nom")}>
        <Input name="fullName" placeholder={t("Sam Rivera", "Camille Roy")} />
      </Field>
      <Field label={t("Email", "Courriel")}>
        <Input name="email" type="email" required placeholder="sam@studio.com" />
      </Field>
      <Field label={t("Role", "Rôle")}>
        <Select name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {Object.entries(ROLE_LABEL).filter(([v]) => brand.crew || v !== "videographer").map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </Select>
      </Field>
      {role === "client" && (
        <Field label={t("Client", "Client")} hint={t("Client reviewers only see this client's videos.", "Les réviseurs du client ne voient que les vidéos de ce client.")}>
          <Select name="clientId" required defaultValue="">
            <option value="" disabled>
              {t("Pick a client", "Choisissez un client")}
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <NewPasswordField />
      <SubmitButton pendingText={t("Adding…", "Ajout…")}>{t(`Add to ${brand.product}`, `Ajouter à ${brand.product}`)}</SubmitButton>
    </ActionForm>
  );
}
