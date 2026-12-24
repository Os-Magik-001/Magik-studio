import type { Metadata } from "next";
import { formatMoney } from "@/lib/onboarding";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, listContacts, sellers } from "@/lib/crm/data";
import { originOf, type SentForm } from "@/lib/crm/origin";
import { STAGES, fullName } from "@/lib/crm/types";
import { localeOf } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { CrmShell } from "../shell";
import { Board, type Card } from "./board";

export const metadata: Metadata = { title: "Pipeline" };

// The clock, read once per request.
const nowMs = () => Date.now();

// Every deal by where it stands. Drag a card to another column, or use its menu.
export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const { viewer, db } = await crmViewer();
  const [{ who = "mine" }, contacts, people, { data: settings }, t, { data: forms }] = await Promise.all([
    searchParams,
    listContacts(db),
    sellers(db),
    db.from("studio_settings").select("currency").maybeSingle(),
    getT(),
    db.from("meta_leads").select("lead_id, form_name, ad_name, platform, organic").order("created_at", { ascending: false }).limit(3000),
  ]);
  const sent = new Map<string, SentForm>();
  for (const f of forms ?? []) if (!sent.has(f.lead_id)) sent.set(f.lead_id, { ...f, answers: [] });
  const currency = settings?.currency ?? "CAD";
  // Whole amounts read without their cents: "$2,000", "2 000 $". (en-CA in English: "$", not "CA$".)
  const money = (cents: number) => formatMoney(cents, currency, t.lang === "fr" ? localeOf(t.lang) : undefined).replace(/[.,]00(?=\D*$)/, "");
  const now = nowMs();
  const shown = contacts.filter((c) => who === "all" || !c.ownerId || c.ownerId === viewer.id);
  const cards: Card[] = shown.map((c) => ({
    id: c.id,
    name: fullName({ first_name: c.firstName, last_name: c.lastName }),
    business: c.business,
    stage: c.status,
    value: c.valueCents ? money(c.valueCents) : null,
    cents: c.valueCents ?? 0,
    owner: people.find((p) => p.id === c.ownerId)?.name ?? null,
    due: c.followUpAt ? (Date.parse(c.followUpAt) < now ? "overdue" : "set") : null,
    origin: originOf(c, sent.get(c.id) ?? null),
  }));
  const total = (stage: string) => {
    const cents = cards.filter((c) => c.stage === stage).reduce((t, c) => t + c.cents, 0);
    return cents ? money(cents) : null;
  };
  return (
    <WindowPage>
      <CrmShell active="pipeline" fill>
        <Board cards={cards} who={who === "all" ? "all" : "mine"} totals={Object.fromEntries(STAGES.map((s) => [s.id, total(s.id)]))} />
      </CrmShell>
    </WindowPage>
  );
}
