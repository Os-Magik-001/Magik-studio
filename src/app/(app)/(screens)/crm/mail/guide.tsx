"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Click, Copy, Field, Hint, Open, Step } from "@/components/setup-steps";
import { LinkButton } from "@/components/ui";
import { useT } from "@/components/i18n";
import { checkMyMail, removeMailApp, saveMailKeys, unlinkMyMailbox } from "@/app/actions/mail";

// Emails with contacts, from Outlook: the studio's app registered once by a manager, then each
// person's own mailbox.

const CARD = "lg mx-auto w-full max-w-[860px] rounded-[30px] p-6";
const ENTRA = "https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade/quickStartType~/null/sourceType/Microsoft_AAD_IAM";

export function MailKeys({ origin, studio, replacing }: { origin: string; studio: string; replacing: boolean }) {
  const t = useT();
  const fr = t.lang === "fr";
  const router = useRouter();
  return (
    <section className={CARD}>
      <h2 className="mb-1 text-[21px] font-semibold text-ink">{t("See your emails in each contact's file", "Voyez vos courriels dans le dossier de chaque contact")}</h2>
      <p className="mb-6 text-[16px] text-muted">
        {t(
          "Once for the whole team, by a Microsoft 365 administrator. About 10 minutes. Then each person connects their own Outlook.",
          "Une fois pour toute l'équipe, par un administrateur Microsoft 365. Environ 10 minutes. Ensuite, chaque personne connecte son propre Outlook.",
        )}
      </p>
      <ActionForm action={saveMailKeys} onSuccess={() => router.replace("/crm/mail")} className="[&>p[role=alert]]:ml-11 [&>p[role=alert]]:text-[16px]">
        <ol className="flex flex-col gap-6">
          <Step n={1} title={t("Open Microsoft Entra and add an app", "Ouvrez Microsoft Entra et ajoutez une app")}>
            <Hint>
              <Click fr="Nouvelle inscription">New registration</Click>
            </Hint>
            <div>
              <Open href={ENTRA}>{t("Open Microsoft Entra", "Ouvrir Microsoft Entra")}</Open>
            </div>
          </Step>
          <Step n={2} title={t("Fill it in, then press Register", "Remplissez-la, puis appuyez sur Inscrire")}>
            <Copy label={fr ? "Nom (Name)" : "Name"} value={`${studio} CRM`} />
            <Hint>
              {fr ? "Types de comptes :" : "Account types:"} <Click fr="Comptes dans cet annuaire organisationnel uniquement">Accounts in this organizational directory only</Click>
            </Hint>
            <Hint>
              {fr ? "URI de redirection : choisissez" : "Redirect URI: pick"} <Click>Web</Click> {fr ? "et collez :" : "and paste:"}
            </Hint>
            <Copy label={fr ? "URI de redirection (Redirect URI)" : "Redirect URI"} value={`${origin}/api/mail/back`} />
          </Step>
          <Step n={3} title={t("Give it the right to read and send mail", "Donnez-lui le droit de lire et d'envoyer des courriels")}>
            <Hint>
              <Click fr="Autorisations de l'API">API permissions</Click> → <Click fr="Ajouter une autorisation">Add a permission</Click> → <Click>Microsoft Graph</Click> → <Click fr="Autorisations déléguées">Delegated permissions</Click>
            </Hint>
            <Hint>
              {fr ? "Cochez" : "Tick"} <Click>Mail.ReadWrite</Click> <Click>Mail.Send</Click> <Click>offline_access</Click> {fr ? "puis" : "then"} <Click fr="Ajouter des autorisations">Add permissions</Click>
            </Hint>
            <Hint>
              {fr ? "Puis" : "Then"} <Click fr="Accorder un consentement d'administrateur">Grant admin consent</Click> → <Click fr="Oui">Yes</Click>
            </Hint>
          </Step>
          <Step n={4} title={t("Make a secret", "Créez un secret")}>
            <Hint>
              <Click fr="Certificats et secrets">Certificates & secrets</Click> → <Click fr="Nouveau secret client">New client secret</Click> → <Click fr="24 mois">24 months</Click> → <Click fr="Ajouter">Add</Click>
            </Hint>
            <Hint>{t("Copy its Value right away (not the Secret ID). It shows only once.", "Copiez sa Valeur tout de suite (pas l'ID du secret). Elle ne s'affiche qu'une fois.")}</Hint>
            <Field name="secret" label={fr ? "Valeur du secret (Value)" : "Secret Value"} secret />
          </Step>
          <Step n={5} title={t("Paste the two IDs", "Collez les deux ID")}>
            <Hint>
              {fr ? "Page" : "On"} <Click fr="Vue d'ensemble">Overview</Click>
            </Hint>
            <Field name="client" label={fr ? "ID d'application (client)" : "Application (client) ID"} placeholder="xxxxxxxx-xxxx-…" />
            <Field name="tenant" label={fr ? "ID de l'annuaire (locataire)" : "Directory (tenant) ID"} placeholder="xxxxxxxx-xxxx-…" />
          </Step>
          <Step n={6} title={t("Check them", "Vérifiez-les")}>
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingText={t("Checking with Microsoft…", "Vérification avec Microsoft…")}>{t("Check and continue", "Vérifier et continuer")}</SubmitButton>
              {replacing && (
                <LinkButton href="/crm/mail" variant="secondary">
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

// The person's own mailbox: connect it, or see which one is linked.
export function MyMailbox({ address, ended }: { address: string | null; ended: boolean }) {
  const t = useT();
  if (!address || ended) {
    return (
      <section className={`${CARD} flex flex-col gap-4`}>
        <p className="text-[18px] font-semibold text-ink">{ended ? t("Your Outlook sign-in has ended. Connect it again.", "Votre connexion Outlook a pris fin. Reconnectez-la.") : t("Connect your Outlook", "Connectez votre Outlook")}</p>
        <p className="text-[16px] text-ink-2">
          {t(
            "Your emails with CRM contacts show up in their file, and you write to them from there. Only those emails are copied: nothing else in your mailbox.",
            "Vos courriels avec les contacts du CRM s'affichent dans leur dossier, et vous leur écrivez de là. Seuls ces courriels sont copiés : rien d'autre de votre boîte.",
          )}
        </p>
        <div>
          <a href="/api/mail/start" className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-[16px] font-semibold text-accent-ink">
            {t("Connect my Outlook", "Connecter mon Outlook")}
          </a>
        </div>
      </section>
    );
  }
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <p className="flex items-center gap-2.5 text-[18px] font-semibold text-ink">
        <CircleCheck size={20} aria-hidden className="text-success" /> {t(`Your Outlook is linked: ${address}`, `Votre Outlook est relié : ${address}`)}
      </p>
      <p className="text-[16px] text-ink-2">
        {t("Your emails with CRM contacts go into their file a few minutes after they're sent or received.", "Vos courriels avec les contacts du CRM vont dans leur dossier quelques minutes après l'envoi ou la réception.")}
      </p>
      <ActionForm action={unlinkMyMailbox}>
        <SubmitButton variant="ghost" size="sm" pendingText={t("Unlinking…", "Retrait…")}>
          {t("Unlink my Outlook", "Délier mon Outlook")}
        </SubmitButton>
      </ActionForm>
    </section>
  );
}

// Who in the team has linked their Outlook (for the manager), and the studio's app.
export function MailTeam({ people }: { people: { id: string; name: string; address: string | null; ended: boolean }[] }) {
  const t = useT();
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <p className="text-[18px] font-semibold text-ink">{t("Your team", "Votre équipe")}</p>
      <ul className="flex flex-col divide-y divide-white/[0.06] rounded-[14px] bg-white/[0.04]">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[16px]">
            <span className="font-medium text-ink">{p.name}</span>
            <span className={p.address && !p.ended ? "text-success" : p.ended ? "text-warning" : "text-muted"}>{p.ended ? t("Sign-in ended", "Connexion terminée") : (p.address ?? t("Not connected yet", "Pas encore connecté"))}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href="/crm/mail?change=keys" variant="ghost" size="sm">
          {t("Change the app's keys", "Changer les clés de l'app")}
        </LinkButton>
        <ActionForm action={removeMailApp}>
          <SubmitButton variant="ghost" size="sm" pendingText={t("Unlinking…", "Retrait…")}>
            {t("Unlink Microsoft 365", "Délier Microsoft 365")}
          </SubmitButton>
        </ActionForm>
      </div>
    </section>
  );
}

// While a CRM screen is open: the person's new mail goes into the contacts' files every few
// minutes.
const EVERY_MS = 3 * 60_000;

export function MailPulse() {
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (!stopped && document.visibilityState === "visible") await checkMyMail().catch(() => 0);
      if (!stopped) timer = setTimeout(beat, EVERY_MS);
    };
    timer = setTimeout(beat, 4000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return null;
}
