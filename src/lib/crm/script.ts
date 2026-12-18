// A short script for one call, written from what is known about the contact: how they came in,
// what the quiz found, what happened on the last call, whether a meeting is set. No two contacts
// get quite the same one, and it stays short: a caller reads a line at a glance, then talks.
// Pure: the same facts always give the same script. In English or in French.

export type Tongue = "en" | "fr";
type L = Record<Tongue, string>;

// What the quiz found, already in words (in each language).
export type QuizFacts = {
  level: number;
  levelName: L;
  // Which of the five engines holds them back, and what that looks like, in one line.
  brake: "offer" | "visibility" | "sales" | "loyalty" | "organisation";
  brakeLine: L;
  // They said they have nothing to put in for now.
  noBudget: boolean;
  // They want to start right away.
  startsNow: boolean;
  // They asked to be called, and when suits them.
  wantsCall: boolean;
  callTime: "morning" | "afternoon" | "evening" | null;
};

export type ScriptFacts = {
  seller: string;
  studio: string;
  firstName: string;
  business: string | null;
  source: "quiz" | "booking" | "manual" | "meta";
  stage: string;
  quiz: QuizFacts | null;
  // They sent one of the studio's Meta lead forms: which, where, how long ago, and one answer of
  // their own worth bringing up.
  meta?: { form: string | null; platform: "facebook" | "instagram" | null; minutesAgo: number; answer: { label: string; value: string } | null } | null;
  // The last call made to them: how it went, how many days ago, what was noted.
  last: { outcome: string; daysAgo: number; notes: string | null } | null;
  // A meeting ahead, as an instant.
  meetingAt: string | null;
  // The caller has a booking link open.
  hasLink: boolean;
};

export type Script = { steps: { label: string; say: string }[]; voicemail: string };

// The language the script opens in: the contact's own when they told it (the quiz is taken in
// one; French is never a default), else the caller's, the language their screens are in.
export const tongueFor = (contact: { locale: string | null; quiz: boolean }, caller: Tongue): Tongue => (contact.locale === "fr" ? "fr" : contact.quiz ? "en" : caller);

const LABELS: Record<string, L> = {
  open: { en: "Open", fr: "Ouverture" },
  why: { en: "Why you're calling", fr: "Pourquoi vous appelez" },
  ask: { en: "Ask", fr: "Demandez" },
  next: { en: "Offer the next step", fr: "Proposez la suite" },
  maybe: { en: "If they hesitate", fr: "S'ils hésitent" },
};

// The engine that holds them back, as it is said in a sentence.
const BRAKE: Record<QuizFacts["brake"], L> = {
  offer: { en: "your offer", fr: "votre offre" },
  visibility: { en: "visibility", fr: "la visibilité" },
  sales: { en: "sales", fr: "la vente" },
  loyalty: { en: "loyalty", fr: "la fidélité" },
  organisation: { en: "organisation", fr: "l'organisation" },
};
// "People ask, then don't buy." → "people ask, then don't buy" (it follows a colon).
const after = (line: string) => line.charAt(0).toLowerCase() + line.slice(1).replace(/\.$/, "");

// Two questions by what holds the business back: they get the person talking about it.
const ASK: Record<QuizFacts["brake"] | "none", L> = {
  offer: { en: "What do you sell most today? If a new client could only buy one thing from you, what should it be?", fr: "Que vendez-vous le plus aujourd'hui ? Si un nouveau client ne pouvait acheter qu'une chose, laquelle ?" },
  visibility: { en: "How do new clients find you today? How many new requests do you get in a normal week?", fr: "Comment les nouveaux clients vous trouvent-ils aujourd'hui ? Combien de nouvelles demandes par semaine ?" },
  sales: { en: "When someone asks about you, what happens next? Out of ten who ask, how many buy?", fr: "Quand quelqu'un se renseigne, que se passe-t-il ensuite ? Sur dix demandes, combien achètent ?" },
  loyalty: { en: "How often does a client come back? What do you do today to bring a past client back?", fr: "À quelle fréquence un client revient-il ? Que faites-vous aujourd'hui pour faire revenir un ancien client ?" },
  organisation: { en: "What takes most of your time each week? What would you hand over first if you could?", fr: "Qu'est-ce qui prend le plus de votre temps chaque semaine ? Que délégueriez-vous en premier ?" },
  none: { en: "How do new clients find you today? What would you like more of in the next three months?", fr: "Comment les nouveaux clients vous trouvent-ils aujourd'hui ? Que voulez-vous de plus d'ici trois mois ?" },
};

