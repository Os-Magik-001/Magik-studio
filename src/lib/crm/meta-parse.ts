// A lead from Meta's lead ads, as Meta gives it, made into a contact: the name, email, phone and
// business it carries, every answer with its question, and the ad it came from. Pure, so it can
// be tested: src/lib/crm/meta-parse.test.ts.

import { l, type L } from "../i18n.ts";

// What Meta answers for one lead (GET /{form-id}/leads). Every field but id may be missing: the
// leaner requests leave the ad's out.
export type RawLead = {
  id?: string;
  created_time?: string;
  field_data?: { name?: string; values?: unknown[] }[];
  ad_id?: string;
  ad_name?: string;
  adset_name?: string;
  campaign_id?: string;
  campaign_name?: string;
  form_id?: string;
  platform?: string;
  is_organic?: boolean | string | number;
};

// A form, with the words of its questions (key -> what the person read).
export type FormInfo = { id: string; name: string | null; locale: string | null; questions: Record<string, string> };

export type Answer = { key: string; label: string; value: string };

export type ParsedLead = {
  externalId: string;
  createdAt: string;
  firstName: string;
  lastName: string | null;
  business: string;
  email: string | null;
  phone: string | null;
  locale: "en" | "fr";
  answers: Answer[];
  formId: string | null;
  formName: string | null;
  adId: string | null;
  adName: string | null;
  adsetName: string | null;
  campaignId: string | null;
  campaignName: string | null;
  platform: "facebook" | "instagram" | null;
  organic: boolean;
};

// The questions Meta asks for a business ("prefill" questions): their keys, and what to call
// them on screen.
export const STANDARD: Record<string, L> = {
  full_name: l("Full name", "Nom complet"),
  first_name: l("First name", "Prénom"),
  last_name: l("Last name", "Nom"),
  email: l("Email", "Courriel"),
  work_email: l("Work email", "Courriel professionnel"),
  phone_number: l("Phone", "Téléphone"),
  work_phone_number: l("Work phone", "Téléphone professionnel"),
  company_name: l("Company", "Entreprise"),
  job_title: l("Job title", "Poste"),
  city: l("City", "Ville"),
  state: l("State or province", "Province ou État"),
  province: l("Province", "Province"),
  zip_code: l("Postal code", "Code postal"),
  post_code: l("Postal code", "Code postal"),
  country: l("Country", "Pays"),
  street_address: l("Address", "Adresse"),
  date_of_birth: l("Date of birth", "Date de naissance"),
  gender: l("Gender", "Genre"),
  marital_status: l("Marital status", "État civil"),
  relationship_status: l("Relationship status", "Situation amoureuse"),
  military_status: l("Military status", "Statut militaire"),
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// "what_is_your_budget?" -> "What is your budget?"
const humanize = (key: string) => {
  const words = key.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
};

const clean = (value: unknown) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();

// Meta writes multiple choices with underscores ("moins_de_5000$"): spaces read better.
const answerText = (values: unknown[] | undefined) =>
  (values ?? [])
    .map(clean)
    .filter(Boolean)
    .map((v) => (/^[^\s]+_[^\s]+$/.test(v) && !/^\S+@\S+$/.test(v) ? v.replace(/_/g, " ") : v))
    .join(", ")
    .slice(0, 1000);

const platformOf = (raw: string | undefined): ParsedLead["platform"] => (/^(fb|facebook)$/i.test(raw ?? "") ? "facebook" : /^(ig|instagram)$/i.test(raw ?? "") ? "instagram" : null);
const organicOf = (raw: RawLead["is_organic"]) => raw === true || raw === 1 || raw === "1" || raw === "true";
const or = (value: string | undefined) => (value && value.trim() ? value.trim().slice(0, 300) : null);

// Meta's "2026-12-17T18:50:34+0000" (and any instant Date can read) as an ISO instant.
export function instantOf(raw: string | undefined): string | null {
  if (!raw) return null;
  const t = Date.parse(raw.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

// The form's language, as the contact's ("fr_CA" -> "fr").
export const localeOf = (raw: string | null | undefined): "en" | "fr" => (/^fr/i.test(raw ?? "") ? "fr" : "en");

// Null: the lead can't become a contact (no id or date, or neither an email nor a phone).
export function parseLead(raw: RawLead, form: FormInfo | null): ParsedLead | null {
  const externalId = clean(raw.id);
  const createdAt = instantOf(raw.created_time);
  if (!/^\d{5,30}$/.test(externalId) || !createdAt) return null;
  const fields = new Map<string, string>();
  const answers: Answer[] = [];
  for (const f of raw.field_data ?? []) {
    const key = clean(f.name).slice(0, 120);
    const value = answerText(f.values);
    if (!key || !value) continue;
    if (!fields.has(key)) fields.set(key, value);
    answers.push({ key, label: (form?.questions[key] || (STANDARD[key] ? "" : humanize(key))).slice(0, 300), value });
  }
  const pick = (...keys: string[]) => keys.map((k) => fields.get(k)).find((v) => !!v) ?? null;

  const emailRaw = pick("email", "work_email")?.toLowerCase() ?? null;
  const email = emailRaw && EMAIL.test(emailRaw) ? emailRaw.slice(0, 200) : null;
  const phoneRaw = pick("phone_number", "work_phone_number");
  const phone = phoneRaw && phoneRaw.replace(/\D/g, "").length >= 7 ? phoneRaw.slice(0, 40) : null;
  if (!email && !phone) return null;

  let first = pick("first_name");
  let last = pick("last_name");
  const full = pick("full_name");
  if (!first && full) {
    const [head, ...rest] = full.split(" ");
    first = head;
    last = last ?? (rest.join(" ") || null);
  }
  // No name at all: what is before the @, else the number.
  first = (first || email?.split("@")[0] || phone || "").slice(0, 80);
  last = last ? last.slice(0, 80) : null;
  const name = [first, last].filter(Boolean).join(" ");
  const business = (pick("company_name") || name).slice(0, 160);

  return {
    externalId,
    createdAt,
    firstName: first,
    lastName: last,
    business,
    email,
    phone,
    locale: localeOf(form?.locale),
    answers,
    formId: or(raw.form_id) ?? form?.id ?? null,
    formName: form?.name ?? null,
    adId: or(raw.ad_id),
    adName: or(raw.ad_name),
    adsetName: or(raw.adset_name),
    campaignId: or(raw.campaign_id),
    campaignName: or(raw.campaign_name),
    platform: platformOf(raw.platform),
    organic: organicOf(raw.is_organic),
  };
}

// The answers worth showing a caller: the form's own questions, not the name, email or phone
// already on the contact.
export const ownAnswers = (answers: Answer[]) => answers.filter((a) => !STANDARD[a.key]);

// The same person, by their phone: the last ten digits (a +1 or a leading 1 doesn't count).
export const phoneKey = (phone: string | null | undefined) => {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : null;
};

// Meta's lead counts for an ad: its instant forms' leads, under the first of these names.
const LEAD_ACTIONS = ["onsite_conversion.lead_grouped", "leadgen_grouped", "lead"];
export function leadsCounted(actions: { action_type?: string; value?: string | number }[] | undefined) {
  for (const name of LEAD_ACTIONS) {
    const hit = (actions ?? []).find((a) => a.action_type === name);
    if (hit) {
      const n = Number(hit.value);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    }
  }
  return 0;
}
