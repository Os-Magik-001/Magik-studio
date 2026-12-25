// The studio's public quiz (/plan), "the growth map": ten taps about a business, then where it
// stands. The person gets a map: their level (one of seven), their five engines scored, the one
// that brakes them, three moves for the next 90 days and what to leave for later. The studio
// gets a lead, scored against its own packs. Everything the quiz says and decides is here, so
// the page, the Sales app and the server read the same thing. Plain data and functions.
//
// Finding a business's stage and what holds it back is an old idea; the levels, the engines,
// the brake, the "not now" list and every word here are this app's own.

export type Locale = "en" | "fr";
type L = Record<Locale, string>;
const l = (en: string, fr: string): L => ({ en, fr });

export const QUESTION_IDS = ["sector", "flow", "found", "offer", "close", "loyal", "away", "revenue", "invest", "start"] as const;
export type QuestionId = (typeof QUESTION_IDS)[number];
export type Answers = Record<QuestionId, string>;

export type Option = { id: string; label: L };
// `chapter`: the part of the quiz a question belongs to (0 the business, 1 its clients, 2 what's next).
export type Question = { id: QuestionId; chapter: 0 | 1 | 2; title: L; help?: L; options: Option[] };

const o = (id: string, en: string, fr: string): Option => ({ id, label: { en, fr } });

export const CHAPTERS: L[] = [l("Your business", "Votre entreprise"), l("Your clients", "Vos clients"), l("What's next", "La suite")];

export const QUESTIONS: Question[] = [
  {
    id: "sector",
    chapter: 0,
    title: l("What kind of business is it?", "De quel type d'entreprise s'agit-il ?"),
    options: [
      o("clinic", "Clinic, aesthetics or wellness", "Clinique, esthétique ou bien-être"),
      o("food", "Restaurant, café or food", "Restaurant, café ou alimentation"),
      o("shop", "Shop or online store", "Boutique ou vente en ligne"),
      o("fitness", "Fitness or sport", "Entraînement ou sport"),
      o("services", "Professional services", "Services professionnels"),
      o("trades", "Construction, renovation or trades", "Construction, rénovation ou métiers"),
      o("other", "Something else", "Autre chose"),
    ],
  },
  {
    id: "flow",
    chapter: 0,
    title: l("How do new clients arrive?", "Comment arrivent les nouveaux clients ?"),
    options: [
      o("none", "None yet", "Aucun pour l'instant"),
      o("now", "One now and then", "Un de temps en temps"),
      o("waves", "In waves: full one week, empty the next", "Par vagues : plein une semaine, vide la suivante"),
      o("steady", "Every week, steadily", "Chaque semaine, régulièrement"),
      o("toomany", "More than we can take", "Plus que nous pouvons en prendre"),
    ],
  },
  {
    id: "found",
    chapter: 0,
    title: l("How do people find you?", "Comment vous trouve-t-on ?"),
    options: [
      o("word", "Word of mouth only", "Le bouche-à-oreille seulement"),
      o("sometimes", "We post when we can", "Nous publions quand nous pouvons"),
      o("regular", "We post every week", "Nous publions chaque semaine"),
      o("ads", "Content and ads, every week", "Du contenu et de la publicité, chaque semaine"),
    ],
  },
  {
    id: "offer",
    chapter: 1,
    title: l("What do you sell?", "Que vendez-vous ?"),
    options: [
      o("testing", "Still testing what to sell", "Nous testons encore quoi vendre"),
      o("everything", "A bit of everything", "Un peu de tout"),
      o("one", "One main offer", "Une offre principale"),
      o("ladder", "A main offer, plus a premium or a membership", "Une offre principale, plus un premium ou un abonnement"),
    ],
  },
  {
    id: "close",
    chapter: 1,
    title: l("Out of 10 people who ask, how many buy?", "Sur 10 personnes qui demandent, combien achètent ?"),
    options: [o("unknown", "I don't know", "Je ne sais pas"), o("low", "1 or 2", "1 ou 2"), o("mid", "3 to 5", "3 à 5"), o("high", "6 or more", "6 ou plus")],
  },
  {
    id: "loyal",
    chapter: 1,
    title: l("Do clients come back?", "Les clients reviennent-ils ?"),
    options: [
      o("rarely", "Rarely", "Rarement"),
      o("some", "Some do", "Certains"),
      o("most", "Most do", "La plupart"),
      o("plan", "Yes: they're on a plan or a membership", "Oui : ils suivent un plan ou un abonnement"),
    ],
  },
  {
    id: "away",
    chapter: 1,
    title: l("You leave for two weeks. What happens?", "Vous partez deux semaines. Que se passe-t-il ?"),
    options: [o("stops", "Everything stops", "Tout s'arrête"), o("slows", "It slows down", "Ça ralentit"), o("runs", "It runs without me", "Ça tourne sans moi")],
  },
  {
    id: "revenue",
    chapter: 2,
    title: l("What did the business bring in over the last 12 months?", "Combien l'entreprise a-t-elle rapporté dans les 12 derniers mois ?"),
    help: l("A range is enough. It stays between us.", "Une fourchette suffit. Cela reste entre nous."),
    options: [
      o("under100", "Under $100,000", "Moins de 100 000 $"),
      o("100to250", "$100,000 to $250,000", "100 000 $ à 250 000 $"),
      o("250to500", "$250,000 to $500,000", "250 000 $ à 500 000 $"),
      o("500to1m", "$500,000 to $1 million", "500 000 $ à 1 million $"),
      o("1mto5m", "$1 million to $5 million", "1 à 5 millions $"),
      o("over5m", "More than $5 million", "Plus de 5 millions $"),
    ],
  },
  {
    id: "invest",
    chapter: 2,
    title: l("What could you put into growth each month?", "Combien pourriez-vous investir dans votre croissance chaque mois ?"),
    help: l("To have your content and your marketing done for you.", "Pour que votre contenu et votre marketing soient faits pour vous."),
    options: [
      o("none", "Nothing for now", "Rien pour l'instant"),
      o("under500", "Under $500", "Moins de 500 $"),
      o("500to1500", "$500 to $1,500", "500 $ à 1 500 $"),
      o("1500to3000", "$1,500 to $3,000", "1 500 $ à 3 000 $"),
      o("3000to6000", "$3,000 to $6,000", "3 000 $ à 6 000 $"),
      o("over6000", "More than $6,000", "Plus de 6 000 $"),
    ],
  },
  {
    id: "start",
    chapter: 2,
    title: l("When would you like to start?", "Quand aimeriez-vous commencer ?"),
    options: [
      o("now", "As soon as possible", "Dès que possible"),
      o("month", "Within a month", "D'ici un mois"),
      o("quarter", "In two or three months", "Dans deux ou trois mois"),
      o("looking", "I'm only looking for now", "Je regarde seulement, pour l'instant"),
    ],
  },
];

