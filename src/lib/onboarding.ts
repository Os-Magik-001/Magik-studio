// Client onboarding (Magik OS — Client Onboarding Process, 2026-10-21): the seller sets the
// client up, then one link hands over to the client, who finishes with their brand.
// Shared by the Onboarding app, the desktop and the client's setup assistant, so they always
// agree on where a client is.

import { l, type L } from "./i18n.ts";

export type Lane = "seller" | "client";

export const STEPS = [
  { key: "infos", lane: "seller", label: l("Client infos", "Infos client"), hint: l("Details entered", "Coordonnées saisies") },
  // Before the invoice, so the invoice can bill the pack's price.
  { key: "pack", lane: "seller", label: l("Choose pack", "Choix du forfait"), hint: l("The offer sold", "L'offre vendue") },
  { key: "invoice", lane: "seller", label: l("Invoice", "Facture"), hint: l("Generated from the pack", "Générée du forfait") },
  { key: "contract", lane: "seller", label: l("Contract", "Contrat"), hint: l("Added to the file", "Ajouté au dossier") },
  { key: "link", lane: "seller", label: l("Send link", "Envoi du lien"), hint: l("To the client", "Au client") },
  { key: "opened", lane: "client", label: l("Get link", "Réception du lien"), hint: l("From the seller", "Du vendeur") },
  { key: "account", lane: "client", label: l("Open account", "Ouverture du compte"), hint: l("Client login", "Connexion du client") },
  { key: "questions", lane: "client", label: l("Questions", "Questions"), hint: l("One at a time", "Une à la fois") },
  { key: "references", lane: "client", label: l("References", "Références"), hint: l("Videos to match", "Vidéos modèles") },
  { key: "brand", lane: "client", label: l("Brand setup", "Identité de marque"), hint: l("Logo uploaded or created", "Logo téléversé ou créé") },
] as const satisfies readonly { key: string; lane: Lane; label: L; hint: L }[];

export type StepKey = (typeof STEPS)[number]["key"];

export type OnboardingFacts = {
  hasInfos: boolean;
  packId: string | null;
  invoice: { status: string } | null;
  contract: { status: string } | null;
  invite: { sent_at: string | null; opened_at: string | null; used_at: string | null; expires_at: string; revoked_at: string | null } | null;
  hasAccount: boolean;
  progress: {
    questions_done_at: string | null;
    references_done_at: string | null;
    brand_done_at: string | null;
    completed_at: string | null;
    invoice_skipped_at: string | null;
    contract_skipped_at: string | null;
  } | null;
};

// The seller can skip these two (a client billed elsewhere, or with no contract).
export const SKIPPABLE = ["invoice", "contract"] as const;
export type SkippableStep = (typeof SKIPPABLE)[number];
export const isSkippable = (key: string): key is SkippableStep => (SKIPPABLE as readonly string[]).includes(key);

const invoiceMade = (f: OnboardingFacts) => !!f.invoice && f.invoice.status !== "void";

// Skipped and still not done: a step done later stops showing as skipped.
export function stepsSkipped(f: OnboardingFacts): Record<SkippableStep, boolean> {
  const p = f.progress;
  return {
    invoice: !invoiceMade(f) && !!p?.invoice_skipped_at,
    contract: !f.contract && !!p?.contract_skipped_at,
  };
}

export function stepsDone(f: OnboardingFacts): Record<StepKey, boolean> {
  const p = f.progress;
  const account = f.hasAccount || !!f.invite?.used_at;
  const skipped = stepsSkipped(f);
  return {
    infos: f.hasInfos,
    pack: !!f.packId,
    invoice: invoiceMade(f) || skipped.invoice,
    contract: !!f.contract || skipped.contract,
    link: !!f.invite?.sent_at || account,
    opened: !!f.invite?.opened_at || account,
    account,
    questions: !!p?.questions_done_at,
    references: !!p?.references_done_at,
    brand: !!p?.brand_done_at,
  };
}

// The first step not done yet, in order; "done" once the client has finished.
export function currentStep(f: OnboardingFacts): StepKey | "done" {
  if (f.progress?.completed_at) return "done";
  const done = stepsDone(f);
  return STEPS.find((s) => !done[s.key])?.key ?? "done";
}

export const stepByKey = (key: StepKey) => STEPS.find((s) => s.key === key)!;

// Who the onboarding is waiting on.
export function waitingOn(f: OnboardingFacts): Lane | "done" {
  const step = currentStep(f);
  return step === "done" ? "done" : stepByKey(step).lane;
}

// The link: valid for 14 days by default, single use; a new link revokes the one before.
export const LINK_DAYS = [7, 14, 30] as const;
export const DEFAULT_LINK_DAYS = 14;

export function linkState(invite: OnboardingFacts["invite"], now = Date.now()) {
  if (!invite) return "none" as const;
  if (invite.used_at) return "used" as const;
  if (invite.revoked_at) return "revoked" as const;
  if (new Date(invite.expires_at).getTime() <= now) return "expired" as const;
  return "active" as const;
}

// The brand questions the client answers one at a time. Colors, fonts and references have
// their own steps (brand, references), so they're left out here.
export const SETUP_QUESTION_KEYS = [
  "business",
  "offer",
  "audience",
  "goals",
  "tone",
  "concept",
  "handle",
  "languages",
  "platforms",
  "music",
  "avoid",
] as const;

// The first four are needed for the brand strategist; the rest can be skipped.
export const REQUIRED_SETUP_QUESTIONS = 4;

// Money is kept in cents. `locale`: the language ("en", "fr") or an Intl locale.
export function formatMoney(cents: number, currency = "CAD", locale: string = "en-CA") {
  const tag = locale === "fr" ? "fr-CA" : locale === "en" ? "en-CA" : locale;
  return new Intl.NumberFormat(tag, { style: "currency", currency }).format(cents / 100);
}
