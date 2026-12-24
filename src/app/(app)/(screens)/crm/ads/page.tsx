import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, CircleCheck, CircleDollarSign, Hourglass, Inbox, LayoutGrid, LifeBuoy, Lightbulb, Megaphone, Sparkles, Timer, TriangleAlert, UserPlus } from "lucide-react";
import { Badge, LinkButton, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { IconChip, NumberTable, Panel, StatTile } from "@/components/analytics/figures";
import { WindowPage } from "@/components/desktop/window-page";
import { appKeys } from "@/lib/analytics/apps";
import { readingNote } from "@/lib/analytics/http";
import { crmViewer } from "@/lib/crm/data";
import { metaBoard } from "@/lib/crm/meta-board";
import { COSTS_NEED, canReadLeads } from "@/lib/crm/meta-leads";
import { stageName } from "@/lib/crm/types";
import { l, type L } from "@/lib/i18n";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { CrmShell } from "../shell";
import { LeadPagesForm, LeadsConnectButton, RefreshLeads } from "./tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Meta ads", "Pubs Meta") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

// What the sign-in came back with (?connect=...).
const OUTCOME: Record<string, { tone: "good" | "warn"; text: L }> = {
  done: { tone: "good", text: l("Connected. The leads of your forms arrive in about a minute.", "Connecté. Les leads de vos formulaires arrivent dans une minute environ.") },
  pick: { tone: "good", text: l("Connected. Tick the Pages whose forms feed the CRM, then Save.", "Connecté. Cochez les Pages dont les formulaires alimentent le CRM, puis Enregistrer.") },
  empty: { tone: "warn", text: l("Facebook gave no Page for this account. Connect again and tick your Pages in Facebook's window.", "Facebook n'a donné aucune Page pour ce compte. Reconnectez-vous et cochez vos Pages dans la fenêtre de Facebook.") },
  cancelled: { tone: "warn", text: l("The connection was cancelled. Nothing changed.", "La connexion a été annulée. Rien n'a changé.") },
  failed: { tone: "warn", text: l("The connection didn't go through. Try again.", "La connexion n'a pas abouti. Réessayez.") },
  refused: { tone: "warn", text: l("Meta refused. Check steps 2 and 3 below, then connect again.", "Meta a refusé. Vérifiez les étapes 2 et 3 ci-dessous, puis reconnectez-vous.") },
  "not-ready": { tone: "warn", text: l("Add the studio's Meta app first (step 1).", "Ajoutez d'abord l'app Meta du studio (étape 1).") },
};

// Every permission of the lead ads use case the CRM asks for.
const PERMISSIONS = ["leads_retrieval", "pages_manage_ads", "ads_read", "ads_management", "pages_show_list", "pages_read_engagement", "business_management"];

const GROUP = {
  fix: { label: l("Do now", "À faire"), tone: "red", icon: <TriangleAlert /> },
  try: { label: l("Try", "À essayer"), tone: "accent", icon: <Lightbulb /> },
  keep: { label: l("Keep doing", "À garder"), tone: "green", icon: <CircleCheck /> },
} as const;
const PLATFORM = { facebook: "Facebook", instagram: "Instagram" } as const;

