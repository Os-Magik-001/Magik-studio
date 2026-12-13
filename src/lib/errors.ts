// What people see when something fails: never the AI service's raw error (a status code, its
// JSON and a request id), only what it means for them. Other messages pass through as they are.
// The edit engine keeps its own copy (engine/src/errors.ts).

import { translator, type Lang } from "@/lib/i18n";

const STORED: Record<string, string> = {
  "Not enough credits.": "Pas assez de crédits.",
  "The AI is busy right now. Try again in a few minutes.": "L'IA est occupée. Réessayez dans quelques minutes.",
  "Too many requests right now. Try again in a minute.": "Trop de demandes en ce moment. Réessayez dans une minute.",
  "The AI isn't connected right now.": "L'IA n'est pas connectée pour le moment.",
  "The AI couldn't answer.": "L'IA n'a pas pu répondre.",
  "The agent declined this request.": "L'agent a refusé cette demande.",
  "The agent's answer came back incomplete. Try again.": "La réponse de l'agent est incomplète. Réessayez.",
};

const RAW = /\b\d{3} \{"type":"error"[\s\S]*$/;

export function friendlyError(message: string, lang?: Lang): string;
export function friendlyError(message: string | null | undefined, lang?: Lang): string | null;
export function friendlyError(message: string | null | undefined, lang: Lang = "en") {
  if (!message) return message ?? null;
  const t = translator(lang);
  // Already friendly, stored in English by the agents' worker: said in the reader's language.
  const known = STORED[message.trim()];
  if (known) return t(message, known);
  if (/credit balance is too low/i.test(message)) return t("Not enough credits.", "Pas assez de crédits.");
  if (!message.includes('"type":"error"')) return message;
  if (/overloaded_error|"api_error"/.test(message)) return t("The AI is busy right now. Try again in a few minutes.", "L'IA est occupée. Réessayez dans quelques minutes.");
  if (/rate_limit_error/.test(message)) return t("Too many requests right now. Try again in a minute.", "Trop de demandes en ce moment. Réessayez dans une minute.");
  if (/authentication_error|permission_error/.test(message)) return t("The AI isn't connected right now.", "L'IA n'est pas connectée pour le moment.");
  // Anything else: the service's own sentence, after what the app was doing.
  const inner = message.match(/"error":\{"type":"[a-z_]+","message":"((?:[^"\\]|\\.)*)"/)?.[1];
  let meaning = t("The AI couldn't answer.", "L'IA n'a pas pu répondre.");
  try {
    if (inner) meaning = JSON.parse(`"${inner}"`);
  } catch {}
  const before = message.replace(RAW, "").trim().replace(/[:\s]+$/, "");
  return before ? `${before}: ${meaning}` : meaning;
}
