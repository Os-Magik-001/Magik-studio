"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Click, Copy, Field, Hint, Open, Step } from "@/components/setup-steps";
import { LinkButton, Select } from "@/components/ui";
import { useT } from "@/components/i18n";
import { removeZoho, saveQuoteStage, saveZohoKeys } from "@/app/actions/zoho";
import { ZOHO_REGIONS, zohoHosts, type ZohoRegion } from "@/lib/crm/zoho-shape";

// Linking the studio's Zoho CRM, in two short screens: the client made at Zoho, then the sign-in.
// After that, the stage a quote takes in Zoho.

const CARD = "lg mx-auto w-full max-w-[860px] rounded-[30px] p-6";

export function ZohoKeys({ origin, studio, region: saved, replacing }: { origin: string; studio: string; region: ZohoRegion | null; replacing: boolean }) {
  const t = useT();
  const fr = t.lang === "fr";
  const router = useRouter();
  const [region, setRegion] = useState<ZohoRegion>(saved ?? "ca");
  const hosts = zohoHosts(region);
  return (
    <section className={CARD}>
      <h2 className="mb-1 text-[21px] font-semibold text-ink">{t("Send quotes to Zoho", "Envoyez les soumissions dans Zoho")}</h2>
      <p className="mb-6 text-[16px] text-muted">
        {t(
          "Once for the whole team, by someone who can sign in to your Zoho CRM. About 5 minutes. A contact moved to Quote then goes to Zoho as a contact and a deal.",
          "Une fois pour toute l'équipe, par une personne qui a accès à votre Zoho CRM. Environ 5 minutes. Un contact placé à Soumission passe ensuite dans Zoho comme contact et affaire.",
        )}
      </p>
      <ActionForm action={saveZohoKeys} onSuccess={() => router.replace("/crm/zoho")} className="[&>p[role=alert]]:ml-11 [&>p[role=alert]]:text-[16px]">
        <ol className="flex flex-col gap-6">
          <Step n={1} title={t("Where is your Zoho account?", "Où est votre compte Zoho ?")}>
            <Hint>{t("The end of the address you sign in at: zoho.ca, zoho.com…", "La fin de l'adresse où vous vous connectez : zoho.ca, zoho.com…")}</Hint>
            <Select name="region" value={region} onChange={(e) => setRegion(e.target.value as ZohoRegion)} className="max-w-[320px]" aria-label={t("Zoho region", "Région Zoho")}>
              {ZOHO_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {t(r.name)}
                </option>
              ))}
            </Select>
          </Step>
          <Step n={2} title={t("Open Zoho's API console and add a client", "Ouvrez la console API de Zoho et ajoutez un client")}>
            <Hint>
              <Click>Add Client</Click> {fr ? "puis" : "then"} <Click>Server-based Applications</Click>
            </Hint>
            <div>
              <Open href={hosts.console}>{t("Open the API console", "Ouvrir la console API")}</Open>
            </div>
          </Step>
          <Step n={3} title={t("Fill in the three boxes, then press Create", "Remplissez les trois cases, puis appuyez sur Create")}>
            <Copy label="Client Name" value={`${studio} CRM`} />
            <Copy label="Homepage URL" value={origin} />
            <Copy label="Authorized Redirect URIs" value={`${origin}/api/zoho/back`} />
          </Step>
          <Step n={4} title={t("Paste the two values Zoho shows", "Collez les deux valeurs que Zoho affiche")}>
            <Hint>
              {fr ? "Onglet" : "Tab"} <Click>Client Secret</Click>
            </Hint>
            <Field name="client_id" label="Client ID" placeholder="1000.…" />
            <Field name="client_secret" label="Client Secret" secret />
          </Step>
          <Step n={5} title={t("Check them", "Vérifiez-les")}>
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingText={t("Checking with Zoho…", "Vérification avec Zoho…")}>{t("Check and continue", "Vérifier et continuer")}</SubmitButton>
              {replacing && (
                <LinkButton href="/crm/zoho" variant="secondary">
                  {t("Back", "Retour")}
                </LinkButton>
              )}
            </div>
          </Step>
        </ol>
      </ActionForm>
    </section>
  );
}

// The keys are in: one sign-in at Zoho to let the CRM write there.
export function ZohoSignIn() {
  const t = useT();
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <p className="text-[18px] font-semibold text-ink">{t("Last step: sign in at Zoho and press Accept.", "Dernière étape : connectez-vous chez Zoho et appuyez sur Accepter.")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <a href="/api/zoho/start" className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-[16px] font-semibold text-accent-ink">
          {t("Connect Zoho", "Connecter Zoho")}
        </a>
        <LinkButton href="/crm/zoho?change=keys" variant="ghost">
          {t("Change the keys", "Changer les clés")}
        </LinkButton>
      </div>
    </section>
  );
}

export function ZohoReady({ account, stages, stage, problems }: { account: string | null; stages: string[]; stage: string | null; problems: { id: string; name: string; why: string }[] }) {
  const t = useT();
  return (
    <section className={`${CARD} flex flex-col gap-5`}>
      <p className="flex items-center gap-2.5 text-[18px] font-semibold text-ink">
        <CircleCheck size={20} aria-hidden className="text-success" /> {account ? t(`Linked to ${account} in Zoho.`, `Relié à ${account} dans Zoho.`) : t("Linked to Zoho.", "Relié à Zoho.")}
      </p>
      <p className="text-[16px] text-ink-2">
        {t(
          "A contact moved to Quote goes to Zoho: the person, their company, and a deal with the amount and a note of the calls. “Send to Zoho” on a contact sends it again.",
          "Un contact placé à Soumission passe dans Zoho : la personne, son entreprise, et une affaire avec le montant et une note des appels. « Envoyer dans Zoho » sur un contact le renvoie.",
        )}
      </p>
      <ActionForm action={saveQuoteStage} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium text-ink-2">{t("Stage of the deal in Zoho", "Étape de l'affaire dans Zoho")}</span>
          <Select name="stage" defaultValue={stage ?? ""} className="min-w-[260px]" required>
            {!stage && <option value="">{t("Pick a stage", "Choisissez une étape")}</option>}
            {stages.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </label>
        <SubmitButton variant="secondary" pendingText={t("Saving…", "Enregistrement…")}>
          {t("Save", "Enregistrer")}
        </SubmitButton>
      </ActionForm>
      {!stages.length && <p className="text-[15px] text-warning">{t("Zoho's stages couldn't be read. Try again in a minute.", "Les étapes de Zoho n'ont pas pu être lues. Réessayez dans une minute.")}</p>}
      {problems.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[16px] font-medium text-ink">{t("Not sent yet", "Pas encore envoyés")}</p>
          <ul className="flex flex-col divide-y divide-white/[0.06] rounded-[14px] bg-white/[0.04]">
            {problems.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[15px]">
                <span className="min-w-0">
                  <span className="font-medium text-ink">{p.name}</span> <span className="text-muted">· {p.why}</span>
                </span>
                <LinkButton href={`/crm/contacts/${p.id}`} variant="secondary" size="sm">
                  {t("Open", "Ouvrir")}
                </LinkButton>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ActionForm action={removeZoho} className="[&>p]:text-left">
        <SubmitButton variant="ghost" size="sm" pendingText={t("Unlinking…", "Retrait…")}>
          {t("Unlink Zoho", "Délier Zoho")}
        </SubmitButton>
      </ActionForm>
    </section>
  );
}