export default async function MetaAdsPage({ searchParams }: { searchParams: Promise<{ connect?: string; missed?: string }> }) {
  const [{ viewer, db }, t, q, brand] = await Promise.all([crmViewer(), getT(), searchParams, getBrand()]);
  const admin = viewer.role === "admin";
  const now = nowMs();
  const [keys, { data: sources }, { data: connections }, { data: clients }] = await Promise.all([
    appKeys(viewer.agencyId),
    db.from("lead_sources").select("id, connection_id, client_id, name, picture_url, active, synced_at, sync_error").order("name"),
    db.from("analytics_connections").select("id, label, scopes, status, error").eq("provider", "meta").is("client_id", null),
    db.from("clients").select("id, name").order("name").limit(500),
  ]);
  const app = keys.meta;
  const pages = sources ?? [];
  const used = (connections ?? []).filter((c) => pages.some((p) => p.connection_id === c.id));
  const on = pages.filter((p) => p.active);
  const lacksLeads = used.length > 0 && !used.some((c) => canReadLeads(c.scopes));
  const lacksCosts = used.length > 0 && !used.some((c) => c.scopes.includes(COSTS_NEED));
  const ended = used.find((c) => c.status !== "active");
  // "Tick your Pages" no longer applies once one is ticked.
  const outcome = q.connect && !(q.connect === "pick" && pages.some((p) => p.active)) ? OUTCOME[q.connect] : undefined;
  const missed = (q.missed ?? "").split(",");
  const lastRead = on.map((p) => p.synced_at).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const board = on.length ? await metaBoard(db, viewer.id, now, t.lang) : null;
  const money = (value: number | null, currency: string | null) => {
    if (value === null) return "–";
    try {
      return new Intl.NumberFormat(t.lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: currency || "CAD", maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value);
    } catch {
      return value.toFixed(2);
    }
  };
  const wait = (minutes: number | null) => (minutes === null ? "–" : minutes < 60 ? `${Math.round(minutes)} min` : minutes < 2880 ? `${Math.floor(minutes / 60)} h${Math.round(minutes % 60) ? ` ${String(Math.round(minutes % 60)).padStart(2, "0")}` : ""}` : t(`${Math.round(minutes / 1440)} days`, `${Math.round(minutes / 1440)} jours`));
  const pct = (share: number | null) => (share === null ? "–" : `${Math.round(share * 100)}${t.lang === "fr" ? " %" : "%"}`);
  const step = "flex gap-3 text-[16px] leading-relaxed text-ink-2";
  const num = (n: number) => <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-white/[0.1] text-[14px] font-semibold text-ink">{n}</span>;

  return (
    <WindowPage>
      <CrmShell active="ads">
        {outcome && (
          <p role="status" className={cx("mb-5 rounded-[16px] px-4 py-3 text-[15px] leading-relaxed text-ink", outcome.tone === "good" ? "bg-success-soft" : "bg-warning-soft")}>
            {t(outcome.text)}
            {missed.includes("leads") && ` ${t("Facebook didn't give access to the leads: check step 3, then connect again and keep every box ticked.", "Facebook n'a pas donné l'accès aux leads : vérifiez l'étape 3, puis reconnectez-vous en gardant toutes les cases cochées.")}`}
            {!missed.includes("leads") && missed.includes("costs") && ` ${t("The cost of the ads is missing (ads_read): the leads still come.", "Le coût des pubs manque (ads_read) : les leads arrivent quand même.")}`}
          </p>
        )}

        {!pages.length || lacksLeads ? (
          <div className="grid gap-5 @min-[62rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Panel icon={<Megaphone />} tone="blue" title={t("Bring your Meta ad leads into the CRM", "Faites entrer les leads de vos pubs Meta dans le CRM")}>
              <p className="mb-4 text-[16px] text-ink-2">
                {t("Each person who fills in one of your Facebook or Instagram lead forms becomes a contact here, at the top of the call list, and everyone is told.", "Chaque personne qui remplit un de vos formulaires Facebook ou Instagram devient un contact ici, en haut de la liste d'appels, et l'équipe est avertie.")}
              </p>
              {admin ? (
                <ol className="flex flex-col gap-3.5">
                  <li className={step}>
                    {num(1)}
                    <span>
                      {app ? (
                        <>
                          {t("The studio's Meta app is ready", "L'app Meta du studio est prête")} (App ID <span className="font-mono text-ink">{app.id}</span>).{" "}
                          <a href={`https://developers.facebook.com/apps/${app.id}/`} target="_blank" rel="noreferrer" className="font-medium text-accent">
                            {t("Open it in Meta for Developers", "Ouvrez-la dans Meta for Developers")}
                          </a>
                          .
                        </>
                      ) : (
                        <>
                          {t("Add the studio's Meta app first:", "Ajoutez d'abord l'app Meta du studio :")}{" "}
                          <Link href="/analytics/setup?p=meta&for=studio" className="font-medium text-accent">
                            {t("Analytics › Pages › Set up", "Statistiques › Pages › Configurer")}
                          </Link>
                          .
                        </>
                      )}
                    </span>
                  </li>
                  <li className={step}>
                    {num(2)}
                    <span>
                      {t("In the app, open Use cases, press Add use case, pick", "Dans l'app, ouvrez Cas d'utilisation, appuyez sur Ajouter un cas d'utilisation, choisissez")} <span className="font-medium text-ink">“Capture & manage ad leads with Marketing API”</span>{" "}
                      {t("(the one about ad leads), then Add.", "(celui des prospects publicitaires), puis Ajouter.")}
                    </span>
                  </li>
                  <li className={step}>
                    {num(3)}
                    <span>
                      {t("On that use case, press Customize. Each of these must say “Ready for testing”; press “+ Add” on any that doesn't:", "Sur ce cas d'utilisation, appuyez sur Personnaliser. Chacune de ces autorisations doit dire « Prête pour le test » ; appuyez sur « + Ajouter » pour celles qui ne le disent pas :")}
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {PERMISSIONS.map((p) => (
                          <span key={p} className="rounded-[8px] bg-white/[0.07] px-2 py-0.5 font-mono text-[14px] text-ink">
                            {p}
                          </span>
                        ))}
                      </span>
                    </span>
                  </li>
                  <li className={step}>
                    {num(4)}
                    <span>{t("Press the button below. Sign in with the Facebook account that manages the Page and its ad account, and keep every box ticked.", "Appuyez sur le bouton ci-dessous. Connectez-vous avec le compte Facebook qui gère la Page et son compte publicitaire, et gardez toutes les cases cochées.")}</span>
                  </li>
                  <li className={step}>
                    {num(5)}
                    <span>{t("Back here, tick the Pages whose forms feed the CRM, then Save.", "De retour ici, cochez les Pages dont les formulaires alimentent le CRM, puis Enregistrer.")}</span>
                  </li>
                </ol>
              ) : (
                <p className="text-[16px] text-ink-2">{t("The studio's manager connects Meta here. Then the leads show up in your call list.", "Le gestionnaire du studio connecte Meta ici. Les leads arrivent ensuite dans votre liste d'appels.")}</p>
              )}
              {admin && app && (
                <div className="mt-5">
                  <LeadsConnectButton>{pages.length ? t("Connect again for leads", "Reconnecter pour les leads") : t("Connect Facebook for leads", "Connecter Facebook pour les leads")}</LeadsConnectButton>
                </div>
              )}
            </Panel>
            {admin && (
              <Panel icon={<LifeBuoy />} tone="orange" title={t("If no lead comes in", "Si aucun lead n'arrive")}>
                <ul className="flex list-disc flex-col gap-2 pl-4 text-[15px] leading-relaxed text-ink-2">
                  <li>{t("In Meta Business Suite › Settings › Leads access: if it is limited, give access to the person who connects.", "Dans Meta Business Suite › Paramètres › Accès aux prospects : s'il est limité, donnez l'accès à la personne qui se connecte.")}</li>
                  <li>{t("The person who connects needs a role on the Meta app (App roles) while it is in development.", "La personne qui se connecte doit avoir un rôle dans l'app Meta (Rôles de l'app) tant qu'elle est en développement.")}</li>
                  <li>{t("Leads older than 90 days aren't given by Meta.", "Meta ne donne pas les leads de plus de 90 jours.")}</li>
                </ul>
              </Panel>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {(ended || lacksCosts || on.some((p) => p.sync_error)) && (
              <p role="status" className="rounded-[16px] bg-warning-soft px-4 py-3 text-[15px] leading-relaxed text-ink">
                {ended
                  ? t("Facebook's access ended. The studio's manager connects again below.", "L'accès Facebook a pris fin. Le gestionnaire du studio se reconnecte ci-dessous.")
                  : on.find((p) => p.sync_error)
                    ? `${on.find((p) => p.sync_error)!.name}${t(":", " :")} ${readingNote(on.find((p) => p.sync_error)!.sync_error, t.lang)}`
                    : t("The cost of the ads is missing: connect again and accept every permission (ads_read). The leads still come.", "Le coût des pubs manque : reconnectez-vous et acceptez toutes les autorisations (ads_read). Les leads arrivent quand même.")}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px] text-muted">
                {on.length
                  ? t(`${on.length === 1 ? on[0].name : `${on.length} Pages`} · read every 2 minutes while ${brand.product} is open, every 15 otherwise`, `${on.length === 1 ? on[0].name : `${on.length} Pages`} · lues toutes les 2 minutes quand ${brand.product} est ouvert, toutes les 15 sinon`)
                  : t("No Page ticked yet.", "Aucune Page cochée pour l'instant.")}
                {lastRead && (
                  <>
                    {" · "}
                    {t("last read", "dernière lecture")} <LocalDate value={lastRead} preset="time" />
                  </>
                )}
              </p>
              {on.length > 0 && <RefreshLeads />}
            </div>

            {board && (
              <>
                <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-4">
                  <StatTile icon={<Inbox />} tone="blue" label={t("Leads in 7 days", "Leads en 7 jours")} value={String(board.stats.week)} hint={t(`${board.stats.month} in 30 days`, `${board.stats.month} en 30 jours`)} />
                  <StatTile icon={<Hourglass />} tone="orange" label={t("Waiting for a call", "En attente d'appel")} value={String(board.stats.waiting)} hint={board.stats.oldestWait !== null ? t(`oldest: ${wait(board.stats.oldestWait)}`, `le plus ancien : ${wait(board.stats.oldestWait)}`) : undefined} />
                  <StatTile icon={<Timer />} tone="violet" label={t("Time to first call", "Délai du premier appel")} value={wait(board.stats.firstCall)} hint={board.stats.within5 !== null ? t(`${pct(board.stats.within5)} within 5 min`, `${pct(board.stats.within5)} en moins de 5 min`) : t("after a few calls", "après quelques appels")} />
                  {board.stats.perLead !== null ? (
                    <StatTile icon={<CircleDollarSign />} tone="yellow" label={t("Cost per lead", "Coût par lead")} value={money(board.stats.perLead, board.stats.currency)} hint={board.stats.perMeeting !== null ? t(`${money(board.stats.perMeeting, board.stats.currency)} per meeting`, `${money(board.stats.perMeeting, board.stats.currency)} par rendez-vous`) : t(`${money(board.stats.spend, board.stats.currency)} in 30 days`, `${money(board.stats.spend, board.stats.currency)} en 30 jours`)} />
                  ) : (
                    <StatTile icon={<CalendarCheck />} tone="aqua" label={t("Meetings booked", "Rendez-vous fixés")} value={pct(board.stats.booked)} hint={board.stats.reached !== null ? t(`${pct(board.stats.reached)} reached`, `${pct(board.stats.reached)} joints`) : undefined} />
                  )}
                </div>

                <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                  <Panel icon={<Sparkles />} tone="accent" title={t("What to do", "Quoi faire")}>
                    {board.tips.length ? (
                      <ol className="flex flex-col gap-2.5">
                        {board.tips.slice(0, 6).map((tip) => (
                          <li key={tip.id} className="lg-row flex gap-3 rounded-[18px] p-3.5">
                            <IconChip icon={GROUP[tip.group].icon} tone={GROUP[tip.group].tone} size={30} />
                            <div className="flex min-w-0 flex-col gap-1">
                              <span className="text-[13px] font-semibold tracking-[0.06em] text-ink-2 uppercase">{t(GROUP[tip.group].label)}</span>
                              <p className="text-[16px] leading-snug font-semibold text-ink">{tip.title}</p>
                              <p className="text-[15px] leading-relaxed text-ink-2">{tip.action}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="py-6 text-[15px] text-muted">{board.stats.month ? t("Nothing to fix: every lead is followed up.", "Rien à corriger : chaque lead est suivi.") : t("Tips come with your first leads.", "Les conseils arrivent avec vos premiers leads.")}</p>
                    )}
                  </Panel>

                  <Panel icon={<UserPlus />} tone="aqua" title={t("Newest leads", "Derniers leads")}>
                    {board.recent.length ? (
                      <ul className="flex flex-col divide-y divide-white/[0.06]">
                        {board.recent.slice(0, 12).map((r) => (
                          <li key={r.id}>
                            <Link href={`/crm/contacts/${r.leadId}`} className="flex items-center gap-3 py-2.5 text-[16px]">
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-ink">
                                  {r.name}
                                  {r.again && <span className="ml-1.5 text-[14px] font-normal text-muted">· {t("again", "à nouveau")}</span>}
                                </span>
                                <span className="block truncate text-[14px] text-muted">{[r.platform ? PLATFORM[r.platform] : null, r.ad ?? r.form].filter(Boolean).join(" · ")}</span>
                              </span>
                              <span className="shrink-0 text-right text-[14px]">
                                <span className="block text-muted">
                                  <LocalDate value={r.at} preset="short" />
                                </span>
                                {r.firstCall !== null ? (
                                  <span className="block text-ink-2">{t(`called after ${wait(r.firstCall)}`, `appelé après ${wait(r.firstCall)}`)}</span>
                                ) : r.status === "new" ? (
                                  <span className="block font-medium text-danger">{t("not called", "pas appelé")}</span>
                                ) : (
                                  <span className="block text-ink-2">{t(stageName(r.status))}</span>
                                )}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="py-6 text-[15px] text-muted">{t("No lead in the last 30 days. New ones show up here and in Call.", "Aucun lead depuis 30 jours. Les nouveaux s'affichent ici et dans Appeler.")}</p>
                    )}
                    <Link href="/crm" className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[16px] font-medium text-ink hover:bg-white/[0.13]">
                      {t("Call them", "Les appeler")} <ArrowRight size={14} aria-hidden />
                    </Link>
                  </Panel>
                </div>

                {board.ads.length > 0 && (
                  <Panel icon={<Megaphone />} tone="pink" title={t("Your ads, last 30 days", "Vos pubs, 30 derniers jours")} note={t("Leads and meetings come from the CRM; what an ad spent comes from Meta.", "Les leads et rendez-vous viennent du CRM ; ce qu'une pub a dépensé vient de Meta.")}>
                    <NumberTable
                      head={[{ label: t("Ad", "Pub") }, { label: t("Leads", "Leads") }, { label: t("Reached", "Joints") }, { label: t("Meetings", "Rendez-vous") }, { label: t("Won", "Gagnés") }, { label: t("Spent", "Dépensé") }, { label: t("Per lead", "Par lead") }, { label: t("Per meeting", "Par rendez-vous") }]}
                      rows={board.ads.slice(0, 30).map((a) => ({
                        key: a.adId,
                        cells: [a.campaign ? `${a.name} · ${a.campaign}` : a.name, String(a.leads), String(a.reached), String(a.booked), String(a.won), money(a.spend, a.currency), money(a.perLead, a.currency), money(a.perMeeting, a.currency)],
                        mark: a.running === false ? <Badge tone="neutral">{t("Stopped", "Arrêtée")}</Badge> : undefined,
                      }))}
                    />
                  </Panel>
                )}
              </>
            )}

            {admin && (
              <Panel icon={<LayoutGrid />} tone="violet" title={t("Pages that feed the CRM", "Pages qui alimentent le CRM")} note={t("Their lead forms' new leads come in here.", "Les nouveaux leads de leurs formulaires arrivent ici.")}>
                <LeadPagesForm pages={pages.map((p) => ({ id: p.id, name: p.name, picture: p.picture_url, active: p.active, client: p.client_id, error: readingNote(p.sync_error, t.lang) }))} clients={clients ?? []} />
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-4">
                  <LeadsConnectButton variant="secondary">{t("Connect again", "Reconnecter")}</LeadsConnectButton>
                  <span className="text-[14px] text-muted">{used.map((c) => c.label).join(", ")}</span>
                </div>
              </Panel>
            )}
            {!admin && !on.length && <LinkButton href="/crm">{t("Back to Today", "Retour à Aujourd'hui")}</LinkButton>}
          </div>
        )}
      </CrmShell>
    </WindowPage>
  );
}
