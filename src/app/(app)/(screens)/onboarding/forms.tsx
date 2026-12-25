"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Mail, MessageSquare, Share2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, Select, Textarea, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { formatMoney } from "@/lib/onboarding";
import {
  choosePack,
  createInviteLink,
  createOnboardingClient,
  generateInvoice,
  markInviteSent,
  saveClientInfos,
  savePack,
  saveStudioSettings,
  uploadContract,
} from "@/app/actions/onboarding";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { l, plural } from "@/lib/i18n";

type ClientInfos = {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  website: string | null;
  instagram: string | null;
  language: string;
  notes: string | null;
};

// A lead from the quiz (the Sales app) whose details start a new client.
export type FromLead = { id: string; business: string; firstName: string; email: string | null; phone: string | null; instagram: string | null; language: string; notes: string };

// ---------------------------------------------------------------- 1. client infos

export function ClientInfosForm({ client, lead }: { client?: ClientInfos; lead?: FromLead }) {
  const [language, setLanguage] = useState(client?.language ?? lead?.language ?? "fr");
  const t = useT();
  return (
    <ActionForm action={client ? saveClientInfos : createOnboardingClient} className="grid gap-4 @min-[40rem]:grid-cols-2">
      {client && <input type="hidden" name="clientId" value={client.id} />}
      {!client && lead && <input type="hidden" name="leadId" value={lead.id} />}
      <Field label={t("Business name", "Nom de l'entreprise")} className="@min-[40rem]:col-span-2">
        <Input name="name" required defaultValue={client?.name ?? lead?.business} placeholder={t("Corner Bakery", "Boulangerie du Coin")} autoFocus={!client} />
      </Field>
      <Field label={t("Contact person", "Personne-ressource")}>
        <Input name="contactName" required defaultValue={client?.contact_name ?? lead?.firstName ?? ""} placeholder="Alex Martin" autoComplete="off" />
      </Field>
      <Field label={t("Email", "Courriel")} hint={t("The link to open their account goes here.", "Le lien d'ouverture du compte est envoyé ici.")}>
        <Input name="email" type="email" required defaultValue={client?.email ?? lead?.email ?? ""} placeholder={t("alex@cornerbakery.com", "alex@boulangerieducoin.ca")} autoComplete="off" />
      </Field>
      <Field label={t("Phone", "Téléphone")}>
        <Input name="phone" type="tel" defaultValue={client?.phone ?? lead?.phone ?? ""} placeholder="514 555 0123" autoComplete="off" />
      </Field>
      <Field label="Instagram">
        <Input name="instagram" defaultValue={client?.instagram ? `@${client.instagram}` : lead?.instagram ? `@${lead.instagram}` : ""} placeholder={t("@cornerbakery", "@boulangerieducoin")} autoComplete="off" />
      </Field>
      <Field label={t("Website", "Site web")}>
        <Input name="website" defaultValue={client?.website ?? ""} placeholder={t("cornerbakery.com", "boulangerieducoin.ca")} autoComplete="off" />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-ink-2">{t("Language", "Langue")}</span>
        <input type="hidden" name="language" value={language} />
        <div role="radiogroup" aria-label={t("Language", "Langue")} className="inline-flex h-9 w-fit rounded-full bg-white/[0.07] p-[3px]">
          {[
            ["fr", "Français"],
            ["en", "English"],
          ].map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={language === v}
              onClick={() => setLanguage(v)}
              className={cx("rounded-full px-4 text-[13px] font-medium", language === v ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}
            >
              {l}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{t("Their invoice and messages use it.", "Pour sa facture et ses messages.")}</p>
      </div>
      <Field label={t("Billing address", "Adresse de facturation")} className="@min-[40rem]:col-span-2">
        <Textarea name="address" rows={2} defaultValue={client?.address ?? ""} placeholder={"1234 rue Saint-Denis\nMontréal, QC  H2X 3K8"} />
      </Field>
      <Field label={t("Notes for the studio", "Notes pour le studio")} className="@min-[40rem]:col-span-2">
        <Textarea
          name="notes"
          rows={lead ? 4 : 2}
          defaultValue={client?.notes ?? lead?.notes ?? ""}
          placeholder={t("What they want, how they found us, anything to know.", "Ce qu'il veut, comment il nous a trouvés, tout ce qui est utile.")}
        />
      </Field>
      <div className="flex justify-end @min-[40rem]:col-span-2">
        <SubmitButton pendingText={client ? t("Saving…", "Enregistrement…") : t("Creating…", "Création…")}>
          {client ? t("Save details", "Enregistrer") : t("Create client and continue", "Créer le client et continuer")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- 2. pack

type Pack = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  billing: string;
  videos_per_month: number | null;
  revision_rounds: number;
  features: string[];
  active: boolean;
};

export function PackChooser({ clientId, packs, currentPackId, currency }: { clientId: string; packs: Pack[]; currentPackId: string | null; currency: string }) {
  const t = useT();
  return (
    <div className="grid gap-4 @min-[48rem]:grid-cols-2 @min-[80rem]:grid-cols-3">
      {packs.map((p) => {
        const chosen = p.id === currentPackId;
        return (
          <ActionForm key={p.id} action={choosePack} className="contents">
            <input type="hidden" name="clientId" value={clientId} />
            <input type="hidden" name="packId" value={p.id} />
            <div
              className={cx(
                "flex flex-col rounded-[20px] p-5 transition-shadow",
                chosen ? "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]" : "frost",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[16px] font-semibold text-ink">{p.name}</h3>
                {chosen && (
                  <span className="flex items-center gap-1 text-[12px] font-semibold text-accent">
                    <Check size={14} strokeWidth={3} aria-hidden /> {t("Chosen", "Choisi")}
                  </span>
                )}
              </div>
              <p className="mt-2 font-display text-[28px] leading-none font-bold text-ink tabular-nums">
                {formatMoney(p.price_cents, currency, t.lang)}
                <span className="ml-1 text-[13px] font-medium text-muted">{p.billing === "monthly" ? t("/ month", "/ mois") : t("one time", "paiement unique")}</span>
              </p>
              {p.description && <p className="mt-2 text-[13px] text-muted">{p.description}</p>}
              <ul className="mt-3 flex flex-1 flex-col gap-1.5 text-[13px] text-ink-2">
                {p.videos_per_month ? (
                  <li className="flex gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden /> {p.videos_per_month} {plural(t.lang, p.videos_per_month, l("video", "vidéo"), l("videos", "vidéos"))} {t("a month", "par mois")}
                  </li>
                ) : null}
                <li className="flex gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden /> {p.revision_rounds}{" "}
                  {plural(t.lang, p.revision_rounds, l("revision round", "ronde de modifications"), l("revision rounds", "rondes de modifications"))}
                </li>
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden /> {f}
                  </li>
                ))}
              </ul>
              <SubmitButton variant={chosen ? "secondary" : "primary"} className="mt-5 w-full" pendingText={t("Saving…", "Enregistrement…")}>
                {chosen ? t("Keep this pack", "Garder ce forfait") : t("Choose this pack", "Choisir ce forfait")}
              </SubmitButton>
            </div>
          </ActionForm>
        );
      })}
    </div>
  );
}

export function PackForm({ pack, onDone }: { pack?: Pack; onDone?: () => void }) {
  const t = useT();
  return (
    <ActionForm action={savePack} resetOnSuccess={!pack} onSuccess={onDone} className="grid gap-4 @min-[40rem]:grid-cols-2">
      {pack && <input type="hidden" name="packId" value={pack.id} />}
      <Field label={t("Name", "Nom")}>
        <Input name="name" required defaultValue={pack?.name} placeholder={t("Growth", "Croissance")} />
      </Field>
      <Field label={t("Price (before taxes)", "Prix (avant taxes)")}>
        <Input name="price" required inputMode="decimal" defaultValue={pack ? (pack.price_cents / 100).toString() : ""} placeholder="1500" />
      </Field>
      <Field label={t("Billing", "Facturation")}>
        <Select name="billing" defaultValue={pack?.billing ?? "monthly"}>
          <option value="monthly">{t("Every month", "Chaque mois")}</option>
          <option value="one_time">{t("One time", "Paiement unique")}</option>
        </Select>
      </Field>
      <Field label={t("Videos per month", "Vidéos par mois")} hint={t("Leave empty if it doesn't apply.", "Laissez vide si ça ne s'applique pas.")}>
        <Input name="videosPerMonth" inputMode="numeric" defaultValue={pack?.videos_per_month ?? ""} placeholder="4" />
      </Field>
      <Field label={t("Revision rounds", "Rondes de modifications")} hint={t("The client's limit; more are billable.", "La limite du client ; les suivantes sont facturables.")}>
        <Input name="revisionRounds" inputMode="numeric" defaultValue={pack?.revision_rounds ?? 2} />
      </Field>
      <Field label={t("Short description", "Courte description")}>
        <Input name="description" defaultValue={pack?.description ?? ""} placeholder={t("For brands posting every week", "Pour les marques qui publient chaque semaine")} />
      </Field>
      <Field label={t("What's included", "Ce qui est inclus")} hint={t("One per line.", "Un par ligne.")} className="@min-[40rem]:col-span-2">
        <Textarea
          name="features"
          rows={4}
          defaultValue={pack?.features.join("\n") ?? ""}
          placeholder={t("Script writing\nOne shoot a month\nCaptions and motion design", "Écriture des scripts\nUn tournage par mois\nSous-titres et animation graphique")}
        />
      </Field>
      <div className="flex justify-end @min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{pack ? t("Save pack", "Enregistrer le forfait") : t("Add pack", "Ajouter le forfait")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- 3. invoice

export function GenerateInvoiceForm({ clientId, again }: { clientId: string; again?: boolean }) {
  const t = useT();
  return (
    <ActionForm action={generateInvoice} className="flex flex-col items-start gap-1">
      <input type="hidden" name="clientId" value={clientId} />
      <SubmitButton variant={again ? "secondary" : "primary"} pendingText={t("Generating…", "Création…")}>
        {again ? t("Generate a new invoice", "Créer une nouvelle facture") : t("Generate the invoice", "Créer la facture")}
      </SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- 4. contract

export function ContractUploadForm({ clientId }: { clientId: string }) {
  const [file, setFile] = useState<string | null>(null);
  const t = useT();
  return (
    <ActionForm action={uploadContract} className="flex flex-col gap-4">
      <input type="hidden" name="clientId" value={clientId} />
      <label
        className={cx(
          "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dashed px-6 py-8 text-center transition-colors",
          file ? "border-accent/60 bg-accent-soft" : "border-white/20 hover:bg-white/[0.04]",
        )}
      >
        <span className="text-[14px] font-medium text-ink">{file ?? t("Choose the contract", "Choisir le contrat")}</span>
        <span className="text-[12px] text-muted">{file ? t("Click to choose another file", "Cliquez pour choisir un autre fichier") : t("A PDF, up to 4 MB", "Un PDF, jusqu'à 4 Mo")}</span>
        <input
          type="file"
          name="file"
          accept="application/pdf,.pdf"
          required
          className="sr-only"
          onChange={(e) => setFile(e.target.files?.[0]?.name ?? null)}
        />
      </label>
      <label className="flex items-start gap-2.5 text-[13px] text-ink-2">
        <input type="checkbox" name="signedOutside" value="1" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        <span>
          {t("Already signed (on paper, or before the link)", "Déjà signé (sur papier, ou avant le lien)")}
          <span className="block text-[12px] text-muted">
            {t("Otherwise the client signs it in the app after opening their account.", "Sinon, le client le signe dans l'app après avoir ouvert son compte.")}
          </span>
        </span>
      </label>
      <div>
        <SubmitButton pendingText={t("Uploading…", "Téléversement…")}>{t("Add the contract", "Ajouter le contrat")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- 5. the link

export function LinkPanel({
  clientId,
  contactName,
  email,
  language,
  sellerName,
  hasActiveLink,
}: {
  clientId: string;
  contactName: string;
  email: string | null;
  language: string;
  sellerName: string;
  hasActiveLink: boolean;
}) {
  const [link, setLink] = useState<{ url: string; days: number } | null>(null);
  const [days, setDays] = useState(14);
  const [sentVia, setSentVia] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [, startTransition] = useTransition();
  const first = contactName.split(/\s+/)[0] || contactName;
  const brand = useBrand();
  const t = useT();

  const message = (url: string) =>
    language === "en"
      ? `Hi ${first},\n\nWelcome to ${brand.short}! Here is your personal link to open your account and finish setting up (your brand and the videos you like):\n${url}\n\nThe link works for ${days} days.\n\nTalk soon,\n${sellerName}`
      : `Bonjour ${first},\n\nBienvenue chez ${brand.short} ! Voici votre lien personnel pour ouvrir votre compte et compléter votre intégration (votre marque et les vidéos que vous aimez) :\n${url}\n\nLe lien est valide ${days} jours.\n\nÀ très vite,\n${sellerName}`;
  const subject = language === "en" ? `Your ${brand.short} account` : `Votre compte ${brand.short}`;

  const sent = (via: "copy" | "email" | "sms" | "share") => {
    setSentVia(via);
    startTransition(async () => {
      await markInviteSent({ clientId, via });
    });
  };

  if (!link) {
    return (
      <ActionForm
        action={createInviteLink}
        onSuccess={(r) => r.data?.link && setLink({ url: r.data.link, days })}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="clientId" value={clientId} />
        <Field label={t("The link works for", "Le lien est valide")} hint={t("Single use: it opens one account, then stops working.", "Usage unique : il ouvre un compte, puis ne fonctionne plus.")}>
          <Select name="days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-48">
            <option value={7}>{t("7 days", "7 jours")}</option>
            <option value={14}>{t("14 days", "14 jours")}</option>
            <option value={30}>{t("30 days", "30 jours")}</option>
          </Select>
        </Field>
        {hasActiveLink && (
          <p className="rounded-[12px] bg-warning-soft px-3.5 py-2.5 text-[13px] text-warning">
            {t("A link is already out. A new one replaces it: the old link stops working.", "Un lien est déjà envoyé. Un nouveau le remplace : l'ancien ne fonctionnera plus.")}
          </p>
        )}
        <div>
          <SubmitButton pendingText={t("Creating…", "Création…")}>{hasActiveLink ? t("Create a new link", "Créer un nouveau lien") : t("Create the link", "Créer le lien")}</SubmitButton>
        </div>
      </ActionForm>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[16px] bg-white/[0.05] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
        <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">{t(`${contactName}'s link`, `Lien de ${contactName}`)}</p>
        <div className="mt-2 flex gap-2">
          <Input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[12.5px]" aria-label={t("The link", "Le lien")} />
          <Button
            type="button"
            variant="primary"
            onClick={async () => {
              await navigator.clipboard.writeText(link.url).catch(() => {});
              setCopied(true);
              sent("copy");
            }}
          >
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
          </Button>
        </div>
        <p className="mt-2 text-[12px] text-muted">{t("For security, the link is shown only now. If it's lost, create a new one.", "Par sécurité, le lien n'est affiché qu'une fois. S'il est perdu, créez-en un nouveau.")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]"
          href={`mailto:${email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message(link.url))}`}
          onClick={() => sent("email")}
        >
          <Mail size={15} aria-hidden /> {t("Email it", "Par courriel")}
        </a>
        <a
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]"
          href={`sms:?&body=${encodeURIComponent(message(link.url))}`}
          onClick={() => sent("sms")}
        >
          <MessageSquare size={15} aria-hidden /> {t("Text it", "Par texto")}
        </a>
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            if (navigator.share) {
              try {
                await navigator.share({ title: subject, text: message(link.url) });
                sent("share");
              } catch {}
            } else {
              await navigator.clipboard.writeText(message(link.url)).catch(() => {});
              sent("copy");
            }
          }}
        >
          <Share2 size={15} aria-hidden /> {typeof navigator !== "undefined" && "share" in navigator ? t("Share…", "Partager…") : t("Copy the message", "Copier le message")}
        </Button>
      </div>
      {sentVia && (
        <p role="status" className="text-[13px] text-success">
          {t("Sent. The client takes it from here: their progress shows in the client steps.", "Envoyé. Le client prend le relais : son avancement s'affiche dans ses étapes.")}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the studio's invoice details

type Settings = {
  business_name: string;
  address: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  currency: string;
  taxes: { name: string; rate: number; number: string }[];
  payment_terms_days: number;
  payment_instructions: string | null;
  invoice_prefix: string;
};

export function StudioSettingsForm({ settings }: { settings: Settings }) {
  const taxes = [...settings.taxes, { name: "", rate: 0, number: "" }, { name: "", rate: 0, number: "" }].slice(0, 3);
  const t = useT();
  return (
    <ActionForm action={saveStudioSettings} className="grid gap-4 @min-[40rem]:grid-cols-2">
      <Field label={t("Business name", "Nom de l'entreprise")}>
        <Input name="businessName" defaultValue={settings.business_name} />
      </Field>
      <Field label={t("Email", "Courriel")}>
        <Input name="email" type="email" defaultValue={settings.email ?? ""} placeholder={t("billing@yourstudio.com", "facturation@votrestudio.com")} />
      </Field>
      <Field label={t("Phone", "Téléphone")}>
        <Input name="phone" defaultValue={settings.phone ?? ""} />
      </Field>
      <Field label={t("Website", "Site web")}>
        <Input name="website" defaultValue={settings.website ?? ""} />
      </Field>
      <Field label={t("Address", "Adresse")} className="@min-[40rem]:col-span-2">
        <Textarea name="address" rows={2} defaultValue={settings.address ?? ""} />
      </Field>
      <div className="@min-[40rem]:col-span-2">
        <p className="mb-1.5 text-[13px] font-medium text-ink-2">{t("Taxes", "Taxes")}</p>
        <div className="flex flex-col gap-2">
          {taxes.map((tax, i) => (
            <div key={i} className="grid grid-cols-[1fr_0.8fr_2fr] gap-2">
              <Input name={`taxName${i}`} defaultValue={tax.name} placeholder={t("Name (TPS)", "Nom (TPS)")} aria-label={t(`Tax ${i + 1} name`, `Nom de la taxe ${i + 1}`)} />
              <Input name={`taxRate${i}`} defaultValue={tax.name ? String(tax.rate) : ""} placeholder={t("Rate %", "Taux %")} inputMode="decimal" aria-label={t(`Tax ${i + 1} rate`, `Taux de la taxe ${i + 1}`)} />
              <Input name={`taxNumber${i}`} defaultValue={tax.number} placeholder={t("Registration number", "Numéro d'inscription")} aria-label={t(`Tax ${i + 1} number`, `Numéro de la taxe ${i + 1}`)} />
            </div>
          ))}
        </div>
      </div>
      <Field label={t("Currency", "Devise")}>
        <Select name="currency" defaultValue={settings.currency}>
          <option value="CAD">CAD</option>
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
        </Select>
      </Field>
      <Field label={t("Payment terms (days)", "Délai de paiement (jours)")}>
        <Input name="paymentTerms" inputMode="numeric" defaultValue={settings.payment_terms_days} />
      </Field>
      <Field label={t("Invoice number prefix", "Préfixe des numéros de facture")}>
        <Input name="invoicePrefix" defaultValue={settings.invoice_prefix} />
      </Field>
      <Field
        label={t("How to pay", "Mode de paiement")}
        hint={t("Printed on every invoice (Interac e-transfer, bank details…).", "Imprimé sur chaque facture (virement Interac, coordonnées bancaires…).")}
        className="@min-[40rem]:col-span-2"
      >
        <Textarea name="paymentInstructions" rows={3} defaultValue={settings.payment_instructions ?? ""} />
      </Field>
      <div className="flex justify-end @min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{t("Save invoice details", "Enregistrer les détails")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
