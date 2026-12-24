"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Mic, ScrollText } from "lucide-react";
import { Switch } from "@/components/switch";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Click, Field, Hint, Open, Step } from "@/components/setup-steps";
import { Input, LinkButton, Select } from "@/components/ui";
import { useT } from "@/components/i18n";
import { removePhone, savePhoneAccount, savePhoneNumber, setRecording } from "@/app/actions/phone";

// Setting up the studio's phone line, in two short screens: the Twilio account, then the number.

const CONSOLE = "https://console.twilio.com/";
const BUY = "https://console.twilio.com/us1/develop/phone-numbers/manage/search";
const CARD = "lg mx-auto w-full max-w-[860px] rounded-[30px] p-6";

// A trial account rings verified numbers only: the one thing that surprises everybody.
function Trial() {
  const t = useT();
  const fr = t.lang === "fr";
  return (
    <p className="text-[15px] leading-relaxed text-warning">
      {fr ? "Compte d'essai : il n'appelle que les numéros vérifiés chez Twilio. Appuyez sur" : "Trial account: it only calls numbers you verified at Twilio. Press"} <Click>Upgrade</Click> {fr ? "chez Twilio pour appeler tout le monde." : "at Twilio to call anyone."}
    </p>
  );
}

// The account: where to open it, what to copy, where to paste it.
export function PhoneAccount({ replacing }: { replacing: boolean }) {
  const t = useT();
  const fr = t.lang === "fr";
  const router = useRouter();
  return (
    <section className={CARD}>
      <h2 className="mb-1 text-[21px] font-semibold text-ink">{t("Call from the CRM", "Appelez depuis le CRM")}</h2>
      <p className="mb-6 text-[16px] text-muted">{t("Once for the whole team. About 10 minutes. Twilio bills the number and the minutes to your card.", "Une fois pour toute l'équipe. Environ 10 minutes. Twilio facture le numéro et les minutes sur votre carte.")}</p>
      <ActionForm action={savePhoneAccount} onSuccess={() => router.replace("/crm/phone")} className="[&>p[role=alert]]:ml-11 [&>p[role=alert]]:text-[16px]">
        <ol className="flex flex-col gap-6">
          <Step n={1} title={t("Open an account at Twilio, the phone company", "Ouvrez un compte chez Twilio, la compagnie de téléphone")}>
            <Hint>
              {fr ? "Puis" : "Then"} <Click>Upgrade</Click> {fr ? "et ajoutez une carte." : "and add a card."}
            </Hint>
            <div>
              <Open href="https://www.twilio.com/try-twilio">{t("Open Twilio", "Ouvrir Twilio")}</Open>
            </div>
          </Step>
          <Step n={2} title={t("Buy a phone number", "Achetez un numéro de téléphone")}>
            <Hint>
              {fr ? "Choisissez votre pays, cochez" : "Pick your country, tick"} <Click>Voice</Click>, {fr ? "puis" : "then"} <Click>Buy</Click>.
            </Hint>
            <div>
              <Open href={BUY}>{t("Open the numbers", "Ouvrir les numéros")}</Open>
            </div>
          </Step>
          <Step n={3} title={t("Paste the two keys", "Collez les deux clés")}>
            <Hint>
              {fr ? "Sur l'accueil de Twilio, sous" : "On Twilio's home page, under"} <Click>Account Info</Click>.
            </Hint>
            <div>
              <Open href={CONSOLE}>{t("Open Twilio's home page", "Ouvrir l'accueil de Twilio")}</Open>
            </div>
            <Field name="sid" label="Account SID" placeholder="AC…" />
            <Field name="token" label="Auth Token" secret />
          </Step>
          <Step n={4} title={t("Check them", "Vérifiez-les")}>
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingText={t("Checking with Twilio…", "Vérification avec Twilio…")}>{t("Check and continue", "Vérifier et continuer")}</SubmitButton>
              {replacing && (
                <LinkButton href="/crm/phone" variant="secondary">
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

// The number people see, and the phone that rings when they call it back.
export function PhoneNumber({ numbers, problem, picked, forward, trial, back }: { numbers: { sid: string; label: string }[]; problem: string | null; picked: string | null; forward: string; trial: boolean; back: boolean }) {
  const t = useT();
  const router = useRouter();
  if (!numbers.length) {
    return (
      <section className={CARD}>
        <p className="text-[18px] font-semibold text-ink">{problem ?? t("This account has no phone number yet.", "Ce compte n'a pas encore de numéro.")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!problem && <Open href={BUY}>{t("Buy one at Twilio", "En acheter un chez Twilio")}</Open>}
          <LinkButton href="/crm/phone?change=keys" variant="secondary" size="sm">
            {t("Change the keys", "Changer les clés")}
          </LinkButton>
          <button type="button" onClick={() => router.refresh()} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-[15px] font-semibold text-accent-ink">
            {t("Look again", "Vérifier à nouveau")}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className={CARD}>
      <ActionForm action={savePhoneNumber} onSuccess={() => router.replace("/crm/phone")} className="flex flex-col gap-5">
        <label className="flex max-w-[420px] flex-col gap-1.5">
          <span className="text-[16px] font-medium text-ink">{t("People see this number", "Les gens voient ce numéro")}</span>
          <Select name="number" defaultValue={picked ?? numbers[0].sid}>
            {numbers.map((n) => (
              <option key={n.sid} value={n.sid}>
                {n.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex max-w-[420px] flex-col gap-1.5">
          <span className="text-[16px] font-medium text-ink">{t("When they call back, ring this phone", "S'ils rappellent, faire sonner ce téléphone")}</span>
          <Input name="forward" type="tel" defaultValue={forward} placeholder="514 555-0199" autoComplete="off" />
          <span className="text-[14px] text-muted">{t("Your cell phone, or the studio's.", "Votre cellulaire, ou celui du studio.")}</span>
        </label>
        {trial && <Trial />}
        <div className="flex flex-wrap gap-2">
          <SubmitButton pendingText={t("Setting up…", "Configuration…")}>{t("Save", "Enregistrer")}</SubmitButton>
          {back && (
            <LinkButton href="/crm/phone" variant="secondary">
              {t("Back", "Retour")}
            </LinkButton>
          )}
        </div>
      </ActionForm>
    </section>
  );
}

// One choice about the calls, saved as it is switched.
function Setting({ icon, title, on, what, disabled, children, onChanged }: { icon: ReactNode; title: string; on: boolean; what: "copy" | "words"; disabled?: boolean; children: ReactNode; onChanged?: (on: boolean) => void }) {
  const [checked, setChecked] = useState(on);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const change = (next: boolean) => {
    setChecked(next);
    onChanged?.(next);
    start(async () => {
      const r = await setRecording(what, next);
      if (r.error) {
        setChecked(!next);
        onChanged?.(!next);
      }
      setSaid(r.error ?? r.message ?? null);
    });
  };
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-white/[0.05] p-4">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2.5 text-[17px] font-medium text-ink [&>svg]:shrink-0 [&>svg]:text-accent">
          {icon} {title}
        </p>
        <Switch checked={checked && !disabled} onChange={change} disabled={pending || disabled} label={title} />
      </div>
      {children}
      {said && (
        <p role="status" className="text-[15px] text-muted">
          {said}
        </p>
      )}
    </div>
  );
}

// What the studio keeps of its calls: a copy of each one, and, beside it, what was said and a
// short summary. The second needs the first, and a box ticked at the phone company.
function Kept({ copies, words, kept }: { copies: boolean; words: boolean; kept: number }) {
  const t = useT();
  const [copying, setCopying] = useState(copies);
  return (
    <>
      <Setting icon={<Mic size={17} aria-hidden />} title={t("Keep a copy of each call", "Garder une copie de chaque appel")} what="copy" on={copies} onChanged={setCopying}>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] text-ink-2">
          <li>{t("Listen again or download it from the contact's or the client's file.", "À réécouter ou à télécharger dans la fiche du contact ou du client.")}</li>
          <li>{t("The other person first hears: “This call is recorded.”", "L'autre personne entend d'abord : « Cet appel est enregistré. »")}</li>
          <li>{t("A call placed with your own phone can't be copied.", "Un appel fait avec votre propre téléphone ne peut pas être copié.")}</li>
        </ul>
        {kept > 0 && <p className="text-[15px] font-medium text-success">{t(`${kept} ${kept > 1 ? "calls" : "call"} kept`, `${kept} ${kept > 1 ? "appels gardés" : "appel gardé"}`)}</p>}
      </Setting>
      <Setting icon={<ScrollText size={17} aria-hidden />} title={t("Write a summary of each call", "Écrire un résumé de chaque appel")} what="words" on={words} disabled={!copying}>
        <p className="text-[15px] text-ink-2">{t("What was said and a short summary, beside the copy. A few cents a minute, billed by Twilio.", "Ce qui a été dit et un court résumé, à côté de la copie. Quelques cents la minute, facturés par Twilio.")}</p>
        <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-3">
          <p className="text-[15px] text-ink">
            {t("Before switching it on, once at Twilio:", "Avant de l'activer, une fois chez Twilio :")} <Click>Privacy & Security</Click> → {t("tick", "cochez")} <Click>Predictive and Generative AI/ML Features Addendum</Click> → <Click>Save</Click>
          </p>
          <div>
            <Open href="https://console.twilio.com/us1/develop/voice/settings/general">{t("Open Twilio's voice settings", "Ouvrir les réglages voix de Twilio")}</Open>
          </div>
        </div>
      </Setting>
    </>
  );
}

export function PhoneReady({ number, forward, trial, copies, words, kept }: { number: string; forward: string | null; trial: boolean; copies: boolean; words: boolean; kept: number }) {
  const t = useT();
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <p className="flex items-center gap-2.5 text-[18px] font-semibold text-ink">
        <CircleCheck size={20} aria-hidden className="text-success" /> {t("Your team can call and text from the CRM.", "Votre équipe peut appeler et texter depuis le CRM.")}
      </p>
      <dl className="grid max-w-[460px] grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[16px]">
        <dt className="text-muted">{t("Calls and texts come from", "Les appels et textos viennent du")}</dt>
        <dd className="text-ink tabular-nums">{number}</dd>
        <dt className="text-muted">{t("Call-backs ring", "Les rappels sonnent au")}</dt>
        <dd className="text-ink tabular-nums">{forward ?? t("No phone yet", "Aucun téléphone")}</dd>
        <dt className="text-muted">{t("Replies by text", "Les réponses par texto")}</dt>
        <dd className="text-ink">{t("arrive in CRM › Texts, and on the cell of each person who turns it on there", "arrivent dans CRM › Textos, et sur le cell de chaque personne qui l'active là")}</dd>
      </dl>
      {trial && <Trial />}
      <Kept copies={copies} words={words} kept={kept} />
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href="/crm" variant="primary">
          {t("Start calling", "Commencer à appeler")}
        </LinkButton>
        <LinkButton href="/crm/phone?change=number" variant="secondary">
          {t("Change the number", "Changer le numéro")}
        </LinkButton>
        <LinkButton href="/crm/phone?change=keys" variant="ghost">
          {t("Replace the keys", "Remplacer les clés")}
        </LinkButton>
      </div>
      <ActionForm action={removePhone} className="[&>p]:text-left">
        <SubmitButton variant="ghost" size="sm" pendingText={t("Removing…", "Retrait…")}>
          {t("Remove the phone", "Retirer le téléphone")}
        </SubmitButton>
      </ActionForm>
    </section>
  );
}
