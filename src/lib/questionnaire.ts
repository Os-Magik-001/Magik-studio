// The brand questionnaire a client fills in (or the studio fills in for them).
// Agent 1 turns the answers into the niche, the charte graphique and the brief.

import { l } from "@/lib/i18n";

export const QUESTIONS = [
  { key: "business", label: l("Your business", "Votre entreprise"), hint: l("What you do, where, and since when.", "Ce que vous faites, où, et depuis quand."), rows: 3 },
  { key: "offer", label: l("Products or services", "Produits ou services"), hint: l("What you sell, your best sellers, rough prices.", "Ce que vous vendez, vos meilleurs vendeurs, vos prix."), rows: 3 },
  { key: "audience", label: l("Your customers", "Vos clients"), hint: l("Who buys from you: age, place, interests, why they choose you.", "Qui achète chez vous : âge, lieu, intérêts, pourquoi on vous choisit."), rows: 3 },
  { key: "goals", label: l("What the videos should do", "Ce que les vidéos doivent apporter"), hint: l("More followers, bookings, sales, launches, recruiting…", "Plus d'abonnés, de réservations, de ventes, un lancement, du recrutement…"), rows: 2 },
  { key: "concept", label: l("Your concept and ideas", "Votre concept et vos idées"), hint: l("The story you want to tell, series or formats you have in mind.", "L'histoire à raconter, les séries ou formats que vous imaginez."), rows: 3 },
  { key: "tone", label: l("Personality", "Personnalité"), hint: l("3 to 5 words for how your brand should feel (bold, funny, premium…).", "3 à 5 mots sur l'esprit de votre marque (audacieuse, drôle, haut de gamme…)."), rows: 1 },
  { key: "colors", label: l("Brand colors", "Couleurs de la marque"), hint: l("Hex codes if you have them (#E0222B), or describe them.", "Les codes hex si vous les avez (#E0222B), ou décrivez-les."), rows: 1 },
  { key: "fonts", label: l("Fonts and logo", "Polices et logo"), hint: l("Font names, logo notes, anything that must look a certain way.", "Noms de polices, notes sur le logo, ce qui doit avoir un certain look."), rows: 2 },
  { key: "references", label: l("Accounts you admire", "Comptes que vous admirez"), hint: l("Instagram handles of competitors or creators whose videos you like.", "Les comptes Instagram de concurrents ou créateurs dont vous aimez les vidéos."), rows: 2 },
  { key: "handle", label: l("Your Instagram", "Votre Instagram"), hint: l("@handle", "@compte"), rows: 1 },
  { key: "languages", label: l("Language of the videos", "Langue des vidéos"), hint: l("French, English, both, subtitles…", "Français, anglais, les deux, sous-titres…"), rows: 1 },
  { key: "music", label: l("Music you like", "Musique que vous aimez"), hint: l("Genres or artists that fit the brand.", "Genres ou artistes qui vont avec la marque."), rows: 1 },
  { key: "avoid", label: l("What to avoid", "À éviter"), hint: l("Topics, styles, words or looks you never want.", "Sujets, styles, mots ou looks à ne jamais utiliser."), rows: 2 },
  { key: "platforms", label: l("Where and how often you post", "Où et à quelle fréquence vous publiez"), hint: l("Instagram, TikTok, YouTube Shorts; videos per week.", "Instagram, TikTok, YouTube Shorts ; vidéos par semaine."), rows: 1 },
] as const;

export type QuestionKey = (typeof QUESTIONS)[number]["key"];
export type Answers = Partial<Record<QuestionKey, string>>;

export function readAnswers(raw: unknown): Answers {
  if (!raw || typeof raw !== "object") return {};
  const out: Answers = {};
  for (const q of QUESTIONS) {
    const v = (raw as Record<string, unknown>)[q.key];
    if (typeof v === "string" && v.trim()) out[q.key] = v.trim();
  }
  return out;
}

export const answeredCount = (a: Answers) => QUESTIONS.filter((q) => a[q.key]).length;
