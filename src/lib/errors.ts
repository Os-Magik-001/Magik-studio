// What people see when something fails: never the AI service's raw error (a status code, its
// JSON and a request id), only what it means for them. Other messages pass through as they are.
// The edit engine keeps its own copy (engine/src/errors.ts).

import { l, translator, type L, type Lang } from "./i18n.ts";

const STORED: Record<string, string> = {
  "Not enough credits.": "Pas assez de crédits.",
  "The AI is busy right now. Try again in a few minutes.": "L'IA est occupée. Réessayez dans quelques minutes.",
  "Too many requests right now. Try again in a minute.": "Trop de demandes en ce moment. Réessayez dans une minute.",
  "The AI isn't connected right now.": "L'IA n'est pas connectée pour le moment.",
  "The AI couldn't answer.": "L'IA n'a pas pu répondre.",
  "The agent declined this request.": "L'agent a refusé cette demande.",
  "The agent's answer came back incomplete. Try again.": "La réponse de l'agent est incomplète. Réessayez.",
  "The agent couldn't finish.": "L'agent n'a pas pu terminer.",
};

// What the edit engine writes when something stops it (engine/src), by how it starts or what it
// says: a key or a service is never named, and French readers read French.
const ENGINE: [RegExp, L][] = [
  [/APIFY_TOKEN|^The trend research isn't connected/, l("The trend research isn't connected right now.", "La recherche de tendances n'est pas connectée pour le moment.")],
  [/^The Apify account is out of credit|^The trend research has used up/, l("The trend research has used up this month's allowance.", "La recherche de tendances a atteint sa limite du mois.")],
  [/^Apify returned \d+|^The search for reels failed/, l("The search for reels failed. Try again later.", "La recherche de vidéos a échoué. Réessayez plus tard.")],
  [/^(?:Apify|The search) found no usable reels/, l("No usable reels were found. Try broader hashtags.", "Aucune vidéo utilisable trouvée. Essayez des hashtags plus larges.")],
  [/^None of the reels could be downloaded/, l("None of the reels could be downloaded.", "Aucune des vidéos n'a pu être téléchargée.")],
  [/ANTHROPIC_API_KEY/, l("The AI isn't connected right now.", "L'IA n'est pas connectée pour le moment.")],
  [/^(?:Claude|The AI) is busy right now/, l("The AI is busy right now. Try again in a few minutes.", "L'IA est occupée. Réessayez dans quelques minutes.")],
  [/couldn't reach (?:Claude|the AI)|^The connection to (?:Claude|the AI) kept dropping/, l("The connection dropped. Try again in a minute.", "La connexion a été coupée. Réessayez dans une minute.")],
  [/^(?:Claude|The AI)(?:'s| ).*(?:came back incomplete|didn't match the format|had no usable shots)|^The sound designer(?:'s answer came back incomplete| didn't finish)/, l("The answer came back incomplete. Try again.", "La réponse est incomplète. Réessayez.")],
  [/^(?:Claude|The AI) declined to/, l("The agent declined this request.", "L'agent a refusé cette demande.")],
  [/^There's no footage on this video/, l("There's no footage on this video.", "Cette vidéo n'a pas encore d'images.")],
  [/^None of the footage files could be read/, l("None of the footage files could be read as video.", "Aucun des fichiers n'a pu être lu comme une vidéo.")],
  [/GOOGLE_SERVICE_ACCOUNT_FILE|Google Drive isn't connected|^Google rejected the engine's Drive/, l("Google Drive isn't connected right now.", "Google Drive n'est pas connecté pour le moment.")],
  [/^Google Drive (?:returned an error|cut a download)/, l("Google Drive didn't answer. Try again in a few minutes.", "Google Drive n'a pas répondu. Réessayez dans quelques minutes.")],
  [/may be private or deleted/, l("This post can't be opened: it may be private or deleted.", "Cette publication ne s'ouvre pas : elle est peut-être privée ou supprimée.")],
  [/^It's over 400 MB/, l("It's over 400 MB: link a shorter video.", "Le fichier dépasse 400 Mo : choisissez une vidéo plus courte.")],
  [/^The file isn't a video/, l("This file isn't a video that can be read.", "Ce fichier n'est pas une vidéo lisible.")],
];
// Footage nobody shared: the address to share it with is what helps.
const SHARE = /(?:Check it's shared with|share the footage with) (\S+@\S+?)\.?$/;

const RAW = /\b\d{3} \{"type":"error"[\s\S]*$/;

export function friendlyError(message: string, lang?: Lang): string;
export function friendlyError(message: string | null | undefined, lang?: Lang): string | null;
export function friendlyError(message: string | null | undefined, lang: Lang = "en") {
  if (!message) return message ?? null;
  const t = translator(lang);
  // Already friendly, stored in English by the agents' worker: said in the reader's language.
  const known = STORED[message.trim()];
  if (known) return t(message, known);
  const share = SHARE.exec(message);
  if (share) return t(`Google Drive won't open the footage. Share it with ${share[1]}.`, `Google Drive refuse d'ouvrir les images. Partagez-les avec ${share[1]}.`);
  const engine = ENGINE.find(([says]) => says.test(message));
  if (engine) return t(engine[1]);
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
