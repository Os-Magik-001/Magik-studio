// The agent that texts new leads on its own: when each text goes, when it stops, and what it says
// when nobody writes it better. Pure, so it can be tested: src/lib/crm/text-agent.test.ts. The
// reading, the writing and the sending are in text-agent-run.ts.

import { l, type L } from "../i18n.ts";
import { zonedDate, zonedTime } from "./slots.ts";
import { tidyText } from "./texts.ts";

type Tongue = "en" | "fr";

export const AGENT_ZONE = "America/Toronto";
const DAY = 86_400_000;

// A hello, then three reminders: the next day, two days later, four days after that.
export const STEPS: { label: L; when: L }[] = [
  { label: l("Hello", "Bonjour"), when: l("Right away", "Tout de suite") },
  { label: l("First reminder", "Premier rappel"), when: l("The next day", "Le lendemain") },
  { label: l("Second reminder", "Deuxième rappel"), when: l("After 3 days", "Après 3 jours") },
  { label: l("Last text", "Dernier texto"), when: l("After 7 days", "Après 7 jours") },
];
const WAIT = [1, 2, 4];
// The time of day of each reminder: people don't look at their phone at the same moment every day.
const AT = [10 * 60 + 30, 16 * 60 + 45, 12 * 60 + 15];

// Christmas and New Year's Day: no reminders.
const DAYS_OFF = ["12-25", "01-01"];

// From and to, in minutes after midnight: nobody is texted early or late, nor reminded on a Sunday
// or a day off.
function hours(date: string, reminder: boolean): [number, number] | null {
  if (reminder && DAYS_OFF.includes(date.slice(5))) return null;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (day === 0) return reminder ? null : [10 * 60, 18 * 60];
  if (day === 6) return [10 * 60, 18 * 60];
  return [9 * 60, 20 * 60];
}
const later = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

// This instant when texts may go then, or the next one at which they may.
export function openAt(instant: number, reminder: boolean, zone = AGENT_ZONE): number {
  const today = zonedDate(instant, zone);
  for (let i = 0; i < 8; i++) {
    const date = later(today, i);
    const open = hours(date, reminder);
    if (!open) continue;
    const from = zonedTime(date, open[0], zone);
    if (instant <= from) return from;
    if (instant < zonedTime(date, open[1], zone)) return instant;
  }
  return instant + DAY;
}

// A few minutes of its own for each lead, always the same, so that texts don't all go at once.
export const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);

// When the text after this one goes. Null: this was the last.
export function nextAt(step: number, sentAt: number, seed: number, zone = AGENT_ZONE): number | null {
  const wait = WAIT[step];
  if (!wait) return null;
  return openAt(zonedTime(later(zonedDate(sentAt, zone), wait), AT[step] + (seed % 35), zone), true, zone);
}

// ---------------------------------------------------------------- When it stops

export type Why = "replied" | "stop" | "team" | "stage" | "manual" | "number" | "failed";
export const WHY: Record<Why, L> = {
  replied: l("Replied", "A répondu"),
  stop: l("Asked for no more texts", "Ne veut plus de textos"),
  team: l("Your team took over", "Votre équipe a pris le relais"),
  stage: l("Moved in the pipeline", "Avancé dans le pipeline"),
  manual: l("Stopped by hand", "Arrêté à la main"),
  number: l("Number doesn't get texts", "Numéro sans textos"),
  failed: l("Not delivered", "Pas livré"),
};

export type Followed = {
  stage: string;
  isClient: boolean;
  asksNoMore: boolean;
  // They wrote, or rang the studio.
  wrote: boolean;
  // Someone of the team texted them.
  teamWrote: boolean;
  // How the team's calls with them went, the latest first.
  calls: string[];
  meeting: boolean;
  // The agent's last text to them didn't get there.
  lastFailed: boolean;
};

const MISSED = new Set(["no_answer", "voicemail"]);

// Why no more texts go to this lead, or null when the next one can. A call nobody picked up
// doesn't stop the agent: a text is what gets an answer then.
export function stopsFor(f: Followed): Why | null {
  if (f.asksNoMore) return "stop";
  if (f.wrote) return "replied";
  if (f.teamWrote || f.calls.some((c) => !MISSED.has(c))) return "team";
  if (f.isClient || f.meeting) return "stage";
  if (f.stage !== "new" && !(f.stage === "contacted" && f.calls.length)) return "stage";
  return f.lastFailed ? "failed" : null;
}