const question = (id: QuestionId) => QUESTIONS.find((q) => q.id === id)!;
export const optionLabel = (id: QuestionId, value: string | undefined, locale: Locale = "en") => question(id).options.find((x) => x.id === value)?.label[locale] ?? null;

// The answers as they came in, kept only when every question has one of its own options.
export function readAnswers(raw: unknown): Answers | null {
  if (!raw || typeof raw !== "object") return null;
  const out = {} as Answers;
  for (const q of QUESTIONS) {
    const value = (raw as Record<string, unknown>)[q.id];
    if (typeof value !== "string" || !q.options.some((x) => x.id === value)) return null;
    out[q.id] = value;
  }
  return out;
}

// Leads that came in before the growth map answered other questions. Their answers stay
// readable in the Sales app: the question and the answer, as they were worded then.
const EARLIER: Record<string, { title: string; options: Record<string, string> }> = {
  business: { title: "What kind of business is it?", options: { food: "Restaurant, café or food", beauty: "Beauty, wellness or health", realestate: "Real estate", fitness: "Fitness or sport", retail: "Shop or online store", services: "Professional services", trades: "Construction, renovation or trades", other: "Something else" } },
  content: { title: "Where does your content stand today?", options: { none: "We don't post yet", sometimes: "We post now and then", weekly: "We post every week, ourselves", paid: "We already pay someone for it" } },
  obstacle: { title: "What gets in the way most?", options: { time: "No time to film and edit", ideas: "We don't know what to post", quality: "It doesn't look professional", results: "We get views, not customers", consistency: "We start, then we stop" } },
  goal: { title: "What should the next 90 days bring?", options: { customers: "More customers", launch: "A launch: a product, a place, an offer", brand: "A name people recognise", hiring: "Good people to hire" } },
  team: { title: "How many people work in the business?", options: { solo: "Just me", small: "2 to 5", medium: "6 to 20", large: "More than 20" } },
  decides: { title: "Who decides on this?", options: { me: "I do", partner: "Me, with a partner", other: "Someone else" } },
};

export function earlierAnswers(raw: unknown): { question: string; answer: string }[] {
  if (!raw || typeof raw !== "object") return [];
  const stored = raw as Record<string, unknown>;
  const rows: { question: string; answer: string }[] = [];
  for (const [id, q] of Object.entries(EARLIER)) {
    const value = stored[id];
    if (typeof value === "string" && q.options[value]) rows.push({ question: q.title, answer: q.options[value] });
  }
  // The money questions were the same then as now.
  for (const id of ["revenue", "invest", "start"] as const) {
    const label = optionLabel(id, typeof stored[id] === "string" ? (stored[id] as string) : undefined);
    if (label) rows.push({ question: question(id).title.en, answer: label });
  }
  return rows;
}

// ---------------------------------------------------------------- the map: level, engines, brake

export const ENGINES = ["offer", "visibility", "sales", "loyalty", "organisation"] as const;
export type Engine = (typeof ENGINES)[number];

export const ENGINE: Record<Engine, { name: L; brake: L; asked: QuestionId }> = {
  offer: { name: l("Offer", "Offre"), brake: l("People don't yet see why to choose you.", "On ne voit pas encore pourquoi vous choisir."), asked: "offer" },
  visibility: { name: l("Visibility", "Visibilité"), brake: l("Not enough of the right people know you.", "Pas assez de bonnes personnes vous connaissent."), asked: "flow" },
  sales: { name: l("Sales", "Vente"), brake: l("People ask, then don't buy.", "On vous demande, puis on n'achète pas."), asked: "close" },
  loyalty: { name: l("Loyalty", "Fidélité"), brake: l("Clients come once and don't return.", "Les clients viennent une fois et ne reviennent pas."), asked: "loyal" },
  organisation: { name: l("Organisation", "Organisation"), brake: l("Everything rests on you.", "Tout repose sur vous."), asked: "away" },
};

// What each answer says about an engine, out of 100.
const POINTS: Record<string, Record<string, number>> = {
  offer: { testing: 25, everything: 40, one: 72, ladder: 95 },
  found: { word: 30, sometimes: 45, regular: 75, ads: 92 },
  flow: { none: 10, now: 30, waves: 50, steady: 82, toomany: 95 },
  close: { unknown: 32, low: 22, mid: 62, high: 92 },
  loyal: { rarely: 20, some: 50, most: 80, plan: 95 },
  away: { stops: 20, slows: 56, runs: 92 },
};

export function engineScores(a: Answers): Record<Engine, number> {
  const p = (q: string, v: string) => POINTS[q]?.[v] ?? 50;
  return {
    offer: p("offer", a.offer),
    visibility: Math.round((p("found", a.found) + p("flow", a.flow)) / 2),
    sales: p("close", a.close),
    loyalty: p("loyal", a.loyal),
    organisation: p("away", a.away),
  };
}

