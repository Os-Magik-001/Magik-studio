"use client";

import { useCallback, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Mail, MessageSquare, Rocket, Upload } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useDesktop } from "@/components/desktop/context";
import { Field } from "@/components/field";
import { CopyButton, OneButton } from "@/components/franchise/kit";
import { StepNote } from "@/components/franchise/steps";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { Badge, Button, Input, Select, Textarea, buttonClass, cx } from "@/components/ui";
import {
  createFranchise,
  endFranchise,
  giveClients,
  launchFranchise,
  makeFranchiseLink,
  markFranchiseLinkSent,
  pauseFranchise,
  reopenFranchise,
  saveFranchiseAddress,
  saveFranchiseContract,
  saveFranchiseFile,
  saveFranchiseLook,
  saveFranchiseShare,
} from "@/app/actions/franchise";
import type { Franchise } from "@/lib/franchise/data";
import { DEFAULT_SHARE } from "@/lib/franchise/share";
import { LINK_DAYS } from "@/lib/franchise/steps";

const BIG = "h-12";

function ContactFields({ f }: { f?: Franchise }) {
  const t = useT();
  return (
    <div className="grid gap-5 @min-[44rem]:grid-cols-2">
      <Field label={t("Who runs it", "Qui la dirige")}>
        <Input name="contactName" required defaultValue={f?.contact.name ?? ""} className={BIG} />
      </Field>
      <Field label={t("Email", "Courriel")}>
        <Input name="email" type="email" required defaultValue={f?.contact.email ?? ""} className={BIG} />
      </Field>
      <Field label={t("Phone", "Téléphone")}>
        <Input name="phone" type="tel" defaultValue={f?.contact.phone ?? ""} className={BIG} />
      </Field>
      <Field label={t("City", "Ville")}>
        <Input name="city" defaultValue={f?.city ?? ""} className={BIG} />
      </Field>
      <Field label={t("Their language", "Sa langue")}>
        <Select name="language" defaultValue={f?.contact.language ?? "fr"} className="h-12!">
          <option value="fr">Français</option>
          <option value="en">English</option>
        </Select>
      </Field>
    </div>
  );
}

function ShareField({ share }: { share: number }) {
  const t = useT();
  return (
    <Field label={t("Your share of what it's paid", "Votre part de ce qu'elle encaisse")}>
      <ShareInput share={share} />
    </Field>
  );
}
function ShareInput({ share, id }: { share: number; id?: string }) {
  const t = useT();
  return (
    <span className="relative block w-[150px]">
      <Input id={id} name="share" required inputMode="decimal" defaultValue={t.lang === "fr" ? String(share).replace(".", ",") : share} className="h-14 pr-11! text-[26px]! font-semibold tabular-nums" />
      <span aria-hidden className="absolute top-1/2 right-4 -translate-y-1/2 text-[22px] text-muted">
        %
      </span>
    </span>
  );
}

// Under the first studio's name and look, or its own.
function LookChoice({ under, name }: { under: boolean; name: string }) {
  const t = useT();
  const option = (value: string, title: string, hint: string, on: boolean) => (
    <label className="lg-row flex cursor-pointer items-center gap-4 rounded-[22px] p-4 has-checked:shadow-[inset_0_0_0_2px_var(--accent)]">
      <input type="radio" name="under" value={value} defaultChecked={on} className="h-5 w-5 accent-[var(--accent)]" />
      <span>
        <span className="block text-[17px] font-semibold text-ink">{title}</span>
        <span className="block text-[15px] text-muted">{hint}</span>
      </span>
    </label>
  );
  return (
    <div role="radiogroup" aria-label={t("Its look", "Son image")} className="grid gap-3 @min-[44rem]:grid-cols-2">
      {option("1", t("Under Magik's name", "Sous le nom de Magik"), `Magik ${name || t("and its name", "et son nom")}`, under)}
      {option("0", t("Under its own name", "Sous son propre nom"), t("Its logo and its colours", "Son logo et ses couleurs"), !under)}
    </div>
  );
}

// ---------------------------------------------------------------- a new one