// What the phone company's refusal means for this lead: the number itself (no more tries), a
// number that said STOP, or the studio's own line (tried again later).
export function refusal(problem: string): "number" | "stop" | "later" {
  if (problem === "21610") return "stop";
  return ["21211", "21266", "21408", "21612", "21614", "21635"].includes(problem) ? "number" : "later";
}

// Only Canada and the United States: elsewhere the hours and the rules are others.
export const canText = (number: string | null) => !!number && /^\+1[2-9]\d{9}$/.test(number);

// ---------------------------------------------------------------- What it says

export type TextFacts = {
  step: number;
  tongue: Tongue;
  firstName: string;
  // In whose name it writes: the studio, or the client whose ad brought this lead.
  business: string;
  source: "meta" | "quiz";
  offer: string | null;
  answers: { label: string; value: string }[];
  // Where they can pick a time themselves.
  link: string | null;
};

const STOP_LINE: Record<Tongue, [first: string, next: string]> = {
  fr: ["Répondez STOP pour ne plus recevoir de textos.", "STOP pour arrêter."],
  en: ["Reply STOP to stop these texts.", "Reply STOP to stop."],
};

// Every text says who writes and how to stop.
export const withStop = (body: string, facts: Pick<TextFacts, "step" | "tongue">) => tidyText(`${body.trim()} ${STOP_LINE[facts.tongue][facts.step === 0 ? 0 : 1]}`);

// The text as the app writes it by itself.
export function plainText(f: TextFacts): string {
  const fr = f.tongue === "fr";
  const hi = fr ? `Bonjour ${f.firstName}` : `Hi ${f.firstName}`;
  const me = fr ? `ici ${f.business}` : `it's ${f.business}`;
  const body = [
    () =>
      f.source === "quiz"
        ? fr ? `${hi}, ${me}. Merci d'avoir répondu à notre questionnaire! Quel est le bon moment pour vous appeler?` : `${hi}, ${me}. Thanks for taking our quiz! When is a good time to call you?`
        : fr ? `${hi}, ${me}. Merci d'avoir rempli notre formulaire! Quel est le bon moment pour vous appeler?` : `${hi}, ${me}. Thanks for filling in our form! When is a good time to call you?`,
    () =>
      f.link
        ? fr ? `${hi}, ${me}. Vous pouvez choisir l'heure de notre appel ici : ${f.link}` : `${hi}, ${me}. You can pick the time of our call here: ${f.link}`
        : fr ? `${hi}, ${me}. Préférez-vous qu'on vous appelle le matin, l'après-midi ou le soir?` : `${hi}, ${me}. Should we call you in the morning, the afternoon or the evening?`,
    () => (fr ? `${hi}, ${me}. Avez-vous des questions avant qu'on se parle? Répondez ici, on vous lit.` : `${hi}, ${me}. Any questions before we talk? Reply here, we read every text.`),
    () => (fr ? `${hi}, ${me}. C'est notre dernier texto. Si vous voulez en parler plus tard, écrivez-nous ici.` : `${hi}, ${me}. This is our last text. If you'd like to talk later, just write to us here.`),
  ][Math.min(f.step, 3)]();
  return withStop(body, f);
}

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// A text written by the model, ready to go; null when it isn't one the studio would send: it must
// say who writes, stay short, and hold no link, figure or gap that didn't come from the studio.
export function fitText(written: string, f: TextFacts): string | null {
  const body = tidyText(written.replace(/\s+/g, " "));
  if (body.length < 20 || body.length > 300) return null;
  if (!plain(body).includes(plain(f.business))) return null;
  if (/\p{Extended_Pictographic}|[[\]{}<>*_#]/u.test(f.link ? body.replace(f.link, "") : body)) return null;
  const rest: string = f.link ? body.split(f.link).join(" ") : body;
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|ca|net|org|app|io|co)\b/i.test(rest.replace(new RegExp(escape(f.business), "gi"), " "))) return null;
  if (/\bstop\b/i.test(rest)) return null;
  const known = [f.offer, f.business, f.firstName, ...f.answers.flatMap((a) => [a.label, a.value])].join(" ");
  const figures: string[] = known.match(/\d+/g) ?? [];
  if ((rest.match(/\d+/g) ?? []).some((n) => !figures.includes(n))) return null;
  return withStop(body, f);
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