// How long ago a form was sent, in a sentence.
const sentAgo = (minutes: number, t: Tongue) =>
  t === "fr"
    ? minutes < 15 ? "il y a quelques minutes" : minutes < 180 ? "tout à l'heure" : minutes < 1440 ? "aujourd'hui" : minutes < 2880 ? "hier" : `il y a ${Math.floor(minutes / 1440)} jours`
    : minutes < 15 ? "a few minutes ago" : minutes < 180 ? "earlier today" : minutes < 1440 ? "today" : minutes < 2880 ? "yesterday" : `${Math.floor(minutes / 1440)} days ago`;
const WHERE: Record<"facebook" | "instagram", string> = { facebook: "Facebook", instagram: "Instagram" };

// Someone who sent a lead form: what made them do it.
const ASK_META: L = { en: "What made you fill in the form? What would you like to change first?", fr: "Qu'est-ce qui vous a donné envie de remplir le formulaire ? Que voulez-vous changer en premier ?" };

const ago = (days: number, t: Tongue) =>
  t === "fr" ? (days <= 0 ? "plus tôt aujourd'hui" : days === 1 ? "hier" : `il y a ${days} jours`) : days <= 0 ? "earlier today" : days === 1 ? "yesterday" : `${days} days ago`;
const TIME: Record<string, L> = { morning: { en: "in the morning", fr: "le matin" }, afternoon: { en: "in the afternoon", fr: "l'après-midi" }, evening: { en: "in the evening", fr: "le soir" } };
// A note worth quoting back: short, on one line.
const quote = (notes: string | null) => {
  const line = (notes ?? "").split("\n")[0].trim();
  return line.length >= 4 && line.length <= 140 ? line.replace(/[.\s]+$/, "") : null;
};

