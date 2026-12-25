import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { Columns } from "@/components/analytics/charts";
import { TONE } from "@/lib/analytics/tones";
import { WindowPage } from "@/components/desktop/window-page";
import { ActivityList, PeopleList } from "@/components/franchise/activity";
import { Figure, FranchiseMark, Statements, StatusBadge } from "@/components/franchise/kit";
import { StepNote, StepStage } from "@/components/franchise/steps";
import { LocalDate } from "@/components/local-date";
import { formatCalendarDate } from "@/lib/dates";
import { contractLink, loadActivity, loadClients, loadFranchise, loadPeople, ownClients, requireOwner, type Franchise } from "@/lib/franchise/data";
import { sayMoney, sayShare } from "@/lib/franchise/share";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { studioDay } from "@/lib/pay/shape";
import { monthTitle } from "@/lib/report/month";
import { AddressForm, ContractForm, EndForm, FileForm, GiveClients, LaunchForm, LinkForm, LookForm, PauseForm, ReopenForm, ShareForm } from "../forms";
import { ALL_FRANCHISES, FranchiseShell } from "../shell";
import { FranchiseClients } from "./clients";
import { FranchiseRoom } from "./room";

export async function generateMetadata({ params }: { params: Promise<{ agencyId: string }> }): Promise<Metadata> {
  await requireOwner();
  const t = await getT();
  return { title: (await loadFranchise((await params).agencyId))?.name ?? t("Franchise", "Franchise") };
}

// One franchise, for the first studio's owner: its onboarding step by step, then, once it is
// launched, what happens there and what it owes.
// `give`: the client their page sent here to be handed over.
export default async function FranchisePage({ params, searchParams }: { params: Promise<{ agencyId: string }>; searchParams: Promise<{ give?: string }> }) {
  const viewer = await requireOwner();
  const [t, { agencyId }, { give }] = await Promise.all([getT(), params, searchParams]);
  const f = await loadFranchise(agencyId);
  if (!f) notFound();
  const url = await contractLink(f);
  const shell = {
    title: f.name,
    back: ALL_FRANCHISES,
    lead: <FranchiseMark name={f.name} logo={f.logo} size={52} />,
    badge: <StatusBadge f={{ ...f, ready: f.steps.ready }} />,
  };
  if (f.status === "setup")
    return (
      <WindowPage>
        <AutoRefresh seconds={20} />
        <FranchiseShell {...shell}>
          <div className="crm-body">
            <StepStage done={f.steps.done} next={f.steps.next} bodies={setupBodies(f, url, t)} last={{ label: t("The launch", "Le lancement"), hint: t(`${f.steps.count} steps of ${f.steps.total} done`, `${f.steps.count} étapes sur ${f.steps.total} faites`), body: <LaunchForm f={f} today={studioDay()} /> }} />
          </div>
        </FranchiseShell>
      </WindowPage>
    );

  const [events, people, clients, mine] = await Promise.all([loadActivity(f.id), loadPeople(f.id), loadClients(f.id, f.currency), f.status === "active" ? ownClients(viewer.agencyId) : []]);
  const money = (c: number) => sayMoney(c, f.currency, t.lang);
  const [before, now] = f.months.slice(-2);
  const owed = f.statements.filter((s) => s.state !== "paid" && s.total > 0).reduce((n, s) => n + s.total, 0);
  const pane = "lg rounded-[30px] p-6";
  const word = (m: string) => new Intl.DateTimeFormat(t.lang === "fr" ? "fr-CA" : "en-CA", { month: "short", timeZone: "UTC" }).format(new Date(`${m}T00:00:00Z`));
  return (
    <WindowPage>
      <AutoRefresh seconds={60} />
      <FranchiseShell {...shell}>
        <FranchiseRoom
          first={give ? "clients" : "home"}
          waiting={f.statements.filter((s) => s.state === "sent" || s.state === "late").length}
          home={
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-2 gap-4 @min-[60rem]:grid-cols-4">
                <Figure label={t("Paid this month", "Encaissé ce mois-ci")} value={money(now.cents)} note={t(`${money(before.cents)} last month`, `${money(before.cents)} le mois dernier`)} />
                <Figure strong label={t(`Your ${sayShare(f.share, "en")}`, `Vos ${sayShare(f.share, "fr")}`)} value={money(f.running)} note={owed ? t(`${money(owed)} to receive`, `${money(owed)} à recevoir`) : t("Running this month", "En cours ce mois-ci")} />
                <Figure label={t("Clients", "Clients")} value={String(f.clients)} note={f.given ? t(`${f.given} given by you`, `dont ${f.given} ${f.given > 1 ? "confiés" : "confié"} par vous`) : null} />
                <Figure label={t("Videos in progress", "Vidéos en cours")} value={String(f.videosOpen)} note={t(`${f.videosOut} delivered this month`, `${f.videosOut} ${f.videosOut > 1 ? "livrées" : "livrée"} ce mois-ci`)} />
              </div>
              <section className={pane}>
                <h2 className="crm-h2 mb-4">{t("What its clients paid", "Ce que ses clients ont payé")}</h2>
                <Columns labels={f.months.map((m) => word(m.month))} values={f.months.map((m) => Math.round(m.cents / 100))} color={TONE.green} unit="money" height={200} describe={f.months.map((m) => `${monthTitle(m.month.slice(0, 7), t.lang)} : ${money(m.cents)}`).join(", ")} />
              </section>
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[60rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("What's happening", "Ce qui s'y passe")}</h2>
                  <ActivityList events={events} />
                </section>
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("Its team", "Son équipe")}</h2>
                  <PeopleList people={people} />
                </section>
              </div>
            </div>
          }
          clients={
            <div className="flex flex-col gap-5">
              {f.status === "active" && <GiveClients f={{ id: f.id, name: f.name }} clients={mine} first={give} />}
              <FranchiseClients rows={clients} currency={f.currency} />
            </div>
          }
          money={
            <div className="flex flex-col gap-5">
              {f.status === "active" && (
                <div className={`${pane} flex flex-wrap items-center justify-between gap-4`}>
                  <div>
                    <p className="text-[19px] font-semibold text-ink first-letter:uppercase">{monthTitle(now.month.slice(0, 7), t.lang)}</p>
                    <p className="text-[16px] text-muted">{t("Running. Its statement comes on the 1st.", "En cours. Son relevé arrive le 1er.")}</p>
                  </div>
                  <p className="font-display text-[32px] font-semibold tracking-[-0.03em] text-accent tabular-nums">{money(f.running)}</p>
                </div>
              )}
              <Statements side="house" rows={f.statements} empty={t("The first statement comes at the end of the month.", "Le premier relevé arrive à la fin du mois.")} />
            </div>
          }
          settings={
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[60rem]:grid-cols-2">
              <section className={pane}>
                <h2 className="crm-h2 mb-5">{t("The file", "Le dossier")}</h2>
                <FileForm f={f} />
              </section>
              <div className="flex flex-col gap-5">
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("Your share", "Votre part")}</h2>
                  <ShareForm f={f} />
                </section>
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("Its look", "Son image")}</h2>
                  <LookForm f={f} />
                </section>
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("The web address", "L'adresse web")}</h2>
                  <AddressForm f={f} />
                </section>
                <section className={pane}>
                  <h2 className="crm-h2 mb-5">{t("The contract", "Le contrat")}</h2>
                  <ContractForm f={f} url={url} />
                </section>
                <section className={`${pane} flex flex-col items-start gap-4`}>
                  <h2 className="crm-h2">{t("Its access", "Son accès")}</h2>
                  <PauseForm f={f} />
                  {f.status === "active" ? (
                    <EndForm f={f} />
                  ) : (
                    f.endedOn && (
                      <>
                        <p className="text-[16px] text-muted">
                          {t("Ended on ", "Terminée le ")}
                          {formatCalendarDate(f.endedOn, "dayMonth", t.lang)}
                        </p>
                        {f.endedOn.slice(0, 7) === now.month.slice(0, 7) && <ReopenForm f={f} />}
                      </>
                    )
                  )}
                </section>
              </div>
            </div>
          }
        />
      </FranchiseShell>
    </WindowPage>
  );
}

