// Texting a contact from the CRM: the ready-made texts a seller starts from, how a text is
// tidied before it goes, how many texts the phone company counts for it, and the words that stop
// or restart texts. Pure: shared by the screens and the server.

import type { ScriptFacts, Tongue } from "./script.ts";

type L = Record<Tongue, string>;

// Longer than this, a text is better as a call or an email.
export const TEXT_MAX = 1000;

// Curly quotes and long dashes force the phone company's wider alphabet (a text then holds 70
// characters, not 160): they are swapped for the plain ones, which read the same.
export function tidyText(body: string) {
  return body
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[  ]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The phone company's basic alphabet (GSM 03.38), and its extension (each counts twice).
const BASIC = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const EXTENDED = "^{}\\[~]|€\f";

// How many texts the phone company counts (and bills) for this one. Accents like ê, â, ô or ç
// switch to the wider alphabet: 70 characters a text instead of 160.
export function textParts(body: string): { parts: number; wide: boolean; length: number } {
  const chars = [...body];
  const wide = chars.some((c) => !BASIC.includes(c) && !EXTENDED.includes(c));
  if (wide) {
    // Characters outside the basic plane (emoji) take two places.
    const length = chars.reduce((n, c) => n + (c.codePointAt(0)! > 0xffff ? 2 : 1), 0);
    return { parts: length <= 70 ? 1 : Math.ceil(length / 67), wide, length };
  }
  const length = chars.reduce((n, c) => n + (EXTENDED.includes(c) ? 2 : 1), 0);
  return { parts: length <= 160 ? 1 : Math.ceil(length / 153), wide, length };
}

// The words people send to stop texts, or to have them again. The phone company itself honours
// the English ones; the app honours them all, French included.
const STOP = new Set(["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "optout", "revoke", "arret", "arreter", "arrete", "desabonner", "desabonnement", "desinscrire", "desinscription"]);
const START = new Set(["start", "unstop", "yes", "oui", "commencer", "reprendre"]);

export function stopWord(body: string): "stop" | "start" | null {
  const word = body
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  if (!word || word.length > 16) return null;
  return STOP.has(word) ? "stop" : START.has(word) ? "start" : null;
}

export type TextTemplate = { id: "reminder" | "missed" | "hello" | "link" | "thanks"; label: L; text: string };

const MISSED = new Set(["no_answer", "voicemail", "call_back"]);

// The texts a seller can start from for this contact, the likeliest first: a reminder when a
// meeting is set, a "sorry I missed you" after a call nobody took, a first hello when nobody has
// reached them yet. `link`: the seller's booking link, when it is open. `when` writes a meeting's
// time in the seller's own clock.
export function textTemplates(facts: ScriptFacts, tongue: Tongue, link: string | null, when: (iso: string) => string, now = Date.now()): TextTemplate[] {
  const fr = tongue === "fr";
  const first = facts.firstName.trim();
  const hi = fr ? `Bonjour ${first}` : `Hi ${first}`;
  const me = fr ? `${facts.seller} de ${facts.studio}` : `${facts.seller} from ${facts.studio}`;
  const out: TextTemplate[] = [];
  const meeting = facts.meetingAt && Date.parse(facts.meetingAt) > now ? facts.meetingAt : null;

  if (meeting) {
    out.push({
      id: "reminder",
      label: { en: "Meeting reminder", fr: "Rappel du rendez-vous" },
      text: fr ? `${hi}, petit rappel de notre rendez-vous ${when(meeting)}. À bientôt! ${me}` : `${hi}, a quick reminder of our meeting ${when(meeting)}. Talk soon! ${me}`,
    });
  }
  if (facts.last && MISSED.has(facts.last.outcome)) {
    out.push({
      id: "missed",
      label: { en: "I tried to call", fr: "J'ai essayé d'appeler" },
      text: fr ? `${hi}, c'est ${me}. J'ai essayé de vous appeler. À quel moment puis-je vous rappeler?` : `${hi}, it's ${me}. I tried to call you. When is a good time to call you back?`,
    });
  }
  if (!facts.last || facts.stage === "new") {
    const why =
      facts.source === "meta"
        ? fr ? "Merci d'avoir rempli notre formulaire!" : "Thanks for filling in our form!"
        : facts.source === "quiz"
          ? fr ? "Merci d'avoir répondu à notre questionnaire!" : "Thanks for taking our quiz!"
          : fr ? "Merci de votre intérêt!" : "Thanks for your interest!";
    out.push({
      id: "hello",
      label: { en: "First hello", fr: "Premier contact" },
      text: fr ? `${hi}, ici ${me}. ${why} Quand puis-je vous appeler? Répondez STOP pour ne plus recevoir de textos.` : `${hi}, it's ${me}. ${why} When can I call you? Reply STOP to stop these texts.`,
    });
  }
  if (link && !meeting) {
    out.push({
      id: "link",
      label: { en: "Booking link", fr: "Lien pour réserver" },
      text: fr ? `${hi}, vous pouvez choisir le moment qui vous convient ici : ${link} ${me}` : `${hi}, you can pick a time that suits you here: ${link} ${me}`,
    });
  }
  if (facts.last && (facts.last.outcome === "talked" || facts.last.outcome === "booked")) {
    out.push({
      id: "thanks",
      label: { en: "Thanks for the call", fr: "Merci pour l'appel" },
      text: fr ? `Merci pour l'appel, ${first}! Écrivez-moi ici si vous avez des questions. ${me}` : `Thanks for the call, ${first}! Text me here if you have any questions. ${me}`,
    });
  }
  return out.map((x) => ({ ...x, text: tidyText(x.text) }));
}

// Why a text didn't go, in plain words. The server keeps the phone company's code (Twilio's), or
// one of its own words; the screen says it in the reader's language.
const PROBLEMS: Record<string, L> = {
  stopped: { en: "They asked for no more texts. They can write START to get them again.", fr: "Cette personne a demandé de ne plus recevoir de textos. Elle peut écrire START pour les recevoir à nouveau." },
  unreached: { en: "Couldn't reach Twilio. Try again in a minute.", fr: "Impossible de joindre Twilio. Réessayez dans une minute." },
  "20003": { en: "Twilio no longer accepts the studio's keys. A manager pastes them again in CRM › Phone.", fr: "Twilio n'accepte plus les clés du studio. Un gestionnaire les colle à nouveau dans CRM › Téléphone." },
  "21211": { en: "This number can't get texts. Check it.", fr: "Ce numéro ne peut pas recevoir de textos. Vérifiez-le." },
  "21266": { en: "That's the studio's own number.", fr: "C'est le numéro du studio." },
  "21408": { en: "Texts to this country are off in Twilio: Messaging › Settings › Geo permissions.", fr: "Les textos vers ce pays sont désactivés dans Twilio : Messaging › Settings › Geo permissions." },
  "21606": { en: "The studio's number can't send texts. A manager picks one that can in CRM › Phone.", fr: "Le numéro du studio ne peut pas envoyer de textos. Un gestionnaire en choisit un qui le peut dans CRM › Téléphone." },
  "21608": { en: "A trial Twilio account only texts numbers verified at Twilio. Upgrade the account.", fr: "Un compte Twilio d'essai ne texte que les numéros vérifiés chez Twilio. Passez au compte payant." },
  "21610": { en: "They replied STOP: Twilio sends them no more texts until they write START.", fr: "Cette personne a répondu STOP : Twilio ne lui envoie plus de textos tant qu'elle n'écrit pas START." },
  "21612": { en: "Twilio can't text this number from the studio's number.", fr: "Twilio ne peut pas texter ce numéro depuis le numéro du studio." },
  "21614": { en: "This number doesn't get texts: it's likely a landline. Call instead.", fr: "Ce numéro ne reçoit pas de textos : c'est sans doute une ligne fixe. Appelez plutôt." },
  "30003": { en: "Their phone couldn't be reached (off or out of service).", fr: "Leur téléphone était injoignable (éteint ou hors service)." },
  "30004": { en: "They blocked texts from this number.", fr: "Cette personne bloque les textos de ce numéro." },
  "30005": { en: "This number doesn't exist anymore.", fr: "Ce numéro n'existe plus." },
  "30006": { en: "It's a landline: it can't get texts. Call instead.", fr: "C'est une ligne fixe : elle ne reçoit pas de textos. Appelez plutôt." },
  "30007": { en: "Their phone company filtered it as unwanted. Write it more personally, without a link.", fr: "Leur opérateur l'a filtré comme indésirable. Écrivez-le de façon plus personnelle, sans lien." },
  "30034": { en: "US phone companies block texts from numbers not registered at Twilio (A2P 10DLC).", fr: "Les opérateurs américains bloquent les textos des numéros non enregistrés chez Twilio (A2P 10DLC)." },
};
const UNKNOWN: L = { en: "The text didn't go through. Try again, or call.", fr: "Le texto n'est pas passé. Réessayez, ou appelez." };

export const textProblem = (code: string | null | undefined): L => (code && PROBLEMS[code]) || UNKNOWN;
