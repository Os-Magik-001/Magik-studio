import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, Mail, Phone } from "lucide-react";
import { Columns } from "@/components/analytics/charts";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { Figure, FranchiseMark, Statements, StatusBadge } from "@/components/franchise/kit";
import { StepNote, StepStage } from "@/components/franchise/steps";
import { LocalDate } from "@/components/local-date";
import { Avatar, buttonClass, cx } from "@/components/ui";
import { TONE } from "@/lib/analytics/tones";
import { contractLink, house, loadClients, loadFranchise, requireFranchise } from "@/lib/franchise/data";
import { sayMoney, sayShare } from "@/lib/franchise/share";
import { nextFor, STEPS, type StepKey } from "@/lib/franchise/steps";
import { getT } from "@/lib/i18n-server";
import { readTaxes } from "@/lib/invoices";
import { monthTitle } from "@/lib/report/month";
import { agencyDb } from "@/lib/supabase/agency";
import { StudioSettingsForm } from "../onboarding/forms";
import { FranchiseShell } from "../franchises/shell";
import { AskLaunch, LaterButton, SignForm } from "./sign";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("My franchise", "Ma franchise") };
}

// A franchise's own page, for its managers: its onboarding, one step at a time, then its month,
// the first studio's share and the clients it was given.
export default async function MyFranchisePage() {
  const { viewer, agency } = await requireFranchise();
  const [t, f, first] = await Promise.all([getT(), loadFranchise(agency.id), house()]);
  if (!f) return null;
  const url = await contractLink(f);
  const done = f.steps.done;
  const cta = cx(buttonClass("primary"), "prod-cta");
  const go = (key: StepKey, href: string, label: string, said: string, later?: "payments" | "team") => {
    const off = later && done[key] && !(later === "payments" ? f.facts.payments : f.facts.people > 1);
    return (
      <div className="flex flex-col gap-7">
        {done[key] && <StepNote done={!off}>{off ? t("Put off for now.", "Reporté pour l'instant.") : said}</StepNote>}
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href} className={done[key] && !off ? cx(buttonClass("secondary"), "prod-cta") : cta}>
            {done[key] && !off ? t("See or change", "Voir ou modifier") : label} <ArrowRight size={19} aria-hidden />
          </Link>
          {later && !done[key] && <LaterButton step={later} />}
        </div>
      </div>
    );
  };
  const contact = (
    <div className="flex flex-wrap gap-2.5">
      {first.phone && (
        <a href={`tel:${first.phone.replace(/[^\d+]/g, "")}`} className={buttonClass("secondary")}>
          <Phone size={17} aria-hidden /> {t("Call Magik", "Appeler Magik")}
        </a>
      )}
      {first.email && (
        <a href={`mailto:${first.email}`} className={buttonClass("secondary")}>
          <Mail size={17} aria-hidden /> {t("Write to Magik", "Écrire à Magik")}
        </a>
      )}
    </div>
  );

  if (f.status === "setup") {
    const mine = nextFor(f.facts, "franchise");
    const { data: settings } = await (await agencyDb()).from("studio_settings").select("*").maybeSingle();
    const count = STEPS.filter((s) => s.lane === "franchise" && done[s.key]).length;
    const total = STEPS.filter((s) => s.lane === "franchise").length;
    return (
      <WindowPage>
        <AutoRefresh seconds={30} />
        <FranchiseShell title={t("Welcome to Magik.", "Bienvenue chez Magik.")}>
          <div className="crm-body">
            <StepStage
              lane="franchise"
              done={done}
              next={mine}
              bodies={{
                account: <StepNote done>{t("Your account is open.", "Votre compte est ouvert.")}</StepNote>,
                sign: done.sign ? (
                  <StepNote done>
                    {t("Signed", "Signé")}
                    {f.signedAt && <LocalDate value={f.signedAt} preset="short" prefix={t(" on ", " le ")} />}.
                  </StepNote>
                ) : f.contract && url ? (
                  <SignForm url={url} path={f.contract.path} name={viewer.fullName ?? ""} />
                ) : (
                  <StepNote>{t("Magik is preparing your contract. You can go on with the next step.", "Magik prépare votre contrat. Vous pouvez passer à l'étape suivante.")}</StepNote>
                ),
                business: settings && (
                  <div className="flex flex-col gap-7">
                    {done.business && <StepNote done>{t("Your invoices are ready.", "Vos factures sont prêtes.")}</StepNote>}
                    <StudioSettingsForm settings={{ ...settings, taxes: readTaxes(settings.taxes) }} />
                  </div>
                ),
                packs: go("packs", "/onboarding/packs", t("See my packs", "Voir mes forfaits"), t(`${f.facts.packs} packs on sale.`, `${f.facts.packs} ${f.facts.packs > 1 ? "forfaits" : "forfait"} en vente.`)),
                payments: go("payments", "/onboarding/payments", t("Turn on payments", "Activer les paiements"), t("Your clients can pay by card.", "Vos clients peuvent payer par carte."), "payments"),
                team: go("team", "/team", t("Invite my team", "Inviter mon équipe"), t(`${f.facts.people} people.`, `${f.facts.people} personnes.`), "team"),
              }}
              last={{
                label: t("The launch", "Le lancement"),
                hint: mine ? t(`${count} steps of ${total} done`, `${count} étapes sur ${total} faites`) : t("Everything is done on your side", "Tout est fait de votre côté"),
                body: mine ? (
                  <StepNote>{t("Magik launches your franchise once your steps are done.", "Magik lance votre franchise dès que vos étapes sont faites.")}</StepNote>
                ) : (
                  <div className="flex flex-col gap-7">
                    <StepNote done>{t("Magik does the last check and launches your franchise.", "Magik fait la dernière vérification et lance votre franchise.")}</StepNote>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <AskLaunch />
                      {contact}
                    </div>
                  </div>
                ),
              }}
            />
          </div>
        </FranchiseShell>
      </WindowPage>
    );
  }

  const clients = (await loadClients(f.id, f.currency)).filter((c) => c.given);
  const money = (c: number) => sayMoney(c, f.currency, t.lang);
  const now = f.months.at(-1)!;
  const open = f.statements.filter((s) => (s.state === "due" || s.state === "late") && s.total > 0);
  const word = (m: string) => new Intl.DateTimeFormat(t.lang === "fr" ? "fr-CA" : "en-CA", { month: "short", timeZone: "UTC" }).format(new Date(`${m}T00:00:00Z`));
  const pane = "lg rounded-[30px] p-6";
  return (
    <WindowPage>
      <AutoRefresh seconds={60} />
      <FranchiseShell title={f.under ? `Magik ${f.name}` : f.name} lead={<FranchiseMark name={f.name} logo={f.logo} size={52} />} badge={f.status === "ended" ? <StatusBadge f={f} /> : undefined} action={<span className="hidden @min-[44rem]:block">{contact}</span>}>
        <div className="crm-body gap-6">
          <div className="grid grid-cols-2 gap-4 @min-[60rem]:grid-cols-3">
            <Figure label={t("Paid this month", "Encaissé ce mois-ci")} value={money(now.cents)} note={t("By your clients, before taxes", "Par vos clients, avant taxes")} />
            <Figure label={t(`Magik's share, ${sayShare(f.share, "en")}`, `Part de Magik, ${sayShare(f.share, "fr")}`)} value={money(f.running)} note={t("On its statement, the 1st", "Sur le relevé du 1er")} />
            <Figure strong={open.length > 0} label={t("To pay now", "À payer maintenant")} value={money(open.reduce((n, s) => n + s.total, 0))} note={open.length ? null : t("You're up to date", "Vous êtes à jour")} />
          </div>
          <section>
            <h2 className="crm-h2 mb-3 px-1">{t("Statements", "Relevés")}</h2>
            <Statements side="franchise" rows={f.statements} empty={t("Your first statement comes on the 1st.", "Votre premier relevé arrive le 1er.")} />
            {open.length > 0 && first.payment_instructions && <p className="mt-3 px-2 text-[16px] whitespace-pre-line text-muted">{first.payment_instructions}</p>}
          </section>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[60rem]:grid-cols-2">
            <section className={pane}>
              <h2 className="crm-h2 mb-4">{t("What your clients paid", "Ce que vos clients ont payé")}</h2>
              <Columns labels={f.months.map((m) => word(m.month))} values={f.months.map((m) => Math.round(m.cents / 100))} color={TONE.green} unit="money" height={190} describe={f.months.map((m) => `${monthTitle(m.month.slice(0, 7), t.lang)} : ${money(m.cents)}`).join(", ")} />
            </section>
            <section className={pane}>
              <h2 className="crm-h2 mb-4">{t("Clients Magik gave you", "Clients confiés par Magik")}</h2>
              {clients.length ? (
                <ul className="flex flex-col gap-1.5">
                  {clients.map((c) => (
                    <li key={c.id}>
                      <Link href={`/clients/${c.id}`} className="flex items-center gap-3.5 rounded-[18px] p-2 transition-colors hover:bg-white/[0.06]">
                        <Avatar name={c.name} size={42} />
                        <span className="min-w-0 flex-1 truncate text-[17px] font-medium text-ink">{c.name}</span>
                        <span className="text-[15px] text-muted">{t(`${c.open} in progress`, `${c.open} en cours`)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-center text-[16px] text-muted">{t("None yet.", "Aucun pour l'instant.")}</p>
              )}
            </section>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {url && (
              <a href={url} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
                <ExternalLink size={17} aria-hidden /> {t("My contract", "Mon contrat")}
              </a>
            )}
            <span className="@min-[44rem]:hidden">{contact}</span>
          </div>
        </div>
      </FranchiseShell>
    </WindowPage>
  );
}
