import "server-only";
import { formatMoney } from "@/lib/onboarding";
import { longDay } from "@/lib/pay/cards";
import { studioDay } from "@/lib/pay/shape";
import { monthsToClose, ofMonth } from "@/lib/franchise/share";
import { tellFranchise, tellHouse } from "@/lib/franchise/tell";
import { createPlatformClient } from "@/lib/supabase/admin";

// Each month that ends makes a statement for each franchise: what its clients paid, and the first
// studio's share. The database does the sums and never makes the same one twice, so this can run
// as often as wanted: every day by the timer, and when a franchise is launched.
export async function closeMonths(only?: string, now = new Date()): Promise<number> {
  const db = createPlatformClient();
  const today = studioDay(now);
  let ask = db.from("franchises").select("agency_id, starts_on, agencies!franchises_agency_id_fkey(name), franchise_statements(month)").neq("status", "setup").not("starts_on", "is", null).order("month", { referencedTable: "franchise_statements", ascending: false }).limit(1, { referencedTable: "franchise_statements" });
  if (only) ask = ask.eq("agency_id", only);
  const { data, error } = await ask;
  if (error) throw new Error(error.message);
  let made = 0;
  for (const f of data ?? []) {
    for (const month of monthsToClose(f.starts_on, f.franchise_statements[0]?.month ?? null, today)) {
      const { data: statements, error: failed } = await db.rpc("close_franchise_month", { p_agency: f.agency_id, p_month: month });
      if (failed) {
        console.error("[franchise] month not closed", f.agency_id, month, failed.message);
        break;
      }
      for (const s of statements ?? []) {
        made++;
        const name = f.agencies?.name ?? "";
        const money = (fr: boolean) => formatMoney(Number(s.total_cents), s.currency, fr ? "fr" : "en");
        await tellFranchise(f.agency_id, "franchise_statement", (fr) => ({
          title: fr ? `Votre relevé ${ofMonth(month, "fr")} est prêt` : `Your statement ${ofMonth(month, "en")} is ready`,
          body: fr ? `${money(fr)} à payer d'ici le ${longDay(s.due_on, "fr")}.` : `${money(fr)} to pay by ${longDay(s.due_on, "en")}.`,
        }));
        await tellHouse("franchises_statement", (fr) => ({
          title: fr ? `${name} : relevé ${ofMonth(month, "fr")}` : `${name}: statement ${ofMonth(month, "en")}`,
          body: fr ? `${money(fr)} à recevoir.` : `${money(fr)} to receive.`,
        }));
      }
    }
  }
  return made;
}

// The day after a statement was due, its franchise is reminded once.
export async function remindLate(now = new Date()) {
  const db = createPlatformClient();
  const yesterday = new Date(Date.parse(`${studioDay(now)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const { data } = await db.from("franchise_statements").select("agency_id, month, total_cents, currency").eq("due_on", yesterday).is("paid_at", null).is("sent_at", null);
  for (const s of data ?? [])
    await tellFranchise(s.agency_id, "franchise_late", (fr) => ({
      title: fr ? `Votre relevé ${ofMonth(s.month, "fr")} est en retard` : `Your statement ${ofMonth(s.month, "en")} is late`,
      body: fr ? `${formatMoney(Number(s.total_cents), s.currency, "fr")} à payer.` : `${formatMoney(Number(s.total_cents), s.currency, "en")} to pay.`,
    }));
}
