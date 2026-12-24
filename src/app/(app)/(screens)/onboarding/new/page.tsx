import Link from "next/link";
import type { Metadata } from "next";
import { WELCOME, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildMap, optionLabel, readAnswers } from "@/lib/lead-quiz";
import { Card, PageHeader } from "@/components/ui";
import { ClientInfosForm, type FromLead } from "../forms";
import { StepRail } from "../progress";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New client", "Nouveau client") };
}

const EMPTY = { hasInfos: false, packId: null, invoice: null, contract: null, invite: null, hasAccount: false, progress: null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A lead opened from the Sales app: who they are, and what they answered as the studio's notes.
async function fromLead(id: string | undefined, t: T): Promise<FromLead | undefined> {
  if (!id || !UUID.test(id)) return undefined;
  const { data: lead } = await (await createClient()).from("leads").select("id, first_name, business, email, phone, instagram, locale, answers, client_id").eq("id", id).maybeSingle();
  if (!lead || lead.client_id) return undefined;
  // What the quiz found, for the seller's notes: where the business stands and what it can spend.
  const answers = readAnswers(lead.answers);
  const map = answers ? buildMap(answers, t.lang) : null;
  const notes = [
    t("From the quiz.", "Du questionnaire."),
    map && t(`Level ${map.level} of 7 (${map.name}): ${map.mission}`, `Niveau ${map.level} sur 7 (${map.name}) : ${map.mission}`),
    map && t(`Brake: ${map.brake.name.toLowerCase()}.`, `Frein : ${map.brake.name.toLowerCase()}.`),
    answers && t(`Budget: ${optionLabel("invest", answers.invest)} a month.`, `Budget : ${optionLabel("invest", answers.invest, "fr")} par mois.`),
    answers && t(`Start: ${optionLabel("start", answers.start)?.toLowerCase()}.`, `Début : ${optionLabel("start", answers.start, "fr")?.toLowerCase()}.`),
  ]
    .filter(Boolean)
    .join(" ");
  return { id: lead.id, business: lead.business, firstName: lead.first_name, email: lead.email, phone: lead.phone, instagram: lead.instagram, language: lead.locale, notes };
}

export default async function NewClientPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const t = await getT();
  await requireRole(...WELCOME);
  const lead = await fromLead((await searchParams).lead, t);
  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/onboarding">{t("Onboarding", "Accueil client")}</Link>}
        title={t("New client", "Nouveau client")}
        description={
          lead
            ? t(`${lead.firstName}'s quiz answers are filled in: check them, then continue.`, `Les réponses de ${lead.firstName} au questionnaire sont remplies : vérifiez-les, puis continuez.`)
            : t("Step 1: who they are. Then the pack, invoice, contract and link.", "Étape 1 : qui est le client. Ensuite le forfait, la facture, le contrat et le lien.")
        }
      />
      <div className="grid gap-6 @min-[64rem]:grid-cols-[250px_1fr]">
        <aside className="hidden @min-[64rem]:block">
          <StepRail clientId={null} facts={EMPTY} active="infos" current="infos" />
        </aside>
        <Card className="p-6">
          <h2 className="mb-5 text-[17px] font-semibold text-ink">{t("Client infos", "Infos client")}</h2>
          <ClientInfosForm lead={lead} />
        </Card>
      </div>
    </WindowPage>
  );
}
