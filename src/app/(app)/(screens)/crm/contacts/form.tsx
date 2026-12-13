"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { useT } from "@/components/i18n";
import { saveContact } from "@/app/actions/crm";

export type ContactFields = { id?: string; firstName: string; lastName: string; business: string; email: string; phone: string; value: string; ownerId: string; notes: string };

// A contact's details: to add one, or to change one.
export function ContactForm({ contact, sellers, me }: { contact?: ContactFields; sellers: { id: string; name: string }[]; me: string }) {
  const t = useT();
  return (
    <ActionForm action={saveContact} className="grid gap-4 @min-[40rem]:grid-cols-2">
      {contact?.id && <input type="hidden" name="leadId" value={contact.id} />}
      <Field label={t("First name", "Prénom")}>
        <Input name="firstName" required maxLength={80} defaultValue={contact?.firstName} autoComplete="off" autoFocus={!contact} />
      </Field>
      <Field label={t("Last name", "Nom")}>
        <Input name="lastName" maxLength={80} defaultValue={contact?.lastName} autoComplete="off" />
      </Field>
      <Field label={t("Phone", "Téléphone")}>
        <Input name="phone" type="tel" inputMode="tel" maxLength={40} defaultValue={contact?.phone} autoComplete="off" />
      </Field>
      <Field label={t("Email", "Courriel")}>
        <Input name="email" type="email" maxLength={200} defaultValue={contact?.email} autoComplete="off" />
      </Field>
      <Field label={t("Business", "Entreprise")}>
        <Input name="business" maxLength={160} defaultValue={contact?.business} autoComplete="off" />
      </Field>
      <Field label={t("Deal value", "Valeur de la vente")}>
        <Input name="value" inputMode="decimal" maxLength={14} defaultValue={contact?.value} placeholder={t("2,000", "2000")} />
      </Field>
      <Field label={t("Owner", "Responsable")}>
        <Select name="ownerId" defaultValue={contact?.ownerId || me}>
          <option value="">{t("Nobody yet", "Personne encore")}</option>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Notes", "Notes")} className="@min-[40rem]:col-span-2">
        <Textarea name="notes" rows={3} maxLength={4000} defaultValue={contact?.notes} />
      </Field>
      <div className="@min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{contact?.id ? t("Save", "Enregistrer") : t("Add contact", "Ajouter le contact")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
