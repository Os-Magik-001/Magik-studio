import { l, type L } from "../i18n.ts";

// What goes to the studio's Zoho CRM, in Zoho's own field names, and what Zoho's refusals mean.
// Plain functions (zoho-shape.test.ts).

// Zoho keeps each account in one data centre, with its own addresses.
export const ZOHO_REGIONS = [
  { id: "ca", name: l("Canada (zoho.ca)", "Canada (zoho.ca)") },
  { id: "com", name: l("United States (zoho.com)", "États-Unis (zoho.com)") },
  { id: "eu", name: l("Europe (zoho.eu)", "Europe (zoho.eu)") },
  { id: "uk", name: l("United Kingdom (zoho.uk)", "Royaume-Uni (zoho.uk)") },
  { id: "in", name: l("India (zoho.in)", "Inde (zoho.in)") },
  { id: "com.au", name: l("Australia (zoho.com.au)", "Australie (zoho.com.au)") },
  { id: "jp", name: l("Japan (zoho.jp)", "Japon (zoho.jp)") },
  { id: "sa", name: l("Saudi Arabia (zoho.sa)", "Arabie saoudite (zoho.sa)") },
] as const;
export type ZohoRegion = (typeof ZOHO_REGIONS)[number]["id"];
export const isZohoRegion = (v: string): v is ZohoRegion => ZOHO_REGIONS.some((r) => r.id === v);

export const zohoHosts = (region: ZohoRegion) => ({
  accounts: `accounts.zoho.${region}`,
  api: `www.zohoapis.${region}`,
  console: `https://api-console.zoho.${region}`,
  crm: `https://crm.zoho.${region}`,
});

// What the studio's Zoho is asked for: contacts, companies and deals, a note on a deal, the deal
// stages, and the company's name.
export const ZOHO_SCOPES = ["ZohoCRM.modules.contacts.ALL", "ZohoCRM.modules.accounts.ALL", "ZohoCRM.modules.deals.ALL", "ZohoCRM.modules.notes.CREATE", "ZohoCRM.settings.fields.READ", "ZohoCRM.org.READ"].join(",");

// The stage a quote goes to: the one the manager picked, else the one Zoho's own list calls a quote.
export function quoteStage(stages: string[], picked: string | null) {
  if (picked && stages.includes(picked)) return picked;
  return stages.find((s) => /quote|proposal|soumission|devis|offre/i.test(s)) ?? null;
}

export type ZohoContact = { firstName: string; lastName: string | null; business: string; email: string | null; phone: string | null; notes: string | null; valueCents: number | null };

const trim = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// A person in Zoho: a last name is required, so a contact known by one name gives it.
export function contactFields(c: ZohoContact, accountId: string | null) {
  const first = trim(c.firstName, 40);
  return {
    ...(c.lastName && first ? { First_Name: first } : {}),
    Last_Name: trim(c.lastName, 80) || first || trim(c.business, 80),
    ...(c.email ? { Email: trim(c.email, 100) } : {}),
    ...(c.phone ? { Phone: trim(c.phone, 30) } : {}),
    ...(accountId ? { Account_Name: { id: accountId } } : {}),
  };
}

// The company, when the contact gives one that isn't just their own name.
export const companyOf = (c: ZohoContact) => {
  const person = trim([c.firstName, c.lastName].filter(Boolean).join(" "), 200).toLowerCase();
  const business = trim(c.business, 200);
  return business && business.toLowerCase() !== person ? business : null;
};