export type LevelDef = { name: L; line: L; mission: L; trap: L; notNow: L[]; ready: L[]; videos: L };

// The seven levels. Each one: what it looks like, the mission, the habit that got the business
// here and now holds it back, what to leave for later, and the signs it has been outgrown.
export const LEVELS: LevelDef[] = [
  {
    name: l("Spark", "L'Étincelle"),
    line: l("You have the skill. Not yet the clients.", "Vous avez le savoir-faire. Pas encore les clients."),
    mission: l("Win your first paying clients.", "Gagner vos premiers clients payants."),
    trap: l("Polishing in private instead of showing your work.", "Peaufiner en privé au lieu de montrer votre travail."),
    notNow: [l("A big purchase: equipment, premises", "Un gros achat : équipement, local"), l("A logo, a website, a long menu", "Un logo, un site, un long menu"), l("Paid advertising", "La publicité payante")],
    ready: [l("Strangers book, not only friends", "Des inconnus réservent, pas seulement vos proches"), l("People pay your price without bargaining", "On paie votre prix sans négocier"), l("You have proof to show: results, reviews", "Vous avez des preuves à montrer : résultats, avis")],
    videos: l("Show proof: real results, real people.", "Montrer des preuves : de vrais résultats, de vraies personnes."),
  },
  {
    name: l("Traction", "La Traction"),
    line: l("Clients come, but not every week.", "Les clients viennent, mais pas chaque semaine."),
    mission: l("Make new clients arrive every week.", "Faire arriver de nouveaux clients chaque semaine."),
    trap: l("Waiting for word of mouth.", "Attendre le bouche-à-oreille."),
    notNow: [l("Hiring full time", "Embaucher à temps plein"), l("A second offer", "Une deuxième offre"), l("A new location", "Un nouveau local")],
    ready: [l("You know where next week's clients come from", "Vous savez d'où viendront les clients de la semaine prochaine"), l("Your calendar is full three weeks ahead", "Votre agenda est plein trois semaines d'avance"), l("You turn some work down", "Vous refusez du travail")],
    videos: l("Be seen every week by people near you.", "Être vu chaque semaine par les gens près de vous."),
  },
  {
    name: l("Overflow", "Le Trop-plein"),
    line: l("More work than hands.", "Plus de travail que de bras."),
    mission: l("Get help, and write down how you work.", "Vous faire aider, et écrire comment vous travaillez."),
    trap: l("Doing everything yourself. It got you here; it now stops you.", "Tout faire vous-même. Cela vous a mené ici ; cela vous bloque maintenant."),
    notNow: [l("More advertising", "Plus de publicité"), l("New services", "De nouveaux services"), l("A bigger place before the team is ready", "Un plus grand local avant que l'équipe soit prête")],
    ready: [l("Two weeks away doesn't stop the business", "Deux semaines d'absence n'arrêtent pas l'entreprise"), l("A new person can follow your method", "Une nouvelle personne peut suivre votre méthode"), l("Quality holds without you in the room", "La qualité tient sans vous dans la pièce")],
    videos: l("Answer once, on video, the questions you repeat all day.", "Répondre une fois, en vidéo, aux questions qu'on vous pose toute la journée."),
  },
  {
    name: l("Focus", "Le Cap"),
    line: l("You say yes to everyone.", "Vous dites oui à tout le monde."),
    mission: l("Choose your best clients and your flagship offer.", "Choisir vos meilleurs clients et votre offre phare."),
    trap: l("A menu that grows every month.", "Un menu qui s'allonge chaque mois."),
    notNow: [l("Adding services", "Ajouter des services"), l("Discounts to fill the gaps", "Des rabais pour remplir les trous"), l("Chasing every request", "Courir après chaque demande")],
    ready: [l("Most new clients look like your best ones", "La plupart des nouveaux clients ressemblent à vos meilleurs"), l("One offer brings most of the revenue", "Une offre apporte l'essentiel des revenus"), l("You look at your numbers every week", "Vous regardez vos chiffres chaque semaine")],
    videos: l("Speak to one kind of client, not to everyone.", "Parler à un seul type de client, pas à tout le monde."),
  },
  {
    name: l("Depth", "La Profondeur"),
    line: l("Each client buys once.", "Chaque client n'achète qu'une fois."),
    mission: l("Give clients a reason to stay.", "Donner aux clients une raison de rester."),
    trap: l("Buying new clients instead of keeping the ones you have.", "Acheter de nouveaux clients au lieu de garder ceux que vous avez."),
    notNow: [l("A second location", "Un deuxième emplacement"), l("A wider audience", "Un public plus large"), l("More staff before more value per client", "Plus de personnel avant plus de valeur par client")],
    ready: [l("Clients buy again without being asked", "Les clients rachètent sans qu'on le demande"), l("A third of the revenue returns every month", "Le tiers des revenus revient chaque mois"), l("A new client pays for itself within three months", "Un nouveau client se rentabilise en trois mois")],
    videos: l("Show what comes after the first purchase.", "Montrer ce qui vient après le premier achat."),
  },
  {
    name: l("Mechanics", "La Mécanique"),
    line: l("Growing costs more than it brings.", "Grandir coûte plus que ça ne rapporte."),
    mission: l("Do better before doing more.", "Faire mieux avant de faire plus."),
    trap: l("Spending to grow, without growing.", "Dépenser pour grandir, sans grandir."),
    notNow: [l("New offers", "De nouvelles offres"), l("New markets", "De nouveaux marchés"), l("Tools nobody asked for", "Des outils que personne n'a demandés")],
    ready: [l("Each team owns one number", "Chaque équipe porte un chiffre"), l("Managers solve problems without you", "Les gestionnaires règlent les problèmes sans vous"), l("Margins hold while you grow", "Les marges tiennent pendant que vous grandissez")],
    videos: l("Content in volume, made by a system.", "Du contenu en volume, produit par un système."),
  },
  {
    name: l("Network", "Le Réseau"),
    line: l("The business runs. The next leap is a bet.", "L'entreprise tourne. Le prochain saut est un pari."),
    mission: l("Choose one big bet and fund it properly.", "Choisir un grand pari et le financer correctement."),
    trap: l("Ten small projects instead of one real bet.", "Dix petits projets au lieu d'un vrai pari."),
    notNow: [l("Projects without an owner", "Des projets sans responsable"), l("What worked at half your size", "Ce qui marchait à la moitié de votre taille"), l("Deciding everything at the top", "Tout décider au sommet")],
    ready: [l("A leader runs each location or line", "Un leader dirige chaque emplacement ou chaque gamme"), l("Cash funds the bet without risking the core", "La trésorerie finance le pari sans risquer le cœur"), l("People know the brand beyond your city", "On connaît la marque au-delà de votre ville")],
    videos: l("A brand people know before they need you.", "Une marque qu'on connaît avant d'en avoir besoin."),
  },
];

