import type { T } from "@/lib/i18n";

// What the delete buttons say goes, in a line.

export const videoAsk = (t: T) => t("Delete this video, its footage and every version? It can't be undone. Files in Google Drive stay there.", "Supprimer cette vidéo, ses images et toutes ses versions ? C'est définitif. Les fichiers dans Google Drive y restent.");

// How much a client's folder holds.
export type ClientHolds = { videos: number; invoices: number; contracts: number; people: number };

// `clients`: how many go together.
export function clientAsk(t: T, holds: ClientHolds | undefined, clients = 1) {
  const h = holds ?? { videos: 0, invoices: 0, contracts: 0, people: 0 };
  const many = (n: number, en: [string, string], fr: [string, string]) => (n ? [t(`${n} ${en[n === 1 ? 0 : 1]}`, `${n} ${fr[n === 1 ? 0 : 1]}`)] : []);
  const what = [
    ...many(h.videos, ["video with its files", "videos with their files"], ["vidéo et ses fichiers", "vidéos et leurs fichiers"]),
    ...many(h.invoices, ["invoice", "invoices"], ["facture", "factures"]),
    ...many(h.contracts, ["contract", "contracts"], ["contrat", "contrats"]),
    ...many(h.people, ["sign-in", "sign-ins"], ["accès", "accès"]),
  ];
  if (clients > 1) {
    if (!what.length) return t("These clients and their folders go for good.", "Ces clients et leurs dossiers seront supprimés pour de bon.");
    const all = new Intl.ListFormat(t.lang, { type: "conjunction" }).format(what);
    return t(`Everything in their folders goes for good: ${all}.`, `Tout ce que contiennent leurs dossiers sera supprimé pour de bon\u00a0: ${all}.`);
  }
  if (!what.length) return t("The client and their folder go for good.", "Le client et son dossier seront supprimés pour de bon.");
  const list = new Intl.ListFormat(t.lang, { type: "conjunction" }).format(what);
  return t(`Everything in their folder goes for good: ${list}.`, `Tout son dossier sera supprimé pour de bon\u00a0: ${list}.`);
}

// What a person types to confirm, compared the way they mean it: phones turn ' into ’, and
// capitals, accents and double spaces don't matter.
export const sameName = (a: string, b: string) => plain(a) === plain(b);
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
