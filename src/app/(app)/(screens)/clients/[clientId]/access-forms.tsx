"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { setClientAccess } from "@/app/actions/studio";
import { saveClientWebsite } from "@/app/actions/website";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";

export function AccessActions({ clientId, hasSetup }: { clientId: string; hasSetup: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {!hasSetup && (
        <ActionForm action={setClientAccess}>
          <input type="hidden" name="clientId" value={clientId} />
          <input type="hidden" name="mode" value="setup" />
          <SubmitButton size="sm" variant="secondary" pendingText="…">
            {t("Open their setup", "Ouvrir sa configuration")}
          </SubmitButton>
        </ActionForm>
      )}
      <ActionForm action={setClientAccess}>
        <input type="hidden" name="clientId" value={clientId} />
        <input type="hidden" name="mode" value="done" />
        <SubmitButton size="sm" pendingText="…">
          {t("Mark as onboarded", "Marquer comme accueilli")}
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

export function WebsiteForm({ clientId, status, url, adminUrl }: { clientId: string; status: string; url: string; adminUrl: string }) {
  const [s, setS] = useState(status);
  const brand = useBrand();
  const t = useT();
  return (
    <ActionForm action={saveClientWebsite} className="flex flex-col gap-3">
      <input type="hidden" name="clientId" value={clientId} />
      <Field label={t(`Their website with ${brand.short}`, `Son site web avec ${brand.short}`)}>
        <Select name="status" value={s} onChange={(e) => setS(e.target.value)}>
          <option value="none">{t("None yet", "Aucun pour l'instant")}</option>
          <option value="building">{t("Being built", "En construction")}</option>
          <option value="live">{t("Live", "En ligne")}</option>
        </Select>
      </Field>
      {s !== "none" && (
        <>
          <Field label={t("Address", "Adresse")} hint="https://…">
            <Input name="siteUrl" type="url" defaultValue={url} placeholder={t("https://www.theirbusiness.com", "https://www.sonentreprise.com")} />
          </Field>
          <Field label={t("Where they edit it (optional)", "Où le client le modifie (facultatif)")}>
            <Input name="siteAdminUrl" type="url" defaultValue={adminUrl} placeholder="https://…/admin" />
          </Field>
        </>
      )}
      <SubmitButton size="sm" variant="secondary" className="self-start">
        {t("Save", "Enregistrer")}
      </SubmitButton>
    </ActionForm>
  );
}