// Where a business stands, 1 to 7: what it brings in, crossed with how clients arrive...
const BY_REVENUE: Record<string, number[]> = {
  //            none now waves steady toomany
  under100: [1, 2, 2, 3, 3],
  "100to250": [2, 2, 3, 3, 3],
  "250to500": [2, 3, 3, 4, 4],
  "500to1m": [2, 3, 4, 4, 5],
  "1mto5m": [3, 4, 5, 5, 6],
  over5m: [3, 4, 6, 6, 7],
};
const FLOWS = ["none", "now", "waves", "steady", "toomany"];

export function levelOf(a: Answers): number {
  let level = BY_REVENUE[a.revenue]?.[FLOWS.indexOf(a.flow)] ?? 2;
  // ...then nudged by what the answers say has, or hasn't, been solved yet.
  if (a.offer === "testing") level = Math.min(level, a.revenue === "under100" ? 1 : 2);
  if (a.offer === "everything" && level >= 5) level = 4;
  if (level === 3 && a.away === "runs") level = 4;
  if (level === 4 && (a.offer === "one" || a.offer === "ladder")) level = 5;
  if (level === 5 && a.offer === "ladder" && (a.loyal === "most" || a.loyal === "plan")) level = 6;
  return Math.max(1, Math.min(7, level));
}

// How much each engine matters at each level: the brake is the weak engine that matters now.
const WEIGHT: Record<Engine, number>[] = [
  { offer: 1.3, visibility: 1.1, sales: 0.9, loyalty: 0.6, organisation: 0.4 },
  { offer: 0.9, visibility: 1.3, sales: 1.1, loyalty: 0.8, organisation: 0.5 },
  { offer: 0.7, visibility: 0.6, sales: 0.8, loyalty: 0.9, organisation: 1.4 },
  { offer: 1.3, visibility: 0.8, sales: 1.0, loyalty: 0.9, organisation: 1.0 },
  { offer: 1.1, visibility: 0.8, sales: 0.9, loyalty: 1.3, organisation: 1.0 },
  { offer: 0.8, visibility: 0.9, sales: 1.0, loyalty: 1.0, organisation: 1.3 },
  { offer: 0.9, visibility: 0.9, sales: 0.9, loyalty: 1.0, organisation: 1.3 },
];

export function brakeOf(a: Answers, level = levelOf(a)): Engine {
  const scores = engineScores(a);
  const weight = WEIGHT[level - 1];
  return [...ENGINES].sort((x, y) => (100 - scores[y]) * weight[y] - (100 - scores[x]) * weight[x])[0];
}

// ---------------------------------------------------------------- the moves

// Words that change with the kind of business.
const WORDS: Record<string, { service: L }> = {
  clinic: { service: l("treatment", "soin") },
  food: { service: l("dish", "plat") },
  shop: { service: l("product", "produit") },
  fitness: { service: l("programme", "programme") },
  services: { service: l("service", "service") },
  trades: { service: l("job", "chantier") },
  other: { service: l("service", "service") },
};

type Move = { title: L; steps: [L, L, L] };
type Band = "early" | "growing" | "scaling";
const bandOf = (level: number): Band => (level <= 2 ? "early" : level <= 5 ? "growing" : "scaling");

