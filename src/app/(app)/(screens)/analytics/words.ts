import { l, type L, type T } from "@/lib/i18n";

// What each word of the statistics means, in one short line: shown behind the (i) beside a title.
type Meaning = { term: L; text: L };
const word = (term: L, text: L): Meaning => ({ term, text });

export const WORDS = {
  views: word(l("Views", "Vues"), l("How many times it was played or shown.", "Le nombre de fois où le contenu a été joué ou affiché.")),
  viewers: word(l("Viewers", "Spectateurs"), l("The number of people who saw it at least once.", "Le nombre de personnes qui l'ont vu au moins une fois.")),
  viewers_day: word(l("Viewers per day", "Spectateurs / jour"), l("The people who saw your posts on a usual day.", "Les personnes qui ont vu vos publications un jour habituel.")),
  watch: word(l("Average watch time", "Visionnage moyen"), l("How long people watch it, on average.", "Le temps pendant lequel on la regarde, en moyenne.")),
  follows: word(l("Follows", "Abonnements"), l("People who followed you from this post.", "Les personnes qui se sont abonnées depuis cette publication.")),
  followers: word(l("Followers", "Abonnés"), l("Your followers today, and how many you won or lost over the period.", "Vos abonnés aujourd'hui, et combien vous en avez gagné ou perdu sur la période.")),
  interactions: word(l("Interactions", "Interactions"), l("Likes, comments, shares and saves together.", "Les J'aime, commentaires, partages et enregistrements ensemble.")),
  profile_visits: word(l("Profile visits", "Visites du profil"), l("How many times your profile was opened.", "Le nombre de fois où votre profil a été ouvert.")),
  link_clicks: word(l("Link taps", "Clics sur les liens"), l("Taps on the links of your profile.", "Les clics sur les liens de votre profil.")),
  likes: word(l("Likes and reactions", "J'aime et réactions"), l("Every like or reaction on the post.", "Tous les J'aime et réactions sur la publication.")),
  comments: word(l("Comments", "Commentaires"), l("The comments under it.", "Les commentaires sous la publication.")),
  reposts: word(l("Reposts", "Republications"), l("People who put it on their own profile.", "Les personnes qui l'ont remise sur leur profil.")),
  shares: word(l("Shares", "Partages"), l("How many times it was sent to someone or put in a story.", "Le nombre de fois où elle a été envoyée à quelqu'un ou mise en story.")),
  saves: word(l("Saves", "Enregistrements"), l("People who kept it for later.", "Les personnes qui l'ont gardée pour plus tard.")),
  viewers_followers: word(l("Followers and non-followers", "Abonnés et non-abonnés"), l("Many non-followers means new people are finding you.", "Beaucoup de non-abonnés : de nouvelles personnes vous découvrent.")),
  surfaces: word(l("Where your views come from", "D'où viennent vos vues"), l("The share of your views made on reels, posts and stories.", "La part de vos vues faites sur les reels, les publications et les stories.")),
  audience: word(l("Audience details", "Détails de l'audience"), l("The age, places and gender of your followers. Instagram shares it from 100 followers.", "L'âge, les lieux et le genre de vos abonnés. Instagram le montre à partir de 100 abonnés.")),
  rate_skip_rate: word(l("Skip rate", "Partis avant 3 s"), l("The share of plays left within the first 3 seconds. Lower is better: the opening holds people.", "La part des lectures quittées dans les 3 premières secondes. Plus c'est bas, mieux c'est : le début accroche.")),
  rate_shares: word(l("Share rate", "Taux de partage"), l("Shares out of the people who saw it.", "Les partages, sur les personnes qui l'ont vue.")),
  rate_likes: word(l("Like rate", "Taux de J'aime"), l("Likes out of the people who saw it.", "Les J'aime, sur les personnes qui l'ont vue.")),
  rate_saves: word(l("Save rate", "Taux d'enregistrement"), l("Saves out of the people who saw it.", "Les enregistrements, sur les personnes qui l'ont vue.")),
  rate_reposts: word(l("Repost rate", "Taux de republication"), l("Reposts out of the people who saw it.", "Les republications, sur les personnes qui l'ont vue.")),
  rate_comments: word(l("Comment rate", "Taux de commentaire"), l("Comments out of the people who saw it.", "Les commentaires, sur les personnes qui l'ont vue.")),
} as const;

export const words = (t: T, ...list: Meaning[]) => list.map((w) => ({ term: t(w.term), text: t(w.text) }));
