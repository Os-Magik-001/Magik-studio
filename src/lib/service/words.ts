import { l, type L } from "@/lib/i18n";
import type { Outcome, Reason, Section, Topic } from "./queue";

// What the client service says: why a client is on the list, what to open the call with, and
// what a client can ask about. Shared by the team's screens and the client's.

export const TOPIC: Record<Topic, L> = {
  video: l("A video", "Une vidéo"),
  shoot: l("A shoot", "Un tournage"),
  billing: l("A bill", "Une facture"),
  account: l("My account", "Mon compte"),
  other: l("Something else", "Autre chose"),
};

export const REASON: Record<Reason, L> = {
  asked: l("Wants a call", "Veut un appel"),
  missed: l("Called you, no answer", "A appelé, sans réponse"),
  question: l("Asked a question", "A posé une question"),
  promised: l("Call back", "À rappeler"),
  unhappy: l("Unhappy with the shoot", "Déçu du tournage"),
  shoot: l("Shoot coming up", "Tournage bientôt"),
  approval: l("Has something to approve", "A quelque chose à approuver"),
  setup: l("Setup not finished", "Installation à finir"),
  invoice: l("Invoice overdue", "Facture en retard"),
  delivered: l("First video delivered", "Première vidéo livrée"),
  quiet: l("A month without news", "Un mois sans nouvelles"),
};

export const SECTION: Record<Section, L> = {
  now: l("Waiting for your call", "Attendent votre appel"),
  planned: l("Planned", "Prévus"),
  hello: l("Check in", "Prendre des nouvelles"),
};

export const OUTCOME: Record<Outcome, L> = {
  solved: l("Solved", "Réglé"),
  follow_up: l("To follow up", "À suivre"),
  no_answer: l("No answer", "Pas de réponse"),
  voicemail: l("Left a message", "Message laissé"),
};
export const outcomeLabel = (id: string): L => OUTCOME[id as Outcome] ?? l(id, id);

// The first words of the call, in the client's language, to read out loud.
export function opening(reason: Reason | null, who: { client: string | null; caller: string; studio: string; topic: Topic | null; title: string | null; script: boolean; invoice: string | null }, fr: boolean): string {
  const hello = fr ? `Bonjour${who.client ? ` ${who.client}` : ""}, c'est ${who.caller} de ${who.studio}.` : `Hi${who.client ? ` ${who.client}` : ""}, it's ${who.caller} from ${who.studio}.`;
  const about: Partial<Record<Topic, [string, string]>> = { video: ["about a video", "au sujet d'une vidéo"], shoot: ["about a shoot", "au sujet d'un tournage"], billing: ["about a bill", "au sujet d'une facture"], account: ["about your account", "au sujet de votre compte"] };
  const topic = who.topic ? about[who.topic] : undefined;
  const say = (en: string, french: string) => `${hello} ${fr ? french : en}`;
  switch (reason) {
    case "asked":
      return say(`You asked for a call${topic ? ` ${topic[0]}` : ""}. How can I help?`, `Vous vouliez qu'on vous appelle${topic ? ` ${topic[1]}` : ""}. Comment puis-je vous aider ?`);
    case "missed":
      return say("Sorry we missed your call. How can I help?", "Pardon, on a manqué votre appel. Comment puis-je vous aider ?");
    case "question":
      return say("I got your question, and I'm calling to answer it.", "J'ai reçu votre question, je vous appelle pour y répondre.");
    case "promised":
      return say("I'm calling you back, as promised.", "Je vous rappelle, comme promis.");
    case "unhappy":
      return say("I read what you said about the shoot. What went wrong, and how can we make it right?", "J'ai lu votre avis sur le tournage. Qu'est-ce qui n'a pas été, et comment on se rattrape ?");
    case "shoot":
      return say("Your shoot is coming up. Is everything ready on your side?", "Votre tournage approche. Tout est prêt de votre côté ?");
    case "approval": {
      const what = who.title ? (fr ? ` « ${who.title} »` : ` "${who.title}"`) : "";
      return who.script
        ? say(`Your script${what} is waiting for your OK. Did you get a chance to read it?`, `Votre script${what} attend votre accord. Avez-vous eu le temps de le lire ?`)
        : say(`Your video${what} is waiting for your OK. Did you get a chance to watch it?`, `Votre vidéo${what} attend votre accord. Avez-vous eu le temps de la regarder ?`);
    }
    case "setup":
      return say("There are just a few steps left to get you started. Shall we do them together?", "Il reste quelques étapes pour démarrer. On les fait ensemble ?");
    case "invoice":
      return say(`I'm calling about invoice ${who.invoice ?? ""}. Did you receive it?`.replace("  ", " "), `Je vous appelle pour la facture ${who.invoice ?? ""}. L'avez-vous bien reçue ?`.replace(" .", "."));
    case "delivered":
      return say("Your first video is out. What do you think of it?", "Votre première vidéo est livrée. Qu'en pensez-vous ?");
    default:
      return say("I'm just checking in. How are things going for you?", "Je prends de vos nouvelles. Comment ça se passe de votre côté ?");
  }
}
