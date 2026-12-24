import "server-only";
import { l, type L } from "@/lib/i18n";
import { writeInvoiceWording } from "@/lib/agents";
import { claudeConfigured } from "@/lib/claude";
import { defaultNote, packLine, readTaxes, totals, type Lang } from "@/lib/invoices";
import { studioDay } from "@/lib/pay/shape";
import { scopedClient } from "@/lib/supabase/agency";

// An invoice made from a client's pack, with the studio's taxes. Made by a person in the
// onboarding (it replaces the unpaid one), or by the timer for a month charged automatically.

type Month = {
  // The day the month is due: one invoice per client and per day, however often it is asked for.
  on: string;
  // The price the manager agreed to when turning the monthly charge on.
  cents: number;
  packId: string | null;
};

export async function makeInvoice(agencyId: string, clientId: string, by: string | null, month?: Month): Promise<{ id: string; number: string } | { problem: L }> {
  const db = scopedClient(agencyId);
  if (month) {
    const { data: made } = await db.from("invoices").select("id, number").eq("client_id", clientId).eq("period_on", month.on).neq("status", "void").maybeSingle();
    if (made) return made;
  }
  const PACK = "id, name, description, price_cents, billing, videos_per_month, revision_rounds, features";
  const [{ data: client }, { data: settings }, { data: agreed }] = await Promise.all([
    db.from("clients").select(`id, name, contact_name, email, phone, address, language, packs(${PACK})`).eq("id", clientId).maybeSingle(),
    db.from("studio_settings").select("*").maybeSingle(),
    month?.packId ? db.from("packs").select(PACK).eq("id", month.packId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!client) return { problem: l("Client not found.", "Client introuvable.") };
  const sold = month ? (agreed ?? client.packs) : client.packs;
  if (!sold) return { problem: l("Choose the pack first: the invoice bills it.", "Choisissez d'abord le forfait : la facture le reprend.") };
  if (!settings) return { problem: l("The studio's invoice details are missing.", "Les détails de facturation du studio sont manquants.") };
  const pack = month ? { ...sold, price_cents: month.cents } : sold;
  const lang: Lang = client.language === "en" ? "en" : "fr";

  // Claude words the line and the note in the client's language; the numbers are ours.
  let wording: { detail: string; note: string } | null = null;
  if (!month && claudeConfigured()) {
    try {
      wording = await writeInvoiceWording({ clientName: client.name, language: lang, pack, paymentTerms: settings.payment_terms_days });
    } catch {
      wording = null;
    }
  }
  const lines = [packLine(pack, lang, wording?.detail)];
  const taxes = readTaxes(settings.taxes);
  const t = totals(lines, taxes);

  const { data: number, error: numberError } = await db.rpc("take_invoice_number", { agency: agencyId });
  if (numberError || !number) return { problem: l("Couldn't number the invoice.", "Impossible de numéroter la facture.") };
  // An unpaid invoice from before is replaced, not deleted.
  if (!month) await db.from("invoices").update({ status: "void" }).eq("client_id", client.id).in("status", ["issued", "sent"]);

  const issued = new Date();
  const { data: made, error } = await db
    .from("invoices")
    .insert({
      client_id: client.id,
      number,
      pack_id: pack.id,
      status: month ? "sent" : "issued",
      ...(month ? { period_on: month.on, sent_at: issued.toISOString() } : {}),
      issued_on: studioDay(issued),
      due_on: month ? studioDay(issued) : studioDay(new Date(issued.getTime() + settings.payment_terms_days * 86_400_000)),
      currency: settings.currency,
      lines,
      taxes: t.taxLines,
      subtotal_cents: t.subtotal,
      total_cents: t.total,
      notes: month
        ? lang === "fr"
          ? "Merci de votre confiance. Ce montant est prélevé sur la carte à votre dossier."
          : "Thank you for your trust. This amount is charged to the card on file."
        : wording?.note?.trim() || defaultNote(lang, settings.payment_terms_days),
      language: lang,
      bill_to: { name: client.name, contact: client.contact_name, email: client.email, phone: client.phone, address: client.address },
      issuer: {
        name: settings.business_name,
        email: settings.email,
        phone: settings.phone,
        address: settings.address,
        website: settings.website,
        taxes,
        payment_instructions: settings.payment_instructions,
      },
      written_by_claude: !!wording,
      created_by: by,
    })
    .select("id, number")
    .single();
  // Two timers at once: the other one just made it.
  if (error?.code === "23505" && month) return makeInvoice(agencyId, clientId, by, month);
  if (error) return { problem: l("Couldn't save the invoice.", "Impossible d'enregistrer la facture.") };
  return made;
}