export function NewFranchise({ studios }: { studios: { id: string; name: string; domain: string }[] }) {
  const t = useT();
  const [page, setPage] = useState(studios.length ? 0 : 1);
  const [studio, setStudio] = useState<{ id: string; name: string } | null>(null);
  const [name, setName] = useState("");
  const first = studios.length ? 0 : 1;
  const titles = [t("Which studio?", "Quel studio ?"), t("Who runs it?", "Qui la dirige ?"), t("Your share", "Votre part")];
  // Only the fields of the page shown are checked before going on.
  const next = (e: React.MouseEvent<HTMLButtonElement>) => {
    const fields = e.currentTarget.closest("form")!.querySelectorAll<HTMLInputElement>(`[data-page="${page}"] input`);
    for (const f of fields) if (!f.reportValidity()) return;
    setPage(page + 1);
  };
  const tile = (key: string, title: string, hint: string, go: () => void) => (
    <button key={key} type="button" onClick={go} className="lg-row flex items-center justify-between gap-4 rounded-[24px] p-5 text-left transition-colors hover:bg-white/[0.08]">
      <span className="min-w-0">
        <span className="block truncate text-[20px] font-semibold text-ink">{title}</span>
        <span className="block truncate text-[16px] text-muted">{hint}</span>
      </span>
      <ArrowRight size={22} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
  return (
    <section className="lg mx-auto flex w-full max-w-[860px] flex-col rounded-[34px] p-7 @min-[60rem]:p-11">
      <div aria-hidden className="mb-6 flex gap-2">
        {[0, 1, 2].slice(first).map((i) => (
          <span key={i} className={cx("h-1.5 w-14 rounded-full transition-colors", i <= page ? "bg-accent" : "bg-white/[0.12]")} />
        ))}
      </div>
      <h2 className="prod-title is-wide text-ink">{titles[page]}</h2>
      <ActionForm action={createFranchise} className="mt-8 [&>p]:mt-5 [&>p]:text-[16px]">
        <input type="hidden" name="agencyId" value={studio?.id ?? ""} />
        <div data-page={0} hidden={page !== 0} className="grid gap-3">
          {studios.map((s) =>
            tile(s.id, s.name, t("Already here: it keeps its clients and its team", "Déjà ici : garde ses clients et son équipe"), () => {
              setStudio(s);
              setName(s.name);
              setPage(1);
            }),
          )}
          {tile("new", t("A new studio", "Un nouveau studio"), t("Starts empty, with your packs", "Commence vide, avec vos forfaits"), () => {
            setStudio(null);
            setName("");
            setPage(1);
          })}
        </div>
        <div data-page={1} hidden={page !== 1} className="flex flex-col gap-5">
          {studio ? (
            <p className="text-[19px] font-semibold text-ink">{studio.name}</p>
          ) : (
            <Field label={t("The franchise's name", "Le nom de la franchise")}>
              <Input name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Québec" className={BIG} />
            </Field>
          )}
          <ContactFields />
        </div>
        <div data-page={2} hidden={page !== 2} className="flex flex-col gap-7">
          <ShareField share={DEFAULT_SHARE} />
          <LookChoice under name={name} />
        </div>
        {page > 0 && (
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            {page > first ? (
              <Button type="button" variant="ghost" onClick={() => setPage(page - 1)}>
                <ArrowLeft size={18} aria-hidden /> {t("Back", "Retour")}
              </Button>
            ) : (
              <span />
            )}
            {page < 2 ? (
              <button type="button" onClick={next} className={cx(buttonClass("primary"), "prod-cta")}>
                {t("Continue", "Continuer")} <ArrowRight size={19} aria-hidden />
              </button>
            ) : (
              <SubmitButton className="prod-cta" pendingText={t("Creating…", "Création…")}>
                {t("Create the franchise", "Créer la franchise")}
              </SubmitButton>
            )}
          </div>
        )}
      </ActionForm>
    </section>
  );
}

// ---------------------------------------------------------------- the owner's steps and settings

export function FileForm({ f }: { f: Franchise }) {
  const t = useT();
  return (
    <ActionForm action={saveFranchiseFile} className="flex flex-col gap-5 [&>p]:text-[16px]">
      <input type="hidden" name="agencyId" value={f.id} />
      <Field label={t("The franchise's name", "Le nom de la franchise")}>
        <Input name="name" required maxLength={60} defaultValue={f.name} className={BIG} />
      </Field>
      <ContactFields f={f} />
      <Field label={t("Notes, for you only", "Notes, pour vous seulement")}>
        <Textarea name="notes" rows={3} defaultValue={f.notes ?? ""} />
      </Field>
      <div>
        <SubmitButton>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ShareForm({ f }: { f: Franchise }) {
  const t = useT();
  return (
    <ActionForm action={saveFranchiseShare} className="flex flex-col gap-5 [&>p]:text-[16px]">
      <input type="hidden" name="agencyId" value={f.id} />
      <div className="flex flex-wrap items-end gap-5">
        <ShareField share={f.share} />
        {f.startsOn && (
          <Field label={t("Counted from", "Comptée à partir du")}>
            <Input type="date" name="startsOn" defaultValue={f.startsOn} disabled={!!f.statements.length} className="h-14 w-[190px]!" />
          </Field>
        )}
      </div>
      <div>
        <SubmitButton>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function LookForm({ f }: { f: Franchise }) {
  const t = useT();
  return (
    <ActionForm action={saveFranchiseLook} className="flex flex-col gap-5 [&>p]:text-[16px]">
      <input type="hidden" name="agencyId" value={f.id} />
      <LookChoice under={f.under} name={f.name} />
      <div>
        <SubmitButton>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ContractForm({ f, url }: { f: Franchise; url: string | null }) {
  const t = useT();
  const [name, setName] = useState<string | null>(null);
  const signed = f.contract?.signedAt ?? f.signedAt;
  return (
    <div className="flex flex-col gap-6">
      {f.contract && (
        <div className="lg-row flex flex-wrap items-center gap-4 rounded-[22px] p-4">
          <div className="min-w-0 flex-1 basis-[200px]">
            <p className="truncate text-[17px] font-semibold text-ink">{f.contract.name}</p>
            <p className="text-[15px] text-muted">
              {signed ? (
                <>
                  {f.contract.onPaper ? t("Signed on paper", "Signé sur papier") : t(`Signed by ${f.contract.signedName}`, `Signé par ${f.contract.signedName}`)}
                  <LocalDate value={signed} preset="short" prefix=", " />
                </>
              ) : (
                t("Waiting for its signature", "En attente de signature")
              )}
            </p>
          </div>
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
              <ExternalLink size={17} aria-hidden /> {t("Open", "Ouvrir")}
            </a>
          )}
        </div>
      )}
      {!f.contract && signed && <StepNote done>{t("Signed on paper.", "Signé sur papier.")}</StepNote>}
      <ActionForm action={saveFranchiseContract} resetOnSuccess onSuccess={() => setName(null)} className="flex flex-col gap-5 [&>p]:text-[16px]">
        <input type="hidden" name="agencyId" value={f.id} />
        <label className="flex min-h-[130px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[26px] border border-dashed border-white/[0.2] p-6 text-center transition-colors hover:bg-white/[0.04] has-focus-visible:border-accent">
          <Upload size={28} className="text-accent" aria-hidden />
          <span className="max-w-full truncate text-[17px]! font-medium text-ink">{name ?? (f.contract ? t("Replace it with another PDF", "Le remplacer par un autre PDF") : t("Choose the contract (PDF)", "Choisir le contrat (PDF)"))}</span>
          <input type="file" name="file" accept="application/pdf" className="sr-only" onChange={(e) => setName(e.target.files?.[0]?.name ?? null)} />
        </label>
        <label className="flex items-center gap-3 text-[16px] text-ink">
          <input type="checkbox" name="onPaper" value="1" className="h-5 w-5 accent-[var(--accent)]" />
          <span>{t("It's already signed on paper", "Il est déjà signé sur papier")}</span>
        </label>
        <div>
          <SubmitButton pendingText={t("Sending…", "Envoi…")}>{t("Save the contract", "Enregistrer le contrat")}</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function AddressForm({ f }: { f: Franchise }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      {f.onlineAt && <StepNote done>{t(`${f.domains[0]} is online.`, `${f.domains[0]} est en ligne.`)}</StepNote>}
      <ActionForm action={saveFranchiseAddress} className="flex flex-col gap-5 [&>p]:text-[16px]">
        <input type="hidden" name="agencyId" value={f.id} />
        <Field label={t("Its web address", "Son adresse web")} hint={t("First add it to your hosting, next to the others.", "Ajoutez-la d'abord à votre hébergement, à côté des autres.")}>
          <Input name="domain" required defaultValue={f.domains.join(" ")} placeholder="ville.exemple.com" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={BIG} />
        </Field>
        <div>
          <SubmitButton pendingText={t("Checking…", "Vérification…")}>{t("Save and check", "Enregistrer et vérifier")}</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function LinkForm({ f }: { f: Franchise }) {
  const t = useT();
  const [link, setLink] = useState<string | null>(null);
  const [, start] = useTransition();
  const first = f.contact.name?.split(/\s+/)[0] ?? "";
  const sent = () => start(() => markFranchiseLinkSent(f.id));
  if (f.steps.done.account) return <StepNote done>{t("Its account is open.", "Son compte est ouvert.")}</StepNote>;
  if (link) {
    const en = f.contact.language === "en";
    const message = en
      ? `Hi ${first},\n\nWelcome to Magik! Here is your personal link to open your franchise's space:\n${link}\n\nIt works for ${LINK_DAYS} days.`
      : `Bonjour ${first},\n\nBienvenue chez Magik ! Voici votre lien personnel pour ouvrir l'espace de votre franchise :\n${link}\n\nIl est valide ${LINK_DAYS} jours.`;
    const subject = en ? "Your Magik franchise" : "Votre franchise Magik";
    return (
      <div className="flex flex-col gap-5">
        <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t("The link", "Le lien")} className="h-12 font-mono text-[14px]!" />
        <div className="flex flex-wrap gap-2.5">
          <CopyButton text={message} label={t("Copy the message", "Copier le message")} onCopied={sent} />
          <a href={`mailto:${f.contact.email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`} onClick={sent} className={buttonClass("secondary")}>
            <Mail size={17} aria-hidden /> {t("Email", "Courriel")}
          </a>
          <a href={`sms:${f.contact.phone?.replace(/[^\d+]/g, "") ?? ""}?&body=${encodeURIComponent(message)}`} onClick={sent} className={buttonClass("secondary")}>
            <MessageSquare size={17} aria-hidden /> {t("Text", "Texto")}
          </a>
        </div>
        <p className="text-[15px] text-muted">{t("Shown only now. If it's lost, make another.", "Affiché une seule fois. S'il est perdu, refaites-en un.")}</p>
      </div>
    );
  }
  const out = f.link.state === "active" || f.link.state === "expired";
  return (
    <div className="flex flex-col gap-6">
      {f.link.sentAt && (
        <StepNote done={f.link.state === "active"}>
          {f.link.state === "expired" ? t("The link has expired.", "Le lien a expiré.") : f.link.openedAt ? t("They opened it.", "Le lien a été ouvert.") : t("Sent. Not opened yet.", "Envoyé. Pas encore ouvert.")}
        </StepNote>
      )}
      {!f.domains.length ? (
        <StepNote>{t("Set its web address first: the link opens there.", "Mettez d'abord son adresse web : le lien s'ouvre là.")}</StepNote>
      ) : (
        <ActionForm action={makeFranchiseLink} onSuccess={(r) => r.data?.link && setLink(r.data.link)} className="[&>p]:text-[16px]">
          <input type="hidden" name="agencyId" value={f.id} />
          <SubmitButton variant={out ? "secondary" : "primary"} className="prod-cta" pendingText={t("Creating…", "Création…")}>
            {out ? t("Make another link", "Refaire un lien") : t("Create the link", "Créer le lien")}
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export function LaunchForm({ f, today }: { f: Franchise; today: string }) {
  const t = useT();
  if (!f.steps.done.account || !f.steps.done.sign) return <StepNote>{t("Once its account is open and its contract signed.", "Dès que son compte est ouvert et son contrat signé.")}</StepNote>;
  return (
    <ActionForm action={launchFranchise} className="flex flex-col gap-7 [&>p]:text-[16px]">
      <input type="hidden" name="agencyId" value={f.id} />
      <Field label={t("Your share counts from", "Votre part compte à partir du")}>
        <Input type="date" name="startsOn" required defaultValue={f.startsOn ?? today} className="h-14 w-[210px]!" />
      </Field>
      <div>
        <SubmitButton className="prod-cta" pendingText={t("Launching…", "Lancement…")}>
          <Rocket size={20} aria-hidden /> {t("Launch the franchise", "Lancer la franchise")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

// Pausing its access, and ending the franchise: each asks once more.
export function PauseForm({ f }: { f: Franchise }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (f.paused)
    return (
      <OneButton action={pauseFranchise} fields={{ agencyId: f.id, pause: "0" }}>
        {t("Give its access back", "Rétablir son accès")}
      </OneButton>
    );
  if (!open)
    return (
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        {t("Pause its access", "Suspendre son accès")}
      </Button>
    );
  return (
    <div className="flex flex-col gap-4 rounded-[22px] bg-danger-soft p-5">
      <p className="text-[17px] text-ink">{t("Nobody gets in any more: its team and its clients. Nothing is deleted.", "Plus personne n'entre : ni son équipe, ni ses clients. Rien n'est supprimé.")}</p>
      <div className="flex flex-wrap items-start gap-2.5">
        <OneButton action={pauseFranchise} fields={{ agencyId: f.id, pause: "1" }} variant="danger">
          {t("Pause now", "Suspendre maintenant")}
        </OneButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("Cancel", "Annuler")}
        </Button>
      </div>
    </div>
  );
}

export function ReopenForm({ f }: { f: Franchise }) {
  const t = useT();
  return (
    <OneButton action={reopenFranchise} fields={{ agencyId: f.id }} variant="secondary">
      {t("Reopen the franchise", "Rouvrir la franchise")}
    </OneButton>
  );
}

export function EndForm({ f }: { f: Franchise }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button type="button" variant="ghost" className="text-danger!" onClick={() => setOpen(true)}>
        {t("End the franchise", "Mettre fin à la franchise")}
      </Button>
    );
  return (
    <ActionForm action={endFranchise} className="flex flex-col gap-4 rounded-[22px] bg-danger-soft p-5 [&>p]:mt-0 [&>p]:text-[16px]">
      <input type="hidden" name="agencyId" value={f.id} />
      <div className="text-[17px] text-ink">{t("It keeps its studio and its clients, under its own name. Take back the clients you gave it first. One last statement comes at the end of the month.", "Elle garde son studio et ses clients, sous son propre nom. Reprenez d'abord les clients que vous lui avez confiés. Un dernier relevé arrive à la fin du mois.")}</div>
      <Field label={t(`To confirm, type ${f.name}`, `Pour confirmer, tapez ${f.name}`)}>
        <Input name="confirm" required autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={BIG} />
      </Field>
      <div className="flex flex-wrap gap-2.5">
        <SubmitButton variant="danger">{t("End the franchise", "Mettre fin à la franchise")}</SubmitButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("Cancel", "Annuler")}
        </Button>
      </div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- handing over clients

// What to send the clients who moved: only their address changes. `stayed`: who couldn't, and why.
function MovedNote({ names, address, stayed }: { names: string; address: string; stayed: string }) {
  const t = useT();
  // The list it takes the place of was longer: it comes into view.
  const show = useCallback((el: HTMLDivElement | null) => el?.scrollIntoView({ block: "center" }), []);
  const message = t(
    `Hello,\n\nYour space has a new address: ${address}\n\nYour email and your password don't change, and everything is still there.`,
    `Bonjour,\n\nVotre espace a une nouvelle adresse : ${address}\n\nVotre courriel et votre mot de passe ne changent pas, et tout y est encore.`,
  );
  return (
    <div ref={show} role="status" className="lg flex flex-col gap-4 rounded-[28px] p-6">
      <StepNote done>{t(`Handed over: ${names}.`, `C'est fait : ${names}.`)}</StepNote>
      {stayed && <p className="text-[16px] text-danger">{stayed}</p>}
      <p className="rounded-[18px] bg-white/[0.06] p-4 text-[16px] whitespace-pre-line text-ink-2">{message}</p>
      <div>
        <CopyButton text={message} label={t("Copy it for the client", "Copier pour le client")} />
      </div>
    </div>
  );
}

// `first`: the client to hand over, already ticked.
export function GiveClients({ f, clients, first }: { f: { id: string; name: string }; clients: { id: string; name: string; open: number; owed: number }[]; first?: string }) {
  const t = useT();
  const desktop = useDesktop();
  // Opened from a client's page: `first` is their id without its dashes, because every window with
  // the id itself in its address closes once they have left.
  const asked = clients.filter((c) => c.id.replaceAll("-", "") === first).map((c) => c.id);
  const [open, setOpen] = useState(asked.length > 0);
  const [picked, setPicked] = useState<string[]>(asked);
  const [moved, setMoved] = useState<{ names: string; address: string; stayed: string } | null>(null);
  const [find, setFind] = useState("");
  const shown = clients.filter((c) => c.name.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-4">
      {moved && <MovedNote {...moved} />}
      {!open ? (
        <div>
          <Button type="button" variant="primary" className="prod-cta" onClick={() => (setMoved(null), setOpen(true))}>
            {t("Hand over clients", "Confier des clients")}
          </Button>
        </div>
      ) : (
        <ActionForm
          action={giveClients}
          onSuccess={(r) => {
            desktop.forget((r.data?.gone ?? "").split(",").filter(Boolean));
            setMoved({ names: r.data?.names ?? "", address: r.data?.address ?? "", stayed: r.message ?? "" });
            setPicked([]);
            setOpen(false);
          }}
          className="lg flex flex-col gap-4 rounded-[30px] p-6 [&>p]:mt-0 [&>p]:text-[16px]"
        >
          <input type="hidden" name="agencyId" value={f.id} />
          <h3 className="crm-h2">{t("Which of your clients?", "Lesquels de vos clients ?")}</h3>
          {clients.length > 8 && <Input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={t("Search", "Rechercher")} aria-label={t("Search", "Rechercher")} className={BIG} />}
          {/* The ones ticked stay in the form even when a search hides them. */}
          {picked.map((id) => (
            <input key={id} type="hidden" name="clients" value={id} />
          ))}
          <ul className="crm-group lg-row max-h-[380px] overflow-y-auto">
            {shown.map((c) => (
              <li key={c.id}>
                <label className="crm-line cursor-pointer">
                  <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                  <span className="crm-line-in">
                    <span className="min-w-0 flex-1 truncate text-[17px] font-medium text-ink">{c.name}</span>
                    {c.owed > 0 && <Badge tone="warning">{t(`${c.owed} unpaid`, c.owed > 1 ? `${c.owed} factures à payer` : "1 facture à payer")}</Badge>}
                    {c.open > 0 && <span className="text-[15px] text-muted">{t(`${c.open} in progress`, `${c.open} en cours`)}</span>}
                  </span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="px-5 py-8 text-center text-[16px] text-muted">{t("No client here.", "Aucun client ici.")}</li>}
          </ul>
          <div className="text-[16px] text-ink-2">{t("Their whole folder moves: videos, brand and sign-ins. Your invoices, contract and leads stay with you.", "Tout leur dossier suit : vidéos, marque et accès. Vos factures, votre contrat et vos leads restent chez vous.")}</div>
          <div className="flex flex-wrap gap-2.5">
            <SubmitButton disabled={!picked.length} pendingText={t("Moving…", "Transfert…")}>
              {t(`Hand over ${picked.length || ""} to ${f.name}`, `Confier ${picked.length || ""} à ${f.name}`)}
            </SubmitButton>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("Cancel", "Annuler")}
            </Button>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
