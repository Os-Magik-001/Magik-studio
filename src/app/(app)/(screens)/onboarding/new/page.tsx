import Link from "next/link";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildMap, optionLabel, readAnswers } from "@/lib/lead-quiz";
import { Card, PageHeader } from "@/components/ui";
import { ClientInfosForm, type FromLead } from "../forms";
import { StepRail } from "../progress";
import { WindowPage } from "@/components/desktop/window-page";

export const metadata: Metadata = { title: "New client" };

const EMPTY = { hasInfos: false, packId: null, invoice: null, contract: null, invite: null, hasAccount: false, progress: null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A lead opened from the Sales app: who they are, and what they answered as the studio's notes.
async function fromLead(id: string | undefined): Promise<FromLead | undefined> {
  if (!id || !UUID.test(id)) return undefined;
  const { data: lead } = await (await createClient()).from("leads").select("id, first_name, business, email, phone, instagram, locale, answers, client_id").eq("id", id).maybeSingle();
  if (!lead || lead.client_id) return undefined;
  // What the quiz found, for the seller's notes: where the business stands and what it can spend.
  const answers = readAnswers(lead.answers);
  const map = answers ? buildMap(answers, "en") : null;
  const notes = [
    "From the quiz.",
    map && `Level ${map.level} of 7 (${map.name}): ${map.mission}`,
    map && `Brake: ${map.brake.name.toLowerCase()}.`,
    answers && `Budget: ${optionLabel("invest", answers.invest)} a month.`,
    answers && `Start: ${optionLabel("start", answers.start)?.toLowerCase()}.`,
  ]
    .filter(Boolean)
    .join(" ");
  return { id: lead.id, business: lead.business, firstName: lead.first_name, email: lead.email, phone: lead.phone, instagram: lead.instagram, language: lead.locale, notes };
}

export default async function NewClientPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  await requireRole("admin", "seller");
  const lead = await fromLead((await searchParams).lead);
  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/onboarding">Onboarding</Link>}
        title="New client"
        description={lead ? `${lead.firstName}'s answers from the quiz are filled in. Check them, then continue to the pack, the invoice, the contract and their link.` : "Step 1: who they are. Next come the pack, the invoice, the contract and their link."}
      />
      <div className="grid gap-6 @min-[64rem]:grid-cols-[250px_1fr]">
        <aside className="hidden @min-[64rem]:block">
          <StepRail clientId={null} facts={EMPTY} active="infos" current="infos" />
        </aside>
        <Card className="p-6">
          <h2 className="mb-5 text-[17px] font-semibold text-ink">Client infos</h2>
          <ClientInfosForm lead={lead} />
        </Card>
      </div>
    </WindowPage>
  );
}