// The deal: its name, the stage of a quote, the amount, and a closing date a month out (Zoho's own
// form asks for one).
export function dealFields(c: ZohoContact, ids: { contact: string; account: string | null }, stage: string, today: Date) {
  const closing = new Date(today.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  return {
    Deal_Name: trim(companyOf(c) ?? [c.firstName, c.lastName].filter(Boolean).join(" "), 120),
    Stage: stage,
    Closing_Date: closing,
    Contact_Name: { id: ids.contact },
    ...(ids.account ? { Account_Name: { id: ids.account } } : {}),
    ...(c.valueCents ? { Amount: Math.round(c.valueCents) / 100 } : {}),
  };
}

// Zoho answers each record with a code; the ones worth explaining.
export type ZohoProblem = "not_linked" | "no_stage" | "signed_out" | "unreachable" | `mandatory:${string}` | `invalid:${string}` | `refused:${string}`;

export function problemOf(item: { code?: string; details?: { api_name?: string } } | null | undefined): ZohoProblem {
  const field = (item?.details?.api_name ?? "").replace(/[^\w]/g, "").slice(0, 60);
  if (item?.code === "MANDATORY_NOT_FOUND" && field) return `mandatory:${field}`;
  if (item?.code === "INVALID_DATA" && field) return `invalid:${field}`;
  if (item?.code === "INVALID_TOKEN" || item?.code === "AUTHENTICATION_FAILURE" || item?.code === "OAUTH_SCOPE_MISMATCH") return "signed_out";
  return `refused:${(item?.code ?? "UNKNOWN").replace(/[^\w]/g, "").slice(0, 60)}`;
}

// What to tell the team about a contact that didn't reach Zoho.
export function problemText(problem: string): L {
  const [kind, field] = problem.split(":");
  const name = (field ?? "").replace(/_/g, " ");
  if (kind === "not_linked") return l("Zoho isn't connected. A studio manager connects it in CRM › More › Zoho.", "Zoho n'est pas connecté. Un gestionnaire le connecte dans CRM › Plus › Zoho.");
  if (kind === "no_stage") return l("Pick the Zoho stage for quotes in CRM › More › Zoho.", "Choisissez l'étape Zoho des soumissions dans CRM › Plus › Zoho.");
  if (kind === "signed_out") return l("Zoho no longer accepts the connection. A studio manager connects it again in CRM › More › Zoho.", "Zoho n'accepte plus la connexion. Un gestionnaire la refait dans CRM › Plus › Zoho.");
  if (kind === "unreachable") return l("Zoho didn't answer. Try again in a minute.", "Zoho n'a pas répondu. Réessayez dans une minute.");
  if (kind === "mandatory") return l(`Zoho requires the field “${name}” on a deal. Make it optional in Zoho, or fill it there.`, `Zoho exige le champ « ${name} » sur une affaire. Rendez-le facultatif dans Zoho, ou remplissez-le là-bas.`);
  if (kind === "invalid") return l(`Zoho refused the value of “${name}”. Check it in the contact's details.`, `Zoho a refusé la valeur de « ${name} ». Vérifiez-la dans les coordonnées du contact.`);
  return l(`Zoho refused (${field ?? "?"}). Try again, or enter it in Zoho.`, `Zoho a refusé (${field ?? "?"}). Réessayez, ou entrez-le dans Zoho.`);
}

// Where a contact came from, in words (as the Contacts list says it).
export function sourceText(source: string | null, fromQuiz: boolean, lang: "en" | "fr") {
  const named: Record<string, L> = { booking: l("Booking link", "Lien de réservation"), meta_ads: l("Meta ad", "Pub Meta"), manual: l("Added by hand", "Ajouté à la main"), sms: l("Texted the studio", "A texté le studio") };
  if (fromQuiz) return lang === "fr" ? "Quiz" : "Quiz";
  return source ? (named[source]?.[lang] ?? source) : null;
}

// The note left on the deal: where the contact came from and what the calls said.
export function dealNote(input: { source: string | null; calls: { at: string; outcome: string; summary: string | null; notes: string | null }[]; emails: number; texts: number }, lang: "en" | "fr") {
  const fr = lang === "fr";
  const lines = [fr ? "Envoyé depuis le CRM à l'étape Soumission." : "Sent from the CRM at the Quote stage."];
  if (input.source) lines.push(`Source${fr ? " :" : ":"} ${input.source}`);
  if (input.texts || input.emails) lines.push(fr ? `${input.texts} texto(s), ${input.emails} courriel(s) échangés.` : `${input.texts} text(s), ${input.emails} email(s) exchanged.`);
  for (const c of input.calls.slice(0, 8)) {
    lines.push("", `${c.at.slice(0, 10)} · ${c.outcome}`);
    if (c.summary) lines.push(c.summary);
    if (c.notes) lines.push(c.notes);
  }
  return lines.join("\n").slice(0, 30_000);
}