export function callScript(f: ScriptFacts, t: Tongue, when: (iso: string, t: Tongue) => string = defaultWhen): Script {
  const fr = t === "fr";
  const them = f.business && f.business.toLowerCase() !== f.firstName.toLowerCase() ? f.business : fr ? "votre entreprise" : "your business";
  const named = !!f.business && f.business.toLowerCase() !== f.firstName.toLowerCase();
  const likeThem = named ? (fr ? `des entreprises comme ${f.business}` : `businesses like ${f.business}`) : fr ? "des entreprises comme la vôtre" : "businesses like yours";
  // A time never ends the sentence with a second full stop ("2:30 p.m..").
  const at = (iso: string) => when(iso, t).replace(/\.$/, "");
  const said = f.last ? quote(f.last.notes) : null;
  const steps: Script["steps"] = [];
  const add = (key: keyof typeof LABELS, say: string) => steps.push({ label: LABELS[key][t], say });

  add("open", fr ? `Bonjour ${f.firstName}, c'est ${f.seller} de ${f.studio}. Avez-vous deux minutes ?` : `Hi ${f.firstName}, it's ${f.seller} from ${f.studio}. Do you have two minutes?`);

  // Why: the most recent thing that ties the caller to them comes first.
  const why: string[] = [];
  if (f.meetingAt) {
    why.push(fr ? `Je vous appelle pour confirmer notre rendez-vous de ${at(f.meetingAt)}. C'est toujours bon pour vous ?` : `I'm calling to confirm our meeting on ${at(f.meetingAt)}. Is that still good for you?`);
  } else if (f.last && ["no_answer", "voicemail"].includes(f.last.outcome)) {
    why.push(fr ? `J'ai essayé de vous joindre ${ago(f.last.daysAgo, t)}.` : `I tried to reach you ${ago(f.last.daysAgo, t)}.`);
  } else if (f.last?.outcome === "call_back") {
    why.push(fr ? `Vous m'aviez demandé de vous rappeler${said ? ` : « ${said} »` : ""}.` : `You asked me to call you back${said ? `: “${said}”` : ""}.`);
  } else if (f.last && ["talked", "booked"].includes(f.last.outcome)) {
    why.push(fr ? `On s'est parlé ${ago(f.last.daysAgo, t)}.${said ? ` J'avais noté : « ${said} ».` : ""} Je voulais voir où vous en êtes.` : `We spoke ${ago(f.last.daysAgo, t)}.${said ? ` I noted: “${said}”.` : ""} I wanted to see where you are with it.`);
  }
  if (!f.meetingAt && !(f.last && ["call_back", "talked", "booked"].includes(f.last.outcome))) {
    if (f.quiz) {
      const q = f.quiz;
      why.push(
        fr
          ? `${q.wantsCall ? `Vous avez demandé qu'on vous appelle${q.callTime ? ` ${TIME[q.callTime].fr}` : ""} après notre questionnaire.` : `Vous avez rempli notre questionnaire sur ${them}.`} Il vous place au niveau ${q.level}, ${q.levelName.fr}. Ce qui vous freine le plus, c'est ${BRAKE[q.brake].fr} : ${after(q.brakeLine.fr)}.`
          : `${q.wantsCall ? `You asked for a call${q.callTime ? ` ${TIME[q.callTime].en}` : ""} after our quiz.` : `You took our quiz about ${them}.`} It puts you at level ${q.level}, ${q.levelName.en}. What holds you back most is ${BRAKE[q.brake].en}: ${after(q.brakeLine.en)}.`,
      );
    } else if (f.source === "meta" && f.meta) {
      const m = f.meta;
      const where = m.platform ? WHERE[m.platform] : fr ? "Facebook ou Instagram" : "Facebook or Instagram";
      const form = m.form ? (fr ? ` (« ${m.form} »)` : ` (“${m.form}”)`) : "";
      const answer = m.answer ? (fr ? ` Vous avez répondu « ${m.answer.value} » à « ${m.answer.label} ».` : ` You answered “${m.answer.value}” to “${m.answer.label}”.`) : "";
      why.push(fr ? `Vous avez rempli notre formulaire sur ${where} ${sentAgo(m.minutesAgo, t)}${form}.${answer}` : `You filled in our form on ${where} ${sentAgo(m.minutesAgo, t)}${form}.${answer}`);
    } else if (f.source === "booking") {
      why.push(fr ? "Vous avez réservé un appel avec moi : je voulais me présenter avant." : "You booked a call with me: I wanted to say hello before it.");
    } else {
      why.push(fr ? `Je vous appelle parce qu'on aide ${likeThem} à avoir plus de clients grâce à leur contenu.` : `I'm calling because we help ${likeThem} get more clients from their content.`);
    }
  }
  add("why", why.join(" "));

  add("ask", f.source === "meta" && f.meta && !f.quiz ? ASK_META[t] : ASK[f.quiz?.brake ?? "none"][t]);

  // The ask: one clear next step, with two times to choose from.
  let next: string;
  if (f.meetingAt) next = fr ? "Y a-t-il quelque chose que vous aimeriez que je prépare pour notre rendez-vous ?" : "Is there anything you'd like me to prepare for our meeting?";
  else {
    next = fr ? `La suite, c'est un court appel où je vous montre ce qu'on ferait pour ${them}. Demain ou après-demain, qu'est-ce qui vous convient ?` : `The next step is a short call where I show you what we would do for ${them}. Does tomorrow or the day after suit you better?`;
    if (f.quiz?.startsNow) next += fr ? " Vous vouliez commencer tout de suite : on peut le faire cette semaine." : " You said you want to start right away: we can do it this week.";
    else if (f.quiz?.noBudget) next += fr ? " Pas besoin de budget pour en parler : je vous montre par où commencer, et vous décidez." : " No budget is needed to talk: I show you where to start, and you decide.";
    if (f.hasLink) next += fr ? " Je peux aussi vous envoyer mon lien pour choisir l'heure." : " I can also send you my link to pick the time.";
  }
  add("next", next);

  add("maybe", fr ? "« Pas maintenant » : aucun problème. Quand puis-je vous rappeler ? « Envoyez-moi de l'info » : avec plaisir. Qu'est-ce qui compte le plus : plus de demandes, ou plus de oui ?" : "“Not now”: no problem. When should I call you back? “Send me something”: sure. What matters most to you: more requests, or more of them saying yes?");

  const reason = f.meetingAt
    ? fr
      ? `je confirme notre rendez-vous de ${at(f.meetingAt)}`
      : `I'm confirming our meeting on ${at(f.meetingAt)}`
    : f.quiz
      ? fr
        ? "je vous appelle au sujet de votre questionnaire"
        : "I'm calling about your quiz"
      : f.source === "meta" && f.meta
        ? fr
          ? `je vous appelle au sujet de votre demande sur ${f.meta.platform ? WHERE[f.meta.platform] : "Facebook"}`
          : `I'm calling about your request on ${f.meta.platform ? WHERE[f.meta.platform] : "Facebook"}`
      : fr
        ? `je vous appelle au sujet de ${them}`
        : `I'm calling about ${them}`;
  const voicemail = fr ? `Bonjour ${f.firstName}, c'est ${f.seller} de ${f.studio}, ${reason}. Je vous rappelle demain. Bonne journée.` : `Hi ${f.firstName}, it's ${f.seller} from ${f.studio}, ${reason}. I'll try you again tomorrow. Have a good day.`;
  return { steps, voicemail };
}

function defaultWhen(iso: string, t: Tongue) {
  return new Date(iso).toLocaleString(t === "fr" ? "fr-CA" : "en-CA", { weekday: "long", hour: "numeric", minute: "2-digit" });
}