// The owner's steps are forms; the franchise's own say where it is.
function setupBodies(f: Franchise, url: string | null, t: T) {
  const wait = t("The franchise does it in its own space.", "La franchise s'en occupe dans son espace.");
  const its = (key: keyof typeof f.steps.done, done: React.ReactNode) => <StepNote done={f.steps.done[key]}>{f.steps.done[key] ? done : wait}</StepNote>;
  return {
    file: (
      <div className="flex flex-col gap-10">
        <FileForm f={f} />
        <ShareForm f={f} />
        <LookForm f={f} />
      </div>
    ),
    contract: <ContractForm f={f} url={url} />,
    address: <AddressForm f={f} />,
    link: <LinkForm f={f} />,
    account: f.steps.done.account ? its("account", t("Its account is open.", "Son compte est ouvert.")) : <StepNote>{t("It opens its account with your link.", "Elle ouvre son compte avec votre lien.")}</StepNote>,
    sign: f.steps.done.sign
      ? its(
          "sign",
          <>
            {f.contract?.signedName ? t(`Signed by ${f.contract.signedName}`, `Signé par ${f.contract.signedName}`) : t("Signed on paper", "Signé sur papier")}
            {f.signedAt && <LocalDate value={f.signedAt} preset="short" prefix=", " />}
          </>,
        )
      : f.contract
        ? its("sign", null)
        : <StepNote>{t("Add the contract first.", "Ajoutez d'abord le contrat.")}</StepNote>,
    business: its("business", t("Its invoices are ready.", "Ses factures sont prêtes.")),
    packs: its("packs", t(`${f.facts.packs} packs on sale.`, `${f.facts.packs} ${f.facts.packs > 1 ? "forfaits" : "forfait"} en vente.`)),
    payments: its("payments", f.facts.payments ? t("Its card payments are on.", "Ses paiements par carte sont actifs.") : t("Put off: it will turn them on later.", "Reporté : elle les activera plus tard.")),
    team: its("team", f.facts.people > 1 ? t(`${f.facts.people} people.`, `${f.facts.people} personnes.`) : t("On its own for now.", "Seule pour l'instant.")),
  };
}
