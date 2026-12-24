// Where a contact came from, for the person about to call them: the ad and the form they sent,
// with what they answered, or how else they got here. Plain data, shared by the screens.

import { l, type L } from "../i18n.ts";
import { STANDARD, type Answer } from "./meta-parse.ts";

export type Origin = {
  kind: "meta" | "quiz" | "booking" | "sms" | "manual" | "other";
  platform: "facebook" | "instagram" | null;
  // "Meta ad", "Quiz"…, and what exactly: the ad, else the form.
  name: L;
  detail: string | null;
  answers: { label: L; value: string }[];
};

export type SentForm = { form_name: string | null; ad_name: string | null; platform: string | null; organic: boolean; answers: unknown };

// Already on the card: the name and the ways to reach them.
const KNOWN = new Set(["full_name", "first_name", "last_name", "email", "phone_number", "work_phone_number"]);

export function originOf(contact: { source: string | null; fromQuiz: boolean }, form: SentForm | null): Origin {
  if (form) {
    const platform = form.platform === "instagram" || form.platform === "facebook" ? form.platform : null;
    const where = platform === "instagram" ? "Instagram" : platform === "facebook" ? "Facebook" : "Meta";
    return {
      kind: "meta",
      platform,
      name: form.organic ? l(`${where} form`, `Formulaire ${where}`) : l(`${where} ad`, `Pub ${where}`),
      detail: form.ad_name ?? form.form_name,
      answers: (Array.isArray(form.answers) ? (form.answers as Answer[]) : []).filter((a) => !KNOWN.has(a.key) && a.value).map((a) => ({ label: a.label ? l(a.label, a.label) : (STANDARD[a.key] ?? l(a.key, a.key)), value: a.value })),
    };
  }
  const plain = (kind: Origin["kind"], name: L): Origin => ({ kind, platform: null, name, detail: null, answers: [] });
  if (contact.fromQuiz) return plain("quiz", l("Quiz", "Questionnaire"));
  if (contact.source === "meta_ads") return plain("meta", l("Meta ad", "Pub Meta"));
  if (contact.source === "booking") return plain("booking", l("Booking link", "Lien de réservation"));
  if (contact.source === "sms") return plain("sms", l("Texted the studio", "A texté le studio"));
  if (!contact.source || contact.source === "manual") return plain("manual", l("Added by hand", "Ajouté à la main"));
  const own = contact.source.charAt(0).toUpperCase() + contact.source.slice(1);
  return plain("other", l(own, own));
}
