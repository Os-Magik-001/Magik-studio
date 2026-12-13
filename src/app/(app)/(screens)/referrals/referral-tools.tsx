"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { addReferral, adjustCredits, setReferralStatus } from "@/app/actions/referrals";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { l } from "@/lib/i18n";

// The person's link, to copy or share.
export function ReferralLink({ url, name }: { url: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const brand = useBrand();
  const t = useT();
  const text = t(`${name} invites you to ${brand.studio}: the videos that bring businesses their clients.`, `${name} vous invite chez ${brand.studio} : les vidéos qui amènent des clients aux entreprises.`);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t("Your referral link", "Votre lien de parrainage")} className="font-mono text-[13px]" />
        <Button
          variant="primary"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={`mailto:?subject=${encodeURIComponent(brand.studio)}&body=${encodeURIComponent(`${text}\n\n${url}`)}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]"
        >
          <Mail size={14} aria-hidden /> {t("Email", "Courriel")}
        </a>
        <a
          href={`sms:?&body=${encodeURIComponent(`${text} ${url}`)}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]"
        >
          <MessageCircle size={14} aria-hidden /> {t("Text message", "Texto")}
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]"
        >
          WhatsApp
        </a>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (navigator.share) navigator.share({ title: brand.studio, text, url }).catch(() => {});
            else navigator.clipboard.writeText(url).then(() => setCopied(true));
          }}
        >
          <Share2 size={14} aria-hidden /> {t("Share", "Partager")}
        </Button>
      </div>
    </div>
  );
}

// Refer a business from here, without the link.
export function ReferSomeone() {
  const t = useT();
  return (
    <ActionForm action={addReferral} resetOnSuccess className="flex flex-col gap-3">
      <div className="grid gap-3 @min-[32rem]:grid-cols-2">
        <Field label={t("Their name", "Son nom")}>
          <Input name="name" required maxLength={120} />
        </Field>
        <Field label={t("Their business", "Son entreprise")}>
          <Input name="company" maxLength={160} />
        </Field>
        <Field label={t("Email", "Courriel")}>
          <Input name="email" type="email" maxLength={200} />
        </Field>
        <Field label={t("Phone", "Téléphone")}>
          <Input name="phone" type="tel" maxLength={40} />
        </Field>
      </div>
      <Field label={t("A word for the studio", "Un mot pour le studio")}>
        <Textarea name="message" rows={2} maxLength={2000} placeholder={t("What they do, what they'd need", "Ce qu'ils font, ce dont ils auraient besoin")} />
      </Field>
      <SubmitButton pendingText={t("Sending…", "Envoi…")} className="self-start">
        {t("Refer them", "Les parrainer")}
      </SubmitButton>
    </ActionForm>
  );
}

const STATUSES = [
  { value: "new", label: l("New", "Nouveau") },
  { value: "contacted", label: l("Contacted", "Contacté") },
  { value: "signed", label: l("Signed", "Signé") },
  { value: "declined", label: l("Declined", "Refusé") },
];

// For sales: where a referral stands. Signed gives the referrer their credits.
export function ReferralStatus({ id, status }: { id: string; status: string }) {
  const [value, setValue] = useState(status);
  const t = useT();
  return (
    <ActionForm action={setReferralStatus} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Select name="status" value={value} onChange={(e) => setValue(e.target.value)} aria-label={t("Status", "Statut")} className="h-8 w-[130px] text-[13px]">
        {STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {t(s.label)}
          </option>
        ))}
      </Select>
      {value !== status && (
        <SubmitButton size="sm" variant="secondary" pendingText="…">
          {t("Save", "Enregistrer")}
        </SubmitButton>
      )}
    </ActionForm>
  );
}

// For the studio manager: give or take credits.
export function AdjustCredits({ people }: { people: { id: string; name: string }[] }) {
  const t = useT();
  return (
    <ActionForm action={adjustCredits} resetOnSuccess className="flex flex-col gap-3">
      <Field label={t("Person", "Personne")}>
        <Select name="userId" required defaultValue="">
          <option value="" disabled>
            {t("Pick someone", "Choisissez quelqu'un")}
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Field label={t("Credits", "Crédits")}>
          <Input name="amount" type="number" required step={1} placeholder={t("50 or -20", "50 ou -20")} />
        </Field>
        <Field label={t("Why", "Raison")}>
          <Input name="reason" required maxLength={200} placeholder={t("A thank-you, a correction…", "Un remerciement, une correction…")} />
        </Field>
      </div>
      <SubmitButton variant="secondary" pendingText={t("Saving…", "Enregistrement…")} className="self-start">
        {t("Save credits", "Enregistrer les crédits")}
      </SubmitButton>
    </ActionForm>
  );
}
