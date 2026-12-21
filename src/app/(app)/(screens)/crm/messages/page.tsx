import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, MessageSquareText, UserRound } from "lucide-react";
import { Avatar, Card, EmptyState, LinkButton, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { fullName } from "@/lib/crm/types";
import { cellProblem } from "@/lib/crm/texts";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { readCell } from "@/lib/phone/cells";
import { phoneLine } from "@/lib/phone/line";
import { readable } from "@/lib/phone/number";
import { CellCard } from "../cell";
import { CrmShell } from "../shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Texts", "Textos") };
}

const SHOW = [
  { key: "all", label: l("All", "Tous") },
  { key: "unread", label: l("Unread", "Non lus") },
  { key: "mine", label: l("My contacts", "Mes contacts") },
] as const;

// Every conversation by text, the latest first: who wrote last, what they said, and the replies
// nobody has read yet. Each opens the contact, where the seller writes back.
export default async function TextsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [{ viewer, db }, query, t] = await Promise.all([crmViewer(), searchParams, getT()]);
  const show = SHOW.find((s) => s.key === query.show)?.key ?? "all";
  const [line, people, cell, { data: rows }] = await Promise.all([
    phoneLine(viewer.agencyId),
    sellers(db),
    readCell(db, viewer.id),
    db.from("lead_messages").select("id, lead_id, direction, body, media, status, read_at, seller_id, created_at, leads(first_name, last_name, business, owner_id, texts_stopped_at)").order("created_at", { ascending: false }).limit(2000),
  ]);

  // One line per contact: their newest text, and how many of their replies wait.
  type Row = NonNullable<typeof rows>[number];
  const byLead = new Map<string, { last: Row; unread: number }>();
  for (const r of rows ?? []) {
    const seen = byLead.get(r.lead_id);
    const waiting = r.direction === "in" && !r.read_at ? 1 : 0;
    if (seen) seen.unread += waiting;
    else byLead.set(r.lead_id, { last: r, unread: waiting });
  }
  const all = [...byLead.values()];
  const unreadTotal = all.reduce((n, c) => n + (c.unread ? 1 : 0), 0);
  const shown = all.filter((c) => (show === "unread" ? c.unread > 0 : show === "mine" ? !c.last.leads?.owner_id || c.last.leads.owner_id === viewer.id : true)).slice(0, 200);
  const who = (id: string | null) => (id === viewer.id ? t("You", "Vous") : (people.find((p) => p.id === id)?.name.split(/\s+/)[0] ?? t("The studio", "Le studio")));

  return (
    <WindowPage>
      <CrmShell active="texts">
        {!line?.number && !all.length ? (
          <EmptyState title={t("Text your leads from the CRM", "Textez vos leads depuis le CRM")}>
            <p>{t("Texts go from the studio's number, and replies come back here.", "Les textos partent du numéro du studio, et les réponses arrivent ici.")}</p>
            {viewer.role === "admin" ? (
              <LinkButton href="/crm/phone" variant="primary" className="mt-4">
                {t("Set up the phone", "Configurer le téléphone")}
              </LinkButton>
            ) : (
              <p className="mt-2">{t("A studio manager sets up the phone first (CRM › Phone).", "Un gestionnaire du studio configure d'abord le téléphone (CRM › Téléphone).")}</p>
            )}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {line?.number && (
              <CellCard
                cell={cell && { number: readable(cell.number), active: cell.active }}
                // A manager's first guess: the phone the call-backs ring.
                suggested={viewer.role === "admin" && line.forwardTo ? readable(line.forwardTo) : ""}
                problem={cell?.problem ? t(cellProblem(cell.problem)) : null}
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <nav className="inline-flex rounded-full bg-white/[0.07] p-[3px]" aria-label={t("Which conversations", "Quelles conversations")}>
                {SHOW.map((s) => (
                  <Link key={s.key} href={s.key === "all" ? "/crm/messages" : `/crm/messages?show=${s.key}`} aria-current={s.key === show ? "page" : undefined} className={cx("flex h-[28px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium", s.key === show ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
                    {t(s.label)}
                    {s.key === "unread" && unreadTotal > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] leading-[17px] font-semibold text-accent-ink tabular-nums">{unreadTotal}</span>}
                  </Link>
                ))}
              </nav>
              {line?.number && <p className="text-[12.5px] text-muted">{t(`Texts go from ${readable(line.number)}.`, `Les textos partent du ${readable(line.number)}.`)}</p>}
            </div>

            {shown.length ? (
              <Card>
                <ul className="divide-y divide-white/[0.06]">
                  {shown.map(({ last, unread }) => {
                    const lead = last.leads;
                    const name = lead ? fullName(lead) : t("Contact", "Contact");
                    const preview = last.body || (last.media ? t("A picture or a file", "Une photo ou un fichier") : "");
                    return (
                      <li key={last.lead_id}>
                        <Link href={`/crm/contacts/${last.lead_id}#textos`} className="flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-white/[0.04]">
                          {/^[+(\d]/.test(name) ? (
                            // Someone the CRM only knows by their number.
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-white/80 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.24)]" aria-hidden>
                              <UserRound size={17} />
                            </span>
                          ) : (
                            <Avatar name={name} size={36} />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="flex items-baseline gap-2">
                              <span className={cx("truncate text-[14px] text-ink", unread ? "font-semibold" : "font-medium")}>{name}</span>
                              {lead?.business && lead.business !== name && <span className="truncate text-[12.5px] text-muted">{lead.business}</span>}
                            </p>
                            <p className={cx("mt-0.5 truncate text-[13px]", unread ? "text-ink" : "text-ink-2")}>
                              {last.direction === "out" && <span className="text-muted">{who(last.seller_id)}{t(": ", " : ")}</span>}
                              {preview}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-[12px] text-muted">
                              <LocalDate value={last.created_at} preset="short" />
                            </span>
                            {unread > 0 ? (
                              <span className="rounded-full bg-accent px-2 text-[11.5px] leading-[19px] font-semibold text-accent-ink tabular-nums" aria-label={t(`${unread} unread`, `${unread} non lu${unread > 1 ? "s" : ""}`)}>
                                {unread}
                              </span>
                            ) : last.direction === "out" && last.status === "failed" ? (
                              <span className="flex items-center gap-1 text-[11.5px] text-danger">
                                <AlertCircle size={12} aria-hidden /> {t("Not sent", "Non envoyé")}
                              </span>
                            ) : lead?.texts_stopped_at ? (
                              <span className="text-[11.5px] text-warning">{t("No more texts", "Plus de textos")}</span>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ) : (
              <EmptyState title={show === "unread" ? t("Nothing unread.", "Rien de non lu.") : t("No texts yet.", "Aucun texto pour l'instant.")}>
                <p className="inline-flex items-center gap-1.5">
                  <MessageSquareText size={14} aria-hidden /> {t("Open a contact and write to them under Texts.", "Ouvrez un contact et écrivez-lui sous Textos.")}
                </p>
              </EmptyState>
            )}
          </div>
        )}
      </CrmShell>
    </WindowPage>
  );
}
