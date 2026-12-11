import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { REACHED, fullName, outcomeName, type Outcome } from "@/lib/crm/types";
import { CrmShell } from "../shell";

export const metadata: Metadata = { title: "Calls" };

// The clock, read once per request.
const nowMs = () => Date.now();

const TONE: Record<string, "success" | "warning" | "neutral" | "danger"> = { booked: "success", talked: "success", call_back: "warning", not_interested: "neutral", no_answer: "neutral", voicemail: "neutral", wrong_number: "danger" };
const minutes = (seconds: number) => (seconds >= 3600 ? `${(seconds / 3600).toFixed(1)} h` : `${Math.round(seconds / 60)} min`);

// Every call that was made, and the week's numbers for each seller.
export default async function CallsPage() {
  const { db } = await crmViewer();
  const now = nowMs();
  const week = new Date(now - 7 * 86_400_000).toISOString();
  const [people, { data: calls }] = await Promise.all([
    sellers(db),
    db.from("lead_calls").select("id, outcome, seconds, notes, called_at, seller_id, lead_id, leads(first_name, last_name, business)").gte("called_at", new Date(now - 30 * 86_400_000).toISOString()).order("called_at", { ascending: false }).limit(600),
  ]);
  const recent = (calls ?? []).filter((c) => c.called_at >= week);
  const board = people
    .map((p) => {
      const own = recent.filter((c) => c.seller_id === p.id);
      return { ...p, calls: own.length, reached: own.filter((c) => REACHED.includes(c.outcome as Outcome)).length, booked: own.filter((c) => c.outcome === "booked").length, seconds: own.reduce((t, c) => t + c.seconds, 0) };
    })
    .filter((p) => p.calls > 0 || p.role === "seller")
    .sort((a, b) => b.calls - a.calls);

  return (
    <WindowPage>
      <CrmShell active="calls">
        <Card className="mb-6">
          <CardHeader title="This week" description="The last 7 days, by person." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13.5px]">
              <thead className="text-[12px] text-muted">
                <tr className="border-b border-white/[0.07]">
                  {["", "Calls", "Reached", "Meetings booked", "Talk time"].map((h, i) => (
                    <th key={h || "who"} scope="col" className={`px-5 py-2.5 font-medium ${i ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.map((p) => (
                  <tr key={p.id} className="border-b border-white/[0.045] last:border-0">
                    <th scope="row" className="px-5 py-2.5 font-medium text-ink">
                      {p.name}
                    </th>
                    <td className="px-5 py-2.5 text-right text-ink tabular-nums">{p.calls}</td>
                    <td className="px-5 py-2.5 text-right text-ink-2 tabular-nums">{p.reached}</td>
                    <td className="px-5 py-2.5 text-right text-ink-2 tabular-nums">{p.booked}</td>
                    <td className="px-5 py-2.5 text-right text-ink-2 tabular-nums">{p.seconds ? minutes(p.seconds) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <h2 className="mb-3 text-[17px] font-semibold text-ink">Call log</h2>
        {!(calls ?? []).length ? (
          <EmptyState title="No calls yet">Open Today and make the first one.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {(calls ?? []).slice(0, 200).map((c) => (
              <li key={c.id} className="frost flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[16px] px-4 py-2.5 text-[13.5px]">
                <div className="min-w-0 flex-1 basis-[220px]">
                  <Link href={`/crm/contacts/${c.lead_id}`} className="font-semibold text-ink hover:underline">
                    {c.leads ? fullName(c.leads) : "A contact"}
                  </Link>
                  {c.notes && <p className="truncate text-[12.5px] text-muted">{c.notes}</p>}
                </div>
                <span className="w-[120px] truncate text-[12.5px] text-muted">{people.find((p) => p.id === c.seller_id)?.name ?? ""}</span>
                <span className="w-[62px] text-right text-[12.5px] text-muted tabular-nums">{c.seconds ? minutes(c.seconds) : ""}</span>
                <Badge tone={TONE[c.outcome] ?? "neutral"}>{outcomeName(c.outcome)}</Badge>
                <span className="w-[96px] text-right text-[12.5px] text-muted">
                  <LocalDate value={c.called_at} preset="short" />
                </span>
              </li>
            ))}
          </ul>
        )}
      </CrmShell>
    </WindowPage>
  );
}