// Three moves for the brake, by how far along the business is. One a month.
const MOVES: Record<Engine, Record<Band, Move>> = {
  offer: {
    early: {
      title: l("One clear offer, one clear price", "Une offre claire, un prix clair"),
      steps: [
        l("Keep the one {service} people ask for most. Leave the rest for later.", "Gardez le seul {service} qu'on vous demande le plus. Laissez le reste pour plus tard."),
        l("Price it from your real costs and your time, not from the neighbour.", "Fixez son prix selon vos coûts et votre temps réels, pas selon le voisin."),
        l("Sell a result with a beginning and an end, not an hour.", "Vendez un résultat, avec un début et une fin, pas une heure."),
      ],
    },
    growing: {
      title: l("A flagship, not a menu", "Une offre phare, pas un menu"),
      steps: [
        l("List your clients. Mark those who pay well, get results and are a pleasure.", "Listez vos clients. Repérez ceux qui paient bien, obtiennent des résultats et sont agréables."),
        l("Rebuild your main offer for them alone. Say no, kindly, to the rest.", "Refaites votre offre principale pour eux seuls. Dites non, gentiment, au reste."),
        l("Add what comes next for them: a plan, a premium version, a membership.", "Ajoutez la suite pour eux : un plan, une version premium, un abonnement."),
      ],
    },
    scaling: {
      title: l("Fewer offers, each one better", "Moins d'offres, chacune meilleure"),
      steps: [l("Rank your offers by margin and by repeat purchases.", "Classez vos offres selon la marge et les rachats."), l("Retire the bottom third.", "Retirez le tiers du bas."), l("Put one owner on each offer that stays.", "Nommez un responsable pour chaque offre conservée.")],
    },
  },
  visibility: {
    early: {
      title: l("Be seen every week", "Être vu chaque semaine"),
      steps: [
        l("Tell everyone you know, one by one. Ask each for one introduction.", "Dites-le à tous ceux que vous connaissez, un par un. Demandez une présentation à chacun."),
        l("Post proof three times a week: a result, a face, a question answered.", "Publiez des preuves trois fois par semaine : un résultat, un visage, une question répondue."),
        l("Claim your Google profile. Ask every happy client for a review.", "Réclamez votre fiche Google. Demandez un avis à chaque client content."),
      ],
    },
    growing: {
      title: l("A flow you can count on", "Un flux sur lequel compter"),
      steps: [
        l("Find where your best clients came from. Double that source.", "Trouvez d'où viennent vos meilleurs clients. Doublez cette source."),
        l("Three videos a week, on one subject, for one kind of client.", "Trois vidéos par semaine, sur un sujet, pour un type de client."),
        l("Put a small daily budget behind the video that already works.", "Mettez un petit budget quotidien derrière la vidéo qui marche déjà."),
      ],
    },
    scaling: {
      title: l("Volume, without losing your voice", "Du volume, sans perdre votre voix"),
      steps: [
        l("Set a weekly target per channel, with one owner.", "Fixez une cible par semaine et par canal, avec un responsable."),
        l("Turn your best video into ten: cuts, formats, languages.", "Faites dix vidéos de votre meilleure : coupes, formats, langues."),
        l("Each month, check what a new client costs. Cut the worst channel.", "Chaque mois, regardez ce que coûte un nouveau client. Coupez le pire canal."),
      ],
    },
  },
  sales: {
    early: {
      title: l("A conversation that ends in yes", "Une conversation qui finit par un oui"),
      steps: [
        l("Answer every request within the hour.", "Répondez à chaque demande dans l'heure."),
        l("Ask the same questions each time: why now, what they tried, what they want.", "Posez les mêmes questions à chaque fois : pourquoi maintenant, ce qu'ils ont essayé, ce qu'ils veulent."),
        l("Take a deposit to hold the date. Follow up twice when they hesitate.", "Prenez un dépôt pour retenir la date. Relancez deux fois quand ils hésitent."),
      ],
    },
    growing: {
      title: l("Stop losing the people who asked", "Ne plus perdre ceux qui ont demandé"),
      steps: [
        l("Count every week: requests, bookings, shows, sales.", "Comptez chaque semaine : demandes, réservations, présences, ventes."),
        l("Write the conversation down, so anyone on the team can lead it.", "Écrivez la conversation, pour que n'importe qui dans l'équipe puisse la mener."),
        l("Automate reminders, and the follow-up of those who didn't book.", "Automatisez les rappels, et la relance de ceux qui n'ont pas réservé."),
      ],
    },
    scaling: {
      title: l("Sales that don't depend on stars", "Une vente qui ne dépend pas des vedettes"),
      steps: [
        l("Listen to five recorded conversations a week, with the team.", "Écoutez cinq conversations enregistrées par semaine, avec l'équipe."),
        l("Train on the gap between your best seller and your weakest.", "Formez sur l'écart entre votre meilleur vendeur et le plus faible."),
        l("Reward clients kept, not promises made.", "Récompensez les clients gardés, pas les promesses faites."),
      ],
    },
  },
  loyalty: {
    early: {
      title: l("A first month they remember", "Un premier mois dont on se souvient"),
      steps: [
        l("Write to every client the next day. Ask what would have made it better.", "Écrivez à chaque client le lendemain. Demandez ce qui aurait rendu l'expérience meilleure."),
        l("Book the next visit before they leave.", "Réservez la prochaine visite avant qu'ils partent."),
        l("Ask for a review and one introduction at the moment they're happiest.", "Demandez un avis et une présentation au moment où ils sont le plus contents."),
      ],
    },
    growing: {
      title: l("A reason to come back", "Une raison de revenir"),
      steps: [
        l("Map a client's first 30 days: each message, each moment.", "Tracez les 30 premiers jours d'un client : chaque message, chaque moment."),
        l("Offer a plan or a membership instead of single visits.", "Proposez un plan ou un abonnement plutôt que des visites isolées."),
        l("Call the clients you haven't seen in 90 days.", "Appelez les clients que vous n'avez pas vus depuis 90 jours."),
      ],
    },
    scaling: {
      title: l("Keeping them, by design", "Les garder, par conception"),
      steps: [
        l("Follow rebooking and departures, by team and by offer.", "Suivez les retours et les départs, par équipe et par offre."),
        l("Fix the moment where most clients leave.", "Réparez le moment où la plupart des clients partent."),
        l("Reward the team on clients who stay.", "Récompensez l'équipe sur les clients qui restent."),
      ],
    },
  },
  organisation: {
    early: {
      title: l("Buy back your first hours", "Racheter vos premières heures"),
      steps: [
        l("Write down the three tasks that eat your week.", "Notez les trois tâches qui mangent votre semaine."),
        l("Give one to a tool, one to a freelancer.", "Confiez-en une à un outil, une à un pigiste."),
        l("Keep business money apart from yours. Look at it every week.", "Séparez l'argent de l'entreprise du vôtre. Regardez-le chaque semaine."),
      ],
    },
    growing: {
      title: l("A business that runs without you in the room", "Une entreprise qui tourne sans vous dans la pièce"),
      steps: [
        l("Turn each repeated task into a one-page checklist.", "Faites de chaque tâche répétée une liste d'une page."),
        l("Hire for the task only you do today. Train with the checklist.", "Embauchez pour la tâche que vous seul faites aujourd'hui. Formez avec la liste."),
        l("One weekly meeting, five numbers, thirty minutes.", "Une réunion par semaine, cinq chiffres, trente minutes."),
      ],
    },
    scaling: {
      title: l("Managers who own numbers", "Des gestionnaires qui portent des chiffres"),
      steps: [
        l("Give each team one number and one owner.", "Donnez à chaque équipe un chiffre et un responsable."),
        l("Write what each level may decide alone.", "Écrivez ce que chaque niveau peut décider seul."),
        l("Review tools and subscriptions. Cancel what nobody uses.", "Passez en revue outils et abonnements. Annulez ce que personne n'utilise."),
      ],
    },
  },
};

