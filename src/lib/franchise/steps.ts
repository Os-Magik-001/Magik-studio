// A franchise's onboarding: the first studio prepares it, one link hands over to the franchise,
// which sets up its own studio, then the first studio launches it. Shared by the Franchises app
// and the franchise's own page, so they always agree on where it is. Pure: tested in
// src/lib/franchise/steps.test.ts.

import { l, type L } from "../i18n.ts";

// "house": the first studio's steps. "franchise": the franchise's own.
export type Lane = "house" | "franchise";

// `mine`: how the franchise reads its own steps.
export const STEPS = [
  { key: "file", lane: "house", label: l("The file", "Le dossier"), hint: l("Its name and who runs it", "Son nom et qui la dirige") },
  { key: "contract", lane: "house", label: l("The contract", "Le contrat"), hint: l("Added, or signed on paper", "Ajouté, ou signé sur papier") },
  { key: "address", lane: "house", label: l("The web address", "L'adresse web"), hint: l("Where its people sign in", "Où ses gens se connectent") },
  { key: "link", lane: "house", label: l("The link", "Le lien"), hint: l("Sent to the franchise", "Envoyé à la franchise") },
  { key: "account", lane: "franchise", label: l("Its account", "Son compte"), hint: l("Opened with the link", "Ouvert avec le lien"), mine: { label: l("Your account", "Votre compte"), hint: l("Opened with your link", "Ouvert avec votre lien") } },
  { key: "sign", lane: "franchise", label: l("The signature", "La signature"), hint: l("The franchise contract", "Le contrat de franchise"), mine: { label: l("Your signature", "Votre signature"), hint: l("The franchise contract", "Le contrat de franchise") } },
  { key: "business", lane: "franchise", label: l("Its business", "Son entreprise"), hint: l("Address, email and taxes for its invoices", "Adresse, courriel et taxes pour ses factures"), mine: { label: l("Your business", "Votre entreprise"), hint: l("What your invoices will say", "Ce que diront vos factures") } },
  { key: "packs", lane: "franchise", label: l("Its packs", "Ses forfaits"), hint: l("What it sells, and the prices", "Ce qu'elle vend, et les prix"), mine: { label: l("Your packs", "Vos forfaits"), hint: l("What you sell, and the prices", "Ce que vous vendez, et les prix") } },
  { key: "payments", lane: "franchise", label: l("Its payments", "Ses paiements"), hint: l("Its clients pay by card", "Ses clients paient par carte"), mine: { label: l("Your payments", "Vos paiements"), hint: l("Your clients pay by card", "Vos clients paient par carte") } },
  { key: "team", lane: "franchise", label: l("Its team", "Son équipe"), hint: l("Editors, sellers, client service", "Monteurs, vendeurs, service client"), mine: { label: l("Your team", "Votre équipe"), hint: l("Editors, sellers, client service", "Monteurs, vendeurs, service client") } },
] as const satisfies readonly { key: string; lane: Lane; label: L; hint: L; mine?: { label: L; hint: L } }[];

export type StepKey = (typeof STEPS)[number]["key"];
export const stepByKey = (key: StepKey) => STEPS.find((s) => s.key === key)!;
export const wordsFor = (step: (typeof STEPS)[number], lane?: Lane): { label: L; hint: L } => (lane === "franchise" && "mine" in step ? step.mine : step);

// The two the franchise can put off: it works without them.
export const LATER = ["payments", "team"] as const;
export type LaterStep = (typeof LATER)[number];
export const isLater = (key: string): key is LaterStep => (LATER as readonly string[]).includes(key);

// What each step is read from: nothing is ticked by hand when the app can see it.
export type Facts = {
  contact: boolean;
  contractFile: boolean;
  signed: boolean;
  online: boolean;
  linkSent: boolean;
  linkMade: boolean;
  linkUsed: boolean;
  managers: number;
  business: boolean;
  packs: number;
  payments: boolean;
  paymentsLater: boolean;
  people: number;
  teamLater: boolean;
};

export function stepsDone(f: Facts): Record<StepKey, boolean> {
  // A studio that already had its manager needs no link; once one is made, the franchise opens
  // its account with it.
  const account = f.linkUsed || (f.managers > 0 && !f.linkMade);
  return {
    file: f.contact,
    contract: f.contractFile || f.signed,
    address: f.online,
    link: f.linkSent || account,
    account,
    sign: f.signed,
    business: f.business,
    packs: f.packs > 0,
    payments: f.payments || f.paymentsLater,
    team: f.people > 1 || f.teamLater,
  };
}

export function progress(f: Facts) {
  const done = stepsDone(f);
  const next = STEPS.find((s) => !done[s.key]) ?? null;
  const count = STEPS.filter((s) => done[s.key]).length;
  return { done, next: next?.key ?? null, waiting: next?.lane ?? null, count, total: STEPS.length, ready: !next };
}

// Its own next step, whatever the first studio still has to do.
export const nextFor = (f: Facts, lane: Lane): StepKey | null => {
  const done = stepsDone(f);
  const left = STEPS.filter((s) => s.lane === lane && !done[s.key]);
  // Nothing to sign yet: the contract is still being prepared. The others first.
  return (left.find((s) => s.key !== "sign" || done.contract) ?? left[0])?.key ?? null;
};

export const LINK_DAYS = 14;

// The short name an address and the database use: "Two Fennec Montréal" gives two-fennec-montreal.
export const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
