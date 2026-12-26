import { l, type L } from "../i18n.ts";

// Why the clips of a video, or one clip, couldn't be made: what the engine wrote down, said in
// one sentence that tells the person what to do, in their language.

const SAID: [RegExp, L][] = [
  [/isn't shared|check it's shared|share the footage|returned 40[34]|error \(40[34]\)/i, l("This video isn't shared with us. Share it in Google Drive, then try again.", "Cette vidéo n'est pas partagée avec nous. Partagez-la dans Google Drive, puis réessayez.")],
  [/is private/i, l("This video is private. Put it in Google Drive and paste its link.", "Cette vidéo est privée. Mettez-la dans Google Drive et collez son lien.")],
  [/is protected/i, l("This video is protected. Put the original in Google Drive and paste its link.", "Cette vidéo est protégée. Mettez l'original dans Google Drive et collez son lien.")],
  [/isn't online any more/i, l("This video isn't online any more.", "Cette vidéo n'est plus en ligne.")],
  [/still live/i, l("This video is still live. Try again once it is over.", "Cette vidéo est encore en direct. Réessayez quand elle sera terminée.")],
  [/over 5 hours/i, l("This video is over 5 hours long. Cut it in parts first.", "Cette vidéo dure plus de 5 heures. Coupez-la d'abord en parties.")],
  [/link can't be used|can't be fetched/i, l("This link can't be opened. Put the video in Google Drive and paste its link.", "Ce lien ne s'ouvre pas. Mettez la vidéo dans Google Drive et collez son lien.")],
  [/has no picture/i, l("This file has no picture: it's only sound.", "Ce fichier n'a pas d'image : c'est seulement du son.")],
  [/has no sound/i, l("This video has no sound. Clips are cut on what people say.", "Cette vidéo n'a pas de son. Les clips se coupent sur ce que les gens disent.")],
  [/^Nobody speaks/i, l("Nobody speaks in this video. Clips are cut on what people say.", "Personne ne parle dans cette vidéo. Les clips se coupent sur ce que les gens disent.")],
  [/footage of this clip is gone|footage can't be found|no footage/i, l("The long video isn't there any more. Put it back, then try again.", "La longue vidéo n'est plus là. Remettez-la, puis réessayez.")],
  [/words of this clip/i, l("These words can't be found in the sound. Choose others.", "Ces paroles sont introuvables dans le son. Choisissez-en d'autres.")],
  [/disk is full/i, l("There's no room left for this video right now. Tell the studio's manager.", "Il n'y a plus de place pour cette vidéo pour l'instant. Avisez la direction du studio.")],
  [/not enough credits/i, l("There are no credits left. Add some, then try again.", "Il ne reste plus de crédits. Ajoutez-en, puis réessayez.")],
  [/busy|too many requests|rate limit/i, l("Too much at once right now. Try again in a few minutes.", "Trop de demandes en ce moment. Réessayez dans quelques minutes.")],
  [/declined/i, l("This footage can't be used for clips.", "Ces images ne peuvent pas servir à faire des clips.")],
];
const OTHER = l("Something went wrong on our side. Try again.", "Un problème est survenu de notre côté. Réessayez.");

export const problemOf = (error: string | null): L => SAID.find(([test]) => test.test(error ?? ""))?.[1] ?? OTHER;