// One more line when the business is a clinic: what the move looks like there.
const CLINIC_TIP: Record<Engine, L> = {
  offer: l("In a clinic: sell a treatment plan rather than single sessions, and buy a device only once the demand is proven.", "En clinique : vendez un plan de traitement plutôt que des séances isolées, et n'achetez un appareil qu'une fois la demande prouvée."),
  visibility: l("In a clinic: before-and-after photos (with consent) and Google reviews do most of the work.", "En clinique : les photos avant et après (avec consentement) et les avis Google font l'essentiel du travail."),
  sales: l("In a clinic: a deposit at booking cuts no-shows, and the plan is presented at the consultation.", "En clinique : un dépôt à la réservation réduit les absences, et le plan se présente à la consultation."),
  loyalty: l("In a clinic: a message the next day and progress photos at 30 days keep people on their plan.", "En clinique : un message le lendemain et des photos de progression à 30 jours gardent les gens sur leur plan."),
  organisation: l("In a clinic: reminders, forms and consent can be automatic from the first booking.", "En clinique : rappels, formulaires et consentements peuvent être automatiques dès la première réservation."),
};

const NO_BRAKE = l("Nothing brakes hard. Your next gain is here.", "Rien ne freine fort. Votre prochain gain est ici.");
const WHEN: L[] = [l("This month", "Ce mois-ci"), l("Next month", "Le mois prochain"), l("The month after", "Le mois suivant")];

export type GrowthMap = {
  level: number;
  name: string;
  line: string;
  mission: string;
  trap: string;
  notNow: string[];
  ready: string[];
  videos: string;
  scores: { engine: Engine; name: string; score: number }[];
  // `strong`: every engine runs well; the "brake" is then only where the next gain is.
  brake: { engine: Engine; name: string; text: string; said: string; strong: boolean };
  move: { title: string; steps: { when: string; text: string }[]; tip: string | null };
};

export function buildMap(answers: Answers, locale: Locale): GrowthMap {
  const level = levelOf(answers);
  const def = LEVELS[level - 1];
  const scores = engineScores(answers);
  const brake = brakeOf(answers, level);
  const move = MOVES[brake][bandOf(level)];
  const service = (WORDS[answers.sector] ?? WORDS.other).service[locale];
  const said = optionLabel(ENGINE[brake].asked, answers[ENGINE[brake].asked], locale) ?? "";
  return {
    level,
    name: def.name[locale],
    line: def.line[locale],
    mission: def.mission[locale],
    trap: def.trap[locale],
    notNow: def.notNow.map((x) => x[locale]),
    ready: def.ready.map((x) => x[locale]),
    videos: def.videos[locale],
    scores: ENGINES.map((engine) => ({ engine, name: ENGINE[engine].name[locale], score: scores[engine] })),
    brake: { engine: brake, name: ENGINE[brake].name[locale], text: (scores[brake] >= 80 ? NO_BRAKE : ENGINE[brake].brake)[locale], said: scores[brake] >= 80 ? "" : said, strong: scores[brake] >= 80 },
    move: {
      title: move.title[locale],
      steps: move.steps.map((s, k) => ({ when: WHEN[k][locale], text: s[locale].replaceAll("{service}", service) })),
      tip: answers.sector === "clinic" ? CLINIC_TIP[brake][locale] : null,
    },
  };
}

// "What if": what lifting the brake a little would bring, with the person's own two numbers
// (requests a month, the average first purchase). A plain multiplication, shown as such.
const CLOSE_RATE: Record<string, number> = { unknown: 0.2, low: 0.15, mid: 0.4, high: 0.65 };

export function whatIf(answers: Answers, brake: Engine, requests: number, purchase: number): number | null {
  if (!(requests > 0) || !(purchase > 0) || brake === "organisation") return null;
  const rate = CLOSE_RATE[answers.close] ?? 0.2;
  const clients = requests * rate;
  if (brake === "sales") return requests * 0.1 * purchase;
  if (brake === "visibility") return requests * 0.2 * rate * purchase;
  if (brake === "loyalty") return clients * 0.2 * purchase;
  return clients * purchase * 0.15;
}

// ---------------------------------------------------------------- the score (for the studio)

export type Tier = "qualified" | "possible" | "not_yet";
export const TIER_LABEL: Record<Tier, L> = { qualified: l("Qualified", "Qualifié"), possible: l("Possible", "Possible"), not_yet: l("Not yet", "Pas encore") };

// Where a lead stands with sales (leads.status).
export const LEAD_STATUS: Record<string, L> = {
  new: l("New", "Nouveau"),
  contacted: l("Contacted", "Contacté"),
  call_booked: l("Call booked", "Appel prévu"),
  quote: l("Quote sent", "Soumission envoyée"),
  won: l("Became a client", "Devenu client"),
  lost: l("Not going ahead", "Sans suite"),
  unqualified: l("Not qualified", "Non qualifié"),
};

export type QuizPack = { id: string; name: string; priceCents: number; monthly: boolean };

