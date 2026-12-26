import { l, type L } from "../i18n.ts";

// Why a trial reel waits or didn't go out, from what Instagram answered. The codes are the ones of
// Meta's "Error codes" page for publishing (read December 2026); the two about trial reels have no
// code there, only their words.

export type Problem = "signin" | "permission" | "followers" | "limit" | "restricted" | "spam" | "caption" | "video" | "approval" | "opening" | "account" | "late" | "meta";
export type Refused = { message?: string; type?: string; code?: number; error_subcode?: number; is_transient?: boolean; error_user_title?: string; error_user_msg?: string };

// What to do next: nothing until a person acts, the same tomorrow, or the same in a few minutes.
export type Next = "stop" | "tomorrow" | "soon";

const FOLLOWERS = /follower requirement|not enough followers/i;
const TRIAL_LIMIT = /maximum number of trial reels|trial reels?.*limit/i;
const SUBCODE: Record<number, [Problem, Next]> = {
  2207042: ["limit", "tomorrow"],
  2207050: ["restricted", "stop"],
  2207051: ["spam", "stop"],
  2207010: ["caption", "stop"],
  2207040: ["caption", "stop"],
  2207026: ["video", "stop"],
  2207023: ["video", "stop"],
};
// Instagram's passing troubles: a download that took too long, its own server, a container that has
// to be made again.
const SOON = new Set([2207001, 2207003, 2207006, 2207008, 2207020, 2207027, 2207032, 2207052, 2207053, 2207057]);

export function problemOf(e: Refused | undefined, status = 0): { problem: Problem; next: Next } {
  const said = [e?.message, e?.error_user_title, e?.error_user_msg].filter(Boolean).join(" ");
  if (FOLLOWERS.test(said)) return { problem: "followers", next: "stop" };
  if (TRIAL_LIMIT.test(said)) return { problem: "limit", next: "tomorrow" };
  const code = e?.code ?? 0;
  const known = SUBCODE[e?.error_subcode ?? 0];
  if (known) return { problem: known[0], next: known[1] };
  if (SOON.has(e?.error_subcode ?? 0)) return { problem: "meta", next: "soon" };
  if (code === 102 || (code === 190 && !/must be called with/i.test(e?.message ?? ""))) return { problem: "signin", next: "stop" };
  // Too many calls to Meta, whoever made them.
  if ([4, 17, 32, 341, 613].includes(code) || (code >= 80000 && code <= 80014)) return { problem: "meta", next: "soon" };
  if ([3, 10, 190].includes(code) || (code >= 200 && code <= 299) || (code === 100 && e?.error_subcode === 33)) return { problem: "permission", next: "stop" };
  if ([-1, -2, 1, 2].includes(code) || e?.is_transient || (!e && (status === 0 || status >= 500))) return { problem: "meta", next: "soon" };
  return { problem: "meta", next: "stop" };
}

// A container that failed says why in its status: "Error: ... 2207026 ...".
export function problemOfStatus(status: string | null | undefined): { problem: Problem; next: Next } {
  const subcode = Number(/\b(2207\d{3})\b/.exec(status ?? "")?.[1] ?? 0);
  return subcode ? problemOf({ error_subcode: subcode, message: status ?? "" }) : problemOf({ message: status ?? "", is_transient: true });
}

// In the words of the screens: what happened, and what to do.
export const PROBLEM: Record<Problem, { title: L; what: L }> = {
  signin: { title: l("Sign in to Instagram again", "Reconnectez Instagram"), what: l("The access ended. Connect the account again, then press Try again.", "L'accès a pris fin. Reconnectez le compte, puis appuyez sur Réessayer.") },
  permission: { title: l("Instagram didn't allow posting", "Instagram n'a pas permis de publier"), what: l("Connect the account again and accept every permission, then press Try again.", "Reconnectez le compte en acceptant toutes les autorisations, puis appuyez sur Réessayer.") },
  followers: { title: l("Not enough followers yet", "Pas encore assez d'abonnés"), what: l("Instagram only opens trial reels to accounts with enough followers.", "Instagram réserve les reels d'essai aux comptes qui ont assez d'abonnés.") },
  limit: { title: l("Instagram's limit is reached", "Limite d'Instagram atteinte"), what: l("Too many trial reels for now. It goes out on its own in a day.", "Trop de reels d'essai pour le moment. Il partira tout seul dans un jour.") },
  restricted: { title: l("The account is limited by Instagram", "Compte limité par Instagram"), what: l("Open the Instagram app and follow what it asks, then press Try again.", "Ouvrez l'app Instagram et suivez ce qu'elle demande, puis appuyez sur Réessayer.") },
  spam: { title: l("Instagram blocked this post", "Instagram a bloqué cette publication"), what: l("It took it for spam. Change the caption, or wait a day.", "Elle a été prise pour du pourriel. Changez la légende, ou attendez un jour.") },
  caption: { title: l("The caption doesn't pass", "La légende ne passe pas"), what: l("At most 2,200 characters, 30 hashtags and 20 @ names.", "Au plus 2 200 caractères, 30 mots-clics et 20 noms avec @.") },
  video: { title: l("Instagram refused the video file", "Instagram a refusé la vidéo"), what: l("It takes an MP4 of 3 seconds to 15 minutes.", "Il faut un MP4 de 3 secondes à 15 minutes.") },
  approval: { title: l("The video isn't approved any more", "La vidéo n'est plus approuvée"), what: l("Plan it again once the client has approved it.", "Planifiez-la à nouveau une fois approuvée par le client.") },
  opening: { title: l("The other start couldn't be made", "L'autre début n'a pas pu être fait"), what: l("Take this one out and make the start again.", "Retirez celui-ci et refaites le début.") },
  account: { title: l("The account isn't connected any more", "Le compte n'est plus connecté"), what: l("Connect it again, then plan the video again.", "Reconnectez-le, puis planifiez la vidéo à nouveau.") },
  late: { title: l("Its hour has passed", "Son heure est passée"), what: l("It couldn't go out in time. Press Try again to post it now.", "Il n'a pas pu partir à temps. Appuyez sur Réessayer pour le publier maintenant.") },
  meta: { title: l("Instagram didn't take it", "Instagram ne l'a pas pris"), what: l("Press Try again. If it says no again, look at the account in the Instagram app.", "Appuyez sur Réessayer. S'il refuse encore, regardez le compte dans l'app Instagram.") },
};
export const problemWords = (p: string | null) => PROBLEM[(p ?? "meta") as Problem] ?? PROBLEM.meta;
