import type { Metadata } from "next";
import { ExternalLink, FileText, Receipt } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { formatMoney } from "@/lib/onboarding";
import { formatCalendarDate } from "@/lib/dates";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { MyCard, PayInvoice } from "@/components/pay/my-card";
import { clientPay, monthlyPrice } from "@/lib/pay/cards";
import { lastCharges } from "@/lib/pay/charges";
import { SMALLEST, whyFailed } from "@/lib/pay/shape";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Documents", "Documents") };
}

// The client's invoices and contract, in Settings.
export default async function DocumentsPage() {
  const viewer = await requireRole("client");
  const t = await getT();
  const supabase = await createClient();
  const [{ data: invoices }, { data: contracts }] = await Promise.all([
    supabase.from("invoices").select("id, number, status, total_cents, currency, issued_on, due_on").neq("status", "void").order("created_at", { ascending: false }),
    supabase.from("contracts").select("id, file_name, status, signed_at, signed_name, signed_outside, storage_path").order("created_at", { ascending: false }),
  ]);
  const pay = viewer.clientId ? await clientPay(viewer.agencyId, viewer.clientId) : null;
  const db = await agencyDb();
  const [monthly, tried, { data: client }] = await Promise.all([
    pay?.card?.monthly ? monthlyPrice(db, pay.card.monthly.cents) : null,
    pay ? lastCharges(viewer.agencyId, pay.link.live, (invoices ?? []).filter((i) => i.status !== "paid").map((i) => i.id)) : null,
    viewer.clientId ? db.from("clients").select("name").eq("id", viewer.clientId).maybeSingle() : { data: null },
  ]);
  // RLS returned only this client's contracts; sign their links.
  const urls = new Map<string, string>();
  for (const c of contracts ?? []) {
    const { data } = await (await agencyDb()).storage.from("contracts").createSignedUrl(c.storage_path, 60 * 60);
    if (data?.signedUrl) urls.set(c.id, data.signedUrl);
  }

  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="documents" title={t("Documents", "Documents")} description={t(`Your invoices and your contract with ${(await getBrand()).short}.`, `Vos factures et votre contrat avec ${(await getBrand()).short}.`)}>
        {pay && <MyCard card={pay.card} name={client?.name ?? ""} currency={monthly?.currency ?? "CAD"} monthly={monthly?.total ?? null} test={!pay.link.live} />}
        <Card>
          <CardHeader title={t("Invoices", "Factures")} />
          {invoices?.length ? (
            <ul className="divide-y divide-white/[0.07]">
              {invoices.map((i) => {
                const last = tried?.get(i.id);
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white/[0.07] text-ink-2">
                      <Receipt size={18} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1 basis-[190px]">
                      <p className="text-[14px] font-medium text-ink">{i.number}</p>
                      <p className="text-[12.5px] text-muted">
                        {formatCalendarDate(i.issued_on, "date", t.lang)}
                        {i.due_on && i.status !== "paid" && ` · ${t("due", "échéance le")} ${formatCalendarDate(i.due_on, "date", t.lang)}`}
                      </p>
                      {last?.status === "failed" && !["key", "refused", "unreachable"].includes(last.problem ?? "") && <p className="text-[13px] text-danger">{t(whyFailed(last.problem))}</p>}
                    </div>
                    <span className="text-[14px] font-semibold text-ink tabular-nums">{formatMoney(i.total_cents, i.currency, t.lang)}</span>
                    {i.status === "paid" ? (
                      <Badge tone="success">{t("Paid", "Payée")}</Badge>
                    ) : last?.busy ? (
                      <Badge tone="accent">{t("Payment under way", "Paiement en cours")}</Badge>
                    ) : (
                      <Badge tone="neutral">{t("To pay", "À payer")}</Badge>
                    )}
                    <a href={`/invoices/${i.id}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
                      {t("Open", "Ouvrir")} <ExternalLink size={13} aria-hidden />
                    </a>
                    {pay && i.status !== "paid" && i.total_cents >= SMALLEST && !last?.busy && <PayInvoice invoiceId={i.id} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title={t("No invoices yet", "Aucune facture pour l'instant")} />
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title={t("Contract", "Contrat")} />
          {contracts?.length ? (
            <ul className="divide-y divide-white/[0.07]">
              {contracts.map((c) => (
                <li key={c.id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#ff453a]/15 text-[#ff6b61]">
                    <FileText size={18} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{c.file_name}</p>
                    <p className="text-[12.5px] text-muted">
                      {c.status === "signed" ? (
                        c.signed_at ? (
                          <LocalDate value={c.signed_at} preset="date" prefix={c.signed_name ? t(`Signed by ${c.signed_name}, `, `Signé par ${c.signed_name}, le `) : t("Signed ", "Signé le ")} />
                        ) : (
                          t("Signed", "Signé")
                        )
                      ) : (
                        t("Waiting for your signature", "En attente de votre signature")
                      )}
                    </p>
                  </div>
                  <Badge tone={c.status === "signed" ? "success" : "warning"}>{c.status === "signed" ? t("Signed", "Signé") : t("To sign", "À signer")}</Badge>
                  {urls.get(c.id) && (
                    <a href={urls.get(c.id)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
                      {t("Open", "Ouvrir")} <ExternalLink size={13} aria-hidden />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title={t("No contract yet", "Aucun contrat pour l'instant")} />
            </div>
          )}
        </Card>
      </SettingsShell>
    </WindowPage>
  );
}