// Dollars a month the answer allows, at most.
const BUDGET: Record<string, number> = { none: 0, under500: 499, "500to1500": 1500, "1500to3000": 3000, "3000to6000": 6000, over6000: Infinity };
// The middle of each revenue range, in dollars a year.
const REVENUE: Record<string, number> = { under100: 60_000, "100to250": 175_000, "250to500": 375_000, "500to1m": 750_000, "1mto5m": 2_500_000, over5m: 7_000_000 };
const START: Record<string, [number, L]> = {
  now: [15, l("Wants to start as soon as possible", "Veut commencer dès que possible")],
  month: [12, l("Wants to start within a month", "Veut commencer d'ici un mois")],
  quarter: [6, l("Wants to start in two or three months", "Veut commencer dans deux ou trois mois")],
  looking: [0, l("Only looking for now", "Regarde seulement pour l'instant")],
};
// How directly the studio's work lifts each brake, out of 10.
const FIT: Record<Engine, number> = { visibility: 10, sales: 9, loyalty: 7, offer: 6, organisation: 4 };
// The levels where a studio's content pays back fastest, out of 10.
const LEVEL_FIT = [4, 9, 10, 10, 9, 8, 8];

const money = (dollars: number) => `$${Math.round(dollars).toLocaleString("en-US")}`;
const dollars = (amount: number) => `${Math.round(amount).toLocaleString("fr-CA")} $`;
// An answer inside a sentence: "Budget more than $6,000 a month".
const inline = (label: string | null) => (label ? label[0].toLowerCase() + label.slice(1) : "");
// Without a pack to compare with, a lead qualifies from this much a month.
const FALLBACK_ENTRY = 1000;

export type Score = { score: number; tier: Tier; reasons: L[]; packId: string | null };

// How well a lead fits, out of 100: can they afford the studio's smallest pack (40), is it a
// sensible share of what the business brings in (25), how soon (15), and how much the studio's
// work answers where they stand: their level (10) and their brake (10). "Qualified" needs the
// budget to cover a pack and the pack to stay under a quarter of the revenue.
export function scoreLead(answers: Answers, packs: QuizPack[]): Score {
  const monthly = packs.filter((p) => p.monthly).sort((a, b) => a.priceCents - b.priceCents);
  const entryPack = monthly[0] ?? null;
  const entry = entryPack ? entryPack.priceCents / 100 : FALLBACK_ENTRY;
  const ceiling = BUDGET[answers.invest] ?? 0;
  // The pack their budget points to: the largest one it covers, else the smallest there is.
  const fits = monthly.filter((p) => p.priceCents / 100 <= ceiling);
  const pack = fits.at(-1) ?? entryPack;
  const reasons: L[] = [];
  let score = 0;

  const said = (id: QuestionId, locale: Locale) => inline(optionLabel(id, answers[id], locale));
  const budget = l(`Budget ${said("invest", "en")} a month`, `Budget : ${said("invest", "fr")} par mois`);
  const because = (en: string, fr: string) => reasons.push(l(`${budget.en}: ${en}`, `${budget.fr}, ${fr}`));
  const covers = ceiling >= entry && answers.invest !== "none";
  if (answers.invest === "none") reasons.push(l("No budget for now", "Aucun budget pour l'instant"));
  else if (covers) {
    score += 40;
    if (pack) because(`covers ${pack.name} (${money(pack.priceCents / 100)})`, `assez pour ${pack.name} (${dollars(pack.priceCents / 100)})`);
    else reasons.push(budget);
  } else if (ceiling >= entry * 0.6) {
    score += 20;
    because(entryPack ? `close to ${entryPack.name} (${money(entry)})` : `close to ${money(entry)}`, entryPack ? `proche de ${entryPack.name} (${dollars(entry)})` : `proche de ${dollars(entry)}`);
  } else because(entryPack ? `under the smallest pack (${entryPack.name}, ${money(entry)})` : `under ${money(entry)}`, entryPack ? `sous le plus petit forfait (${entryPack.name}, ${dollars(entry)})` : `sous ${dollars(entry)}`);

  // Scored on the smallest pack (can they afford the studio at all); told for the pack their
  // budget points to, which is the one sales will talk about.
  const revenue = REVENUE[answers.revenue] ?? 1;
  const share = (entry * 12) / revenue;
  score += share <= 0.06 ? 25 : share <= 0.12 ? 16 : share <= 0.25 ? 7 : 0;
  const told = ((pack ? pack.priceCents / 100 : entry) * 12) / revenue;
  const part = Math.max(1, Math.round(told * 100));
  reasons.push(
    l(
      `Revenue ${said("revenue", "en")}: ${pack ? pack.name : "a pack"} would be ${told >= 0.995 ? "more than all" : `about ${part}%`} of it`,
      `Revenus : ${said("revenue", "fr")}, dont ${pack ? pack.name : "un forfait"} prendrait ${told >= 0.995 ? "plus que la totalité" : `environ ${part} %`}`,
    ),
  );

  const [points, why] = START[answers.start] ?? START.looking;
  score += points;
  reasons.push(why);

  const level = levelOf(answers);
  const brake = brakeOf(answers, level);
  score += LEVEL_FIT[level - 1] + FIT[brake];
  const at = LEVELS[level - 1];
  const { name, asked } = ENGINE[brake];
  reasons.push(l(`Level ${level} of 7, ${at.name.en}: ${inline(at.line.en)}`, `Niveau ${level} sur 7, ${at.name.fr} : ${inline(at.line.fr)}`));
  reasons.push(l(`Brake: ${name.en.toLowerCase()} (${said(asked, "en")})`, `Frein : ${name.fr.toLowerCase()} (${said(asked, "fr")})`));

  const tier: Tier = answers.invest === "none" ? "not_yet" : covers && share <= 0.25 && score >= 65 ? "qualified" : score >= 40 ? "possible" : "not_yet";
  return { score: Math.min(100, score), tier, reasons, packId: pack?.id ?? null };
}

// ---------------------------------------------------------------- the page's own words

