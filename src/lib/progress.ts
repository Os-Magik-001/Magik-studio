// What an agent or the edit engine is doing right now ("Watching the footage"), kept in English
// as it is written (engine/src, src/lib/production.ts) and said in the language of whoever reads
// it. A line this file doesn't know is shown as it is.

import type { Lang } from "./i18n.ts";

const comma = (n: string) => n.replace(".", ",");

const FRENCH: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
  // The edit.
  [/^Gathering the script, brand kit and footage/, "Rassemble le script, la marque et les images"],
  [/^Fetching (.+) from Google Drive \((\d+) of (\d+)\)(?:: (\d+)%)?/, (m) => `Récupère ${m[1]} dans Google Drive (${m[2]} sur ${m[3]})${m[4] ? ` : ${m[4]} %` : ""}`],
  [/^Downloading footage (\d+) of (\d+)/, (m) => `Télécharge les images, ${m[1]} sur ${m[2]}`],
  [/^Watching the footage/, "Regarde les images"],
  [/^Transcribing (.+)/, (m) => `Transcrit ${m[1]}`],
  [/^(?:Claude|The AI) is planning the cut/, "Prépare le montage"],
  [/^The sound designer is scoring the cut/, "Le concepteur sonore habille le montage"],
  [/^Listening to every cut/, "Écoute chaque coupe"],
  [/^(?:Claude|The AI) is designing the graphics/, "Dessine les animations"],
  [/^Checking the design \(round (\d+)\)/, (m) => `Vérifie les animations (tour ${m[1]})`],
  [/^Rendering (?:the graphics|with the engine's graphics)/, "Calcule les animations"],
  [/^Rendering the cut with its repaired edits/, "Recalcule le montage avec ses coupes corrigées"],
  [/^Rendering the (?:reviewed|scored|final) cut, ([\d.]+)s/, (m) => `Calcule la vidéo, ${comma(m[1])} s`],
  [/^Rendering ([\d.]+)s/, (m) => `Calcule la vidéo, ${comma(m[1])} s`],
  [/^Drawing the same cut in its new look, ([\d.]+)s/, (m) => `Redessine le montage dans son nouveau style, ${comma(m[1])} s`],
  [/^Watching the cut back/, "Regarde le montage"],
  [/^Turning the footage upright/, "Remet les images à l'endroit"],
  [/^Checking every skill and request/, "Vérifie chaque demande et chaque règle"],
  [/^Checking every request/, "Vérifie chaque demande"],
  [/^Moving the graphics off the faces/, "Dégage les visages"],
  [/^(?:Claude|The AI) is reviewing its own cut/, "Relit son propre montage"],
  // The covers.
  [/^Looking for the best frames/, "Cherche les meilleures images"],
  [/^Choosing the frame and the words/, "Choisit l'image et les mots"],
  [/^Drawing the covers/, "Dessine les miniatures"],
  [/^Preparing the timeline/, "Prépare la ligne de temps"],
  // The references and the research.
  [/^Fetching the video/, "Récupère la vidéo"],
  [/^(?:Claude|The AI) is breaking it down/, "Analyse la vidéo"],
  [/^Watching a reference the studio added(?: \((.+)\))?/, (m) => `Regarde une référence du studio${m[1] ? ` (${m[1]})` : ""}`],
  [/^Searching Instagram: (.+)/, (m) => `Cherche sur Instagram : ${m[1]}`],
  [/^Watching reel (\d+) of (\d+)/, (m) => `Regarde la vidéo ${m[1]} sur ${m[2]}`],
  [/^(?:Claude|The AI) is studying the reels/, "Étudie les vidéos"],
  [/^Measuring (\d+) of (\d+)/, (m) => `Mesure ${m[1]} sur ${m[2]}`],
  // The strategy, the plan and the scripts.
  [/^Reading the client's answers/, "Lit les réponses du client"],
  [/^Writing the brand strategy/, "Écrit la stratégie de marque"],
  [/^Reading the strategy and the research/, "Lit la stratégie et la recherche"],
  [/^Planning (\d+) videos?/, (m) => `Planifie ${m[1]} vidéo${m[1] === "1" ? "" : "s"}`],
  [/^Making the client's changes/, "Fait les changements du client"],
  [/^Writing the script/, "Écrit le script"],
];

export function progressText(text: string | null | undefined, lang: Lang): string | null {
  if (!text) return null;
  if (lang !== "fr") return text;
  for (const [says, french] of FRENCH) {
    const m = says.exec(text);
    if (m) return typeof french === "string" ? french : french(m);
  }
  return text;
}