// {studio} is the studio's name (see brandText in @/lib/brand).
export const COPY = {
  kicker: l("Free · 2 minutes", "Gratuit · 2 minutes"),
  title: l("See where your business really stands.", "Voyez où en est vraiment votre entreprise."),
  lead: l("Ten taps. You get your growth map: your level, what's braking you, and your next three moves.", "Dix touches. Vous recevez votre carte de croissance : votre niveau, ce qui vous freine, et vos trois prochains gestes."),
  begin: l("Start", "Commencer"),
  facts: [l("10 questions, nothing to type", "10 questions, rien à écrire"), l("Your map right away", "Votre carte tout de suite"), l("A free call, if it fits", "Un appel gratuit, si ça colle")],
  promise: l("No card. Your answers stay with {studio}.", "Aucune carte. Vos réponses restent chez {studio}."),
  back: l("Back", "Retour"),
  of: l("of", "sur"),
  levelOf: l("Level {n} of 7", "Niveau {n} sur 7"),
  levels: l("The seven levels", "Les sept niveaux"),
  teaser: l("Your map is ready.", "Votre carte est prête."),
  contactTitle: l("Who is it for?", "Pour qui est-elle ?"),
  firstName: l("First name", "Prénom"),
  business: l("Business name", "Nom de l'entreprise"),
  email: l("Email", "Courriel"),
  phone: l("Phone", "Téléphone"),
  instagram: l("Instagram (optional)", "Instagram (facultatif)"),
  call: l("Call me to go through my map", "Appelez-moi pour parcourir ma carte"),
  callTime: l("Best time", "Meilleur moment"),
  times: [
    { id: "morning", label: l("Morning", "Matin") },
    { id: "afternoon", label: l("Afternoon", "Après-midi") },
    { id: "evening", label: l("Evening", "Soir") },
  ],
  consent: l("{studio} may contact you about your map. Nothing else, never sold.", "{studio} peut vous contacter au sujet de votre carte. Rien d'autre, jamais vendu."),
  see: l("Open my map", "Ouvrir ma carte"),
  sending: l("Opening…", "Ouverture…"),
  mapFor: l("The growth map of", "La carte de croissance de"),
  mission: l("Your mission", "Votre mission"),
  trap: l("The trap at this level", "Le piège à ce niveau"),
  brake: l("Your brake", "Votre frein"),
  edge: l("Your next gain", "Votre prochain gain"),
  said: l("You said", "Vous avez dit"),
  engines: l("Your five engines", "Vos cinq moteurs"),
  moves: l("Your next 3 moves", "Vos 3 prochains gestes"),
  notNow: l("Not now", "Pas maintenant"),
  ready: l("You've outgrown this level when", "Vous aurez dépassé ce niveau quand"),
  videos: l("What your videos should do now", "Ce que vos vidéos doivent faire maintenant"),
  whatIf: l("What the brake costs", "Ce que coûte le frein"),
  requests: l("Requests a month", "Demandes par mois"),
  purchase: l("Average purchase ($)", "Achat moyen ($)"),
  whatIfLine: {
    sales: l("If 1 more in 10 said yes: about {amount} more a month.", "Si 1 personne de plus sur 10 disait oui : environ {amount} de plus par mois."),
    visibility: l("With 20% more requests: about {amount} more a month.", "Avec 20 % de demandes en plus : environ {amount} de plus par mois."),
    loyalty: l("If 1 client in 5 came back once: about {amount} more a month.", "Si 1 client sur 5 revenait une fois : environ {amount} de plus par mois."),
    offer: l("With a 15% higher average purchase: about {amount} more a month.", "Avec un achat moyen 15 % plus élevé : environ {amount} de plus par mois."),
    organisation: l("Five hours a week handed over is 20 hours a month back.", "Cinq heures par semaine confiées, c'est 20 heures par mois de retrouvées."),
  },
  whatIfNote: l("A simple what-if, with your own numbers.", "Un simple calcul, avec vos propres chiffres."),
  fit: l("What fits you at {studio}", "Ce qui vous convient chez {studio}"),
  closing: {
    qualified: {
      title: l("You're a good fit for a strategy call.", "Vous êtes un bon candidat pour un appel stratégique."),
      call: l("A strategist from {studio} will call you to go through this map.", "Un stratège de {studio} vous appellera pour parcourir cette carte."),
      noCall: l("A strategist from {studio} will write to you. Reply whenever you'd like a call.", "Un stratège de {studio} vous écrira. Répondez dès que vous souhaitez un appel."),
    },
    possible: {
      title: l("Your map is with {studio} too.", "Votre carte est aussi chez {studio}."),
      call: l("Someone from the studio will be in touch to see where we can help.", "Quelqu'un du studio vous contactera pour voir où nous pouvons aider."),
      noCall: l("Someone from the studio will write to you. Reply whenever you'd like to talk.", "Quelqu'un du studio vous écrira. Répondez dès que vous souhaitez en parler."),
    },
    not_yet: {
      title: l("Start with the first move.", "Commencez par le premier geste."),
      call: l("This map works on your own too. We'll gladly pick it up with you when the time is right.", "Cette carte fonctionne aussi par vous-même. Nous la reprendrons avec plaisir quand ce sera le bon moment."),
      noCall: l("This map works on your own too. We'll gladly pick it up with you when the time is right.", "Cette carte fonctionne aussi par vous-même. Nous la reprendrons avec plaisir quand ce sera le bon moment."),
    },
  },
  errors: {
    name: l("Enter your first name.", "Entrez votre prénom."),
    business: l("Enter the name of your business.", "Entrez le nom de votre entreprise."),
    contact: l("Enter an email or a phone number, so we can reach you.", "Entrez un courriel ou un numéro de téléphone, pour qu'on puisse vous joindre."),
    email: l("That email address doesn't look right.", "Cette adresse courriel ne semble pas correcte."),
    answers: l("Something went missing. Go back and answer each question.", "Il manque quelque chose. Revenez en arrière et répondez à chaque question."),
    busy: l("We couldn't save your answers. Try again in a moment.", "Nous n'avons pas pu enregistrer vos réponses. Réessayez dans un instant."),
  },
} as const;
