// The studio's public quiz (/plan): nine questions about a business, its content and its money.
// The person gets a plan for their next 90 days of content; the studio gets a lead, scored
// against its own packs. Everything the quiz says and decides is here, so the page, the Sales
// app and the server read the same thing. No account, no database: plain data and functions.

export type Locale = "en" | "fr";
type L = Record<Locale, string>;

export const QUESTION_IDS = ["business", "content", "obstacle", "goal", "team", "revenue", "invest", "start", "decides"] as const;
export type QuestionId = (typeof QUESTION_IDS)[number];
export type Answers = Record<QuestionId, string>;

export type Option = { id: string; label: L; hint?: L };
export type Question = { id: QuestionId; title: L; help?: L; options: Option[] };

const o = (id: string, en: string, fr: string, hint?: L): Option => ({ id, label: { en, fr }, hint });

export const QUESTIONS: Question[] = [
  {
    id: "business",
    title: { en: "What kind of business is it?", fr: "De quel type d'entreprise s'agit-il ?" },
    options: [
      o("food", "Restaurant, café or food", "Restaurant, café ou alimentation"),
      o("beauty", "Beauty, wellness or health", "Beauté, bien-être ou santé"),
      o("realestate", "Real estate", "Immobilier"),
      o("fitness", "Fitness or sport", "Entraînement ou sport"),
      o("retail", "Shop or online store", "Boutique ou vente en ligne"),
      o("services", "Professional services", "Services professionnels"),
      o("trades", "Construction, renovation or trades", "Construction, rénovation ou métiers"),
      o("other", "Something else", "Autre chose"),
    ],
  },
  {
    id: "content",
    title: { en: "Where does your content stand today?", fr: "Où en est votre contenu aujourd'hui ?" },
    options: [
      o("none", "We don't post yet", "Nous ne publions pas encore"),
      o("sometimes", "We post now and then", "Nous publions de temps en temps"),
      o("weekly", "We post every week, ourselves", "Nous publions chaque semaine, nous-mêmes"),
      o("paid", "We already pay someone for it", "Nous payons déjà quelqu'un pour ça"),
    ],
  },
  {
    id: "obstacle",
    title: { en: "What gets in the way most?", fr: "Qu'est-ce qui vous bloque le plus ?" },
    options: [
      o("time", "No time to film and edit", "Pas le temps de filmer et de monter"),
      o("ideas", "We don't know what to post", "Nous ne savons pas quoi publier"),
      o("quality", "It doesn't look professional", "Ça ne fait pas professionnel"),
      o("results", "We get views, not customers", "Des vues, mais pas de clients"),
      o("consistency", "We start, then we stop", "On commence, puis on arrête"),
    ],
  },
  {
    id: "goal",
    title: { en: "What should the next 90 days bring?", fr: "Que doivent apporter les 90 prochains jours ?" },
    options: [
      o("customers", "More customers", "Plus de clients"),
      o("launch", "A launch: a product, a place, an offer", "Un lancement : un produit, un lieu, une offre"),
      o("brand", "A name people recognise", "Un nom qu'on reconnaît"),
      o("hiring", "Good people to hire", "De bonnes personnes à embaucher"),
    ],
  },
  {
    id: "team",
    title: { en: "How many people work in the business?", fr: "Combien de personnes travaillent dans l'entreprise ?" },
    options: [o("solo", "Just me", "Seulement moi"), o("small", "2 to 5", "2 à 5"), o("medium", "6 to 20", "6 à 20"), o("large", "More than 20", "Plus de 20")],
  },
  {
    id: "revenue",
    title: { en: "What did the business bring in over the last 12 months?", fr: "Combien l'entreprise a-t-elle rapporté dans les 12 derniers mois ?" },
    help: { en: "A range is enough. It stays between us.", fr: "Une fourchette suffit. Cela reste entre nous." },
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
    title: { en: "What could you put into content each month, to have it done for you?", fr: "Combien pourriez-vous investir par mois pour que ce soit fait pour vous ?" },
    help: { en: "Filming, editing and the plan behind it. An honest range helps us aim the plan.", fr: "Le tournage, le montage et le plan derrière. Une fourchette honnête nous aide à viser juste." },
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
    title: { en: "When would you like to start?", fr: "Quand aimeriez-vous commencer ?" },
    options: [
      o("now", "As soon as possible", "Dès que possible"),
      o("month", "Within a month", "D'ici un mois"),
      o("quarter", "In two or three months", "Dans deux ou trois mois"),
      o("looking", "I'm only looking for now", "Je regarde seulement, pour l'instant"),
    ],
  },
  {
    id: "decides",
    title: { en: "Who decides on this?", fr: "Qui décide pour ce projet ?" },
    options: [o("me", "I do", "Moi"), o("partner", "Me, with a partner", "Moi, avec un associé"), o("other", "Someone else", "Quelqu'un d'autre")],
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

// ---------------------------------------------------------------- the score (for the studio)

export type Tier = "qualified" | "possible" | "not_yet";
export const TIER_LABEL: Record<Tier, string> = { qualified: "Qualified", possible: "Possible", not_yet: "Not yet" };

// Where a lead stands with sales (leads.status).
export const LEAD_STATUS: Record<string, string> = { new: "New", contacted: "Contacted", call_booked: "Call booked", won: "Became a client", lost: "Not going ahead" };

export type QuizPack = { id: string; name: string; priceCents: number; monthly: boolean };

// Dollars a month the answer allows, at most.
const BUDGET: Record<string, number> = { none: 0, under500: 499, "500to1500": 1500, "1500to3000": 3000, "3000to6000": 6000, over6000: Infinity };
// The middle of each revenue range, in dollars a year.
const REVENUE: Record<string, number> = { under100: 60_000, "100to250": 175_000, "250to500": 375_000, "500to1m": 750_000, "1mto5m": 2_500_000, over5m: 7_000_000 };
const START: Record<string, [number, string]> = {
  now: [15, "Wants to start as soon as possible"],
  month: [12, "Wants to start within a month"],
  quarter: [6, "Wants to start in two or three months"],
  looking: [0, "Only looking for now"],
};
const DECIDES: Record<string, [number, string]> = { me: [10, "Decides alone"], partner: [7, "Decides with a partner"], other: [2, "Someone else decides"] };
const CONTENT: Record<string, [number, string]> = {
  paid: [5, "Already pays someone for content"],
  weekly: [5, "Posts every week already"],
  sometimes: [4, "Posts now and then"],
  none: [3, "Doesn't post yet"],
};
const OBSTACLE: Record<string, number> = { time: 5, quality: 5, results: 5, ideas: 4, consistency: 4 };

const money = (dollars: number) => `$${Math.round(dollars).toLocaleString("en-US")}`;
// An answer inside a sentence: "Budget more than $6,000 a month".
const inline = (label: string | null) => (label ? label[0].toLowerCase() + label.slice(1) : "");
// Without a pack to compare with, a lead qualifies from this much a month.
const FALLBACK_ENTRY = 1000;

export type Score = { score: number; tier: Tier; reasons: string[]; packId: string | null };

// How well a lead fits, out of 100: can they afford the studio's smallest pack (40), is it a
// sensible share of what the business brings in (25), how soon (15), who decides (10), and how
// much the studio's work answers their problem (10). "Qualified" needs the budget to cover a
// pack and the pack to stay under a quarter of the revenue.
export function scoreLead(answers: Answers, packs: QuizPack[]): Score {
  const monthly = packs.filter((p) => p.monthly).sort((a, b) => a.priceCents - b.priceCents);
  const entryPack = monthly[0] ?? null;
  const entry = entryPack ? entryPack.priceCents / 100 : FALLBACK_ENTRY;
  const ceiling = BUDGET[answers.invest] ?? 0;
  // The pack their budget points to: the largest one it covers, else the smallest there is.
  const fits = monthly.filter((p) => p.priceCents / 100 <= ceiling);
  const pack = fits.at(-1) ?? entryPack;
  const reasons: string[] = [];
  let score = 0;

  const budget = inline(optionLabel("invest", answers.invest));
  const covers = ceiling >= entry && answers.invest !== "none";
  if (answers.invest === "none") reasons.push("No budget for content for now");
  else if (covers) {
    score += 40;
    reasons.push(pack ? `Budget ${budget} a month: covers ${pack.name} (${money(pack.priceCents / 100)})` : `Budget ${budget} a month`);
  } else if (ceiling >= entry * 0.6) {
    score += 20;
    reasons.push(entryPack ? `Budget ${budget} a month: close to ${entryPack.name} (${money(entry)})` : `Budget ${budget} a month: close to ${money(entry)}`);
  } else reasons.push(entryPack ? `Budget ${budget} a month: under the smallest pack (${entryPack.name}, ${money(entry)})` : `Budget ${budget} a month: under ${money(entry)}`);

  // Scored on the smallest pack (can they afford the studio at all); told for the pack their
  // budget points to, which is the one sales will talk about.
  const revenue = REVENUE[answers.revenue] ?? 1;
  const share = (entry * 12) / revenue;
  score += share <= 0.06 ? 25 : share <= 0.12 ? 16 : share <= 0.25 ? 7 : 0;
  const told = ((pack ? pack.priceCents / 100 : entry) * 12) / revenue;
  const percent = told >= 0.995 ? "more than all" : `about ${Math.max(1, Math.round(told * 100))}%`;
  reasons.push(`Revenue ${inline(optionLabel("revenue", answers.revenue))}: ${pack ? pack.name : "a pack"} would be ${percent} of it`);

  for (const [points, why] of [START[answers.start], DECIDES[answers.decides], CONTENT[answers.content]]) {
    score += points;
    reasons.push(why);
  }
  score += OBSTACLE[answers.obstacle] ?? 0;

  const tier: Tier = answers.invest === "none" ? "not_yet" : covers && share <= 0.25 && score >= 65 ? "qualified" : score >= 40 ? "possible" : "not_yet";
  return { score: Math.min(100, score), tier, reasons, packId: pack?.id ?? null };
}

// ---------------------------------------------------------------- the plan (for the person)

export type Plan = {
  // 0 to 3: how far along their content is.
  stage: number;
  stageName: string;
  stageText: string;
  focusTitle: string;
  focusText: string;
  months: { when: string; title: string; text: string }[];
  rhythm: string;
  ideas: string[];
};

export const STAGE_NAMES: L[] = [
  { en: "The starting line", fr: "La ligne de départ" },
  { en: "Finding the rhythm", fr: "Trouver le rythme" },
  { en: "Ready for a system", fr: "Prêt pour un système" },
  { en: "Raising the bar", fr: "Monter d'un cran" },
];

const STAGE: Record<string, { n: number; text: L; first: L }> = {
  none: {
    n: 0,
    text: {
      en: "You are not posting yet, so there is nothing to undo. The first 90 days are about showing up: a simple look, a few formats, and the habit.",
      fr: "Vous ne publiez pas encore, donc rien à défaire. Les 90 premiers jours servent à apparaître : un style simple, quelques formats, et l'habitude.",
    },
    first: {
      en: "Choose your look and three themes, then film your first eight videos in a single day.",
      fr: "Choisissez votre style et trois thèmes, puis tournez vos huit premières vidéos en une seule journée.",
    },
  },
  sometimes: {
    n: 1,
    text: {
      en: "You post when there is time, so people see you now and then. What's missing is a rhythm they can count on.",
      fr: "Vous publiez quand le temps le permet, donc on vous voit de temps en temps. Il manque un rythme sur lequel les gens peuvent compter.",
    },
    first: {
      en: "Turn what already worked into three formats that come back every week, and film a month of them in one day.",
      fr: "Transformez ce qui a déjà marché en trois formats qui reviennent chaque semaine, et tournez-en un mois en une journée.",
    },
  },
  weekly: {
    n: 2,
    text: {
      en: "You already post every week. The work now is to give each video a job: bring a customer, answer a doubt, show a result.",
      fr: "Vous publiez déjà chaque semaine. Il s'agit maintenant de donner un rôle à chaque vidéo : amener un client, lever un doute, montrer un résultat.",
    },
    first: {
      en: "Keep your two best formats and drop the rest. Add one video a week whose only job is to sell.",
      fr: "Gardez vos deux meilleurs formats et laissez tomber le reste. Ajoutez une vidéo par semaine dont le seul rôle est de vendre.",
    },
  },
  paid: {
    n: 3,
    text: {
      en: "You already invest in content. The question is what it brings back, and how to get more from the same effort.",
      fr: "Vous investissez déjà dans le contenu. La question est ce qu'il rapporte, et comment tirer plus du même effort.",
    },
    first: {
      en: "Go through your last twenty videos: keep what brought enquiries, and stop making what didn't.",
      fr: "Passez en revue vos vingt dernières vidéos : gardez ce qui a amené des demandes, et arrêtez de faire le reste.",
    },
  },
};

const FOCUS: Record<string, { title: L; text: L }> = {
  time: {
    title: { en: "Take filming and editing off your plate", fr: "Sortir le tournage et le montage de votre agenda" },
    text: {
      en: "Your time is what's short. One shoot day can cover a whole month, as long as the scripts are written before the camera comes out.",
      fr: "C'est votre temps qui manque. Une journée de tournage peut couvrir tout un mois, à condition que les scripts soient écrits avant de sortir la caméra.",
    },
  },
  ideas: {
    title: { en: "Decide what to say before filming anything", fr: "Décider quoi dire avant de filmer" },
    text: {
      en: "Ideas run out when every video starts from zero. Three or four themes that come back each week put an end to the blank page.",
      fr: "Les idées manquent quand chaque vidéo part de zéro. Trois ou quatre thèmes qui reviennent chaque semaine règlent la page blanche.",
    },
  },
  quality: {
    title: { en: "One look, on every video", fr: "Un même style sur chaque vidéo" },
    text: {
      en: "People judge the business by the video. The same colours, lettering and sound on each one do more than a better camera would.",
      fr: "On juge l'entreprise à sa vidéo. Les mêmes couleurs, le même lettrage et le même son sur chacune font plus qu'une meilleure caméra.",
    },
  },
  results: {
    title: { en: "Make every video ask for something", fr: "Que chaque vidéo demande quelque chose" },
    text: {
      en: "Views without customers usually mean the video never says what to do next. Each one needs a single, clear next step.",
      fr: "Des vues sans clients, c'est souvent une vidéo qui ne dit pas quoi faire ensuite. Chacune a besoin d'une seule suite, claire.",
    },
  },
  consistency: {
    title: { en: "A rhythm you can actually keep", fr: "Un rythme que vous pouvez tenir" },
    text: {
      en: "Starting is easy; week six is where it stops. A month of videos made in one go takes the weekly decision away.",
      fr: "Commencer est facile ; c'est à la sixième semaine que ça s'arrête. Un mois de vidéos fait d'un coup enlève la décision de chaque semaine.",
    },
  },
};

const GOAL: Record<string, L> = {
  customers: {
    en: "Put one clear offer in every other video, with a single way to answer: a message, a call or a booking.",
    fr: "Mettez une offre claire dans une vidéo sur deux, avec une seule façon de répondre : un message, un appel ou une réservation.",
  },
  launch: {
    en: "Build up to the date: three videos that hint at it, one that shows it, and two with the first reactions.",
    fr: "Préparez la date : trois vidéos qui l'annoncent, une qui le montre, et deux avec les premières réactions.",
  },
  brand: {
    en: "Tell the story behind the business as a short series: the people, the craft, and why you do it.",
    fr: "Racontez l'histoire derrière l'entreprise en une courte série : les gens, le métier, et pourquoi vous le faites.",
  },
  hiring: {
    en: "Show a day of work as it really is: the team, the place, and what a good day looks like.",
    fr: "Montrez une journée de travail telle qu'elle est : l'équipe, le lieu, et ce qu'est une bonne journée.",
  },
};

const THIRD: L = {
  en: "Look at the numbers together. Keep the two formats that brought replies, and make more of exactly those.",
  fr: "Regardez les chiffres ensemble. Gardez les deux formats qui ont amené des réponses, et refaites exactement ceux-là.",
};

const RHYTHM: Record<string, L> = {
  none: { en: "One video a week, made by you, is enough to begin.", fr: "Une vidéo par semaine, faite par vous, suffit pour commencer." },
  under500: { en: "Two videos a week, filmed in batches.", fr: "Deux vidéos par semaine, tournées par lots." },
  "500to1500": { en: "Two to three videos a week.", fr: "Deux à trois vidéos par semaine." },
  "1500to3000": { en: "Three videos a week, from one shoot day a month.", fr: "Trois vidéos par semaine, à partir d'une journée de tournage par mois." },
  "3000to6000": { en: "Four videos a week, from two shoot days a month.", fr: "Quatre vidéos par semaine, à partir de deux journées de tournage par mois." },
  over6000: { en: "A video on most days, with a shoot schedule of its own.", fr: "Une vidéo presque chaque jour, avec son propre calendrier de tournage." },
};

const IDEAS: Record<string, L[]> = {
  food: [
    { en: "A dish being made, close up, with the sound on", fr: "Un plat en préparation, en gros plan, avec le son" },
    { en: "What the regulars order, in their own words", fr: "Ce que commandent les habitués, dans leurs mots" },
    { en: "Opening time: ten seconds behind the counter", fr: "L'ouverture : dix secondes derrière le comptoir" },
  ],
  beauty: [
    { en: "A before and after, with the steps in between", fr: "Un avant-après, avec les étapes entre les deux" },
    { en: "The question clients always ask, answered in 20 seconds", fr: "La question que les clients posent toujours, en 20 secondes" },
    { en: "A treatment seen from the client's chair", fr: "Un soin vu depuis la chaise du client" },
  ],
  realestate: [
    { en: "One home, three details nobody notices", fr: "Une propriété, trois détails que personne ne remarque" },
    { en: "One number about your market, explained simply", fr: "Un chiffre sur votre marché, expliqué simplement" },
    { en: "What first-time buyers get wrong", fr: "L'erreur des premiers acheteurs" },
  ],
  fitness: [
    { en: "One member's progress, told by them", fr: "Le progrès d'un membre, raconté par lui" },
    { en: "The mistake everyone makes on one exercise", fr: "L'erreur que tout le monde fait sur un exercice" },
    { en: "A class in fifteen seconds", fr: "Un cours en quinze secondes" },
  ],
  retail: [
    { en: "A product in use, not on a shelf", fr: "Un produit en usage, pas sur une tablette" },
    { en: "An order being packed", fr: "Une commande qu'on emballe" },
    { en: "This week's arrival, and who it's for", fr: "L'arrivage de la semaine, et pour qui il est" },
  ],
  services: [
    { en: "One client's problem, and how it was solved", fr: "Le problème d'un client, et comment il a été réglé" },
    { en: "A myth in your field, taken apart", fr: "Un mythe de votre domaine, démonté" },
    { en: "What the first meeting looks like", fr: "À quoi ressemble la première rencontre" },
  ],
  trades: [
    { en: "A job from the first day to the last, in 30 seconds", fr: "Un chantier du premier au dernier jour, en 30 secondes" },
    { en: "The detail that separates good work from quick work", fr: "Le détail qui distingue le bon travail du travail vite fait" },
    { en: "What it really costs, and why", fr: "Ce que ça coûte vraiment, et pourquoi" },
  ],
  other: [
    { en: "The question you are asked most, answered", fr: "La question qu'on vous pose le plus, avec sa réponse" },
    { en: "The people behind the business", fr: "Les gens derrière l'entreprise" },
    { en: "A result, and the story of how you got there", fr: "Un résultat, et l'histoire pour y arriver" },
  ],
};

const WHEN: L[] = [
  { en: "Days 1 to 30", fr: "Jours 1 à 30" },
  { en: "Days 31 to 60", fr: "Jours 31 à 60" },
  { en: "Days 61 to 90", fr: "Jours 61 à 90" },
];
const MONTH_TITLE: L[] = [
  { en: "Set it up", fr: "Mettre en place" },
  { en: "Aim it", fr: "Viser" },
  { en: "Do more of what worked", fr: "Refaire ce qui a marché" },
];

export function buildPlan(answers: Answers, locale: Locale): Plan {
  const stage = STAGE[answers.content] ?? STAGE.none;
  const focus = FOCUS[answers.obstacle] ?? FOCUS.time;
  const texts = [stage.first[locale], (GOAL[answers.goal] ?? GOAL.customers)[locale], THIRD[locale]];
  return {
    stage: stage.n,
    stageName: STAGE_NAMES[stage.n][locale],
    stageText: stage.text[locale],
    focusTitle: focus.title[locale],
    focusText: focus.text[locale],
    months: texts.map((text, k) => ({ when: WHEN[k][locale], title: MONTH_TITLE[k][locale], text })),
    rhythm: (RHYTHM[answers.invest] ?? RHYTHM.none)[locale],
    ideas: (IDEAS[answers.business] ?? IDEAS.other).map((i) => i[locale]),
  };
}

// ---------------------------------------------------------------- the page's own words

// {studio} is the studio's name (see brandText in @/lib/brand).
export const COPY = {
  kicker: { en: "Free · about a minute", fr: "Gratuit · environ une minute" },
  title: { en: "Your next 90 days of content, planned.", fr: "Vos 90 prochains jours de contenu, planifiés." },
  lead: {
    en: "Nine quick questions about your business. You get a plan made for it: where you stand, what to fix first, and what to film. If we look like a good fit, a strategist from {studio} goes through it with you on a call.",
    fr: "Neuf questions rapides sur votre entreprise. Vous recevez un plan fait pour elle : où vous en êtes, quoi régler en premier, et quoi filmer. Si le courant passe, un stratège de {studio} le parcourt avec vous lors d'un appel.",
  },
  begin: { en: "Build my plan", fr: "Bâtir mon plan" },
  steps: [
    { title: { en: "Answer", fr: "Répondez" }, text: { en: "Nine taps, no typing", fr: "Neuf touches, rien à écrire" } },
    { title: { en: "Read your plan", fr: "Lisez votre plan" }, text: { en: "Right away, on this page", fr: "Tout de suite, sur cette page" } },
    { title: { en: "Talk it through", fr: "Parlons-en" }, text: { en: "A free call, if we're a fit", fr: "Un appel gratuit, si ça colle" } },
  ],
  promise: { en: "No card, no commitment. Your answers stay with {studio}.", fr: "Aucune carte, aucun engagement. Vos réponses restent chez {studio}." },
  back: { en: "Back", fr: "Retour" },
  of: { en: "of", fr: "sur" },
  contactTitle: { en: "Where should we send your plan?", fr: "À qui remettre votre plan ?" },
  contactText: {
    en: "Your plan is ready. Tell us who it's for; it opens on the next screen.",
    fr: "Votre plan est prêt. Dites-nous pour qui il est ; il s'ouvre à l'écran suivant.",
  },
  firstName: { en: "First name", fr: "Prénom" },
  business: { en: "Business name", fr: "Nom de l'entreprise" },
  email: { en: "Email", fr: "Courriel" },
  phone: { en: "Phone", fr: "Téléphone" },
  instagram: { en: "Instagram (optional)", fr: "Instagram (facultatif)" },
  call: { en: "I'd like a call to go through my plan", fr: "J'aimerais un appel pour parcourir mon plan" },
  callTime: { en: "The best time to call", fr: "Le meilleur moment pour appeler" },
  times: [
    { id: "morning", label: { en: "Morning", fr: "Matin" } },
    { id: "afternoon", label: { en: "Afternoon", fr: "Après-midi" } },
    { id: "evening", label: { en: "Evening", fr: "Soir" } },
  ],
  consent: {
    en: "By continuing, you agree that {studio} may contact you about your plan. Nothing else, and never sold.",
    fr: "En continuant, vous acceptez que {studio} vous contacte au sujet de votre plan. Rien d'autre, et jamais vendu.",
  },
  see: { en: "See my plan", fr: "Voir mon plan" },
  sending: { en: "Building your plan…", fr: "Préparation de votre plan…" },
  planFor: { en: "The 90-day plan for", fr: "Le plan de 90 jours de" },
  whereYouAre: { en: "Where you stand", fr: "Où vous en êtes" },
  first: { en: "The first thing to fix", fr: "La première chose à régler" },
  next: { en: "Your next 90 days", fr: "Vos 90 prochains jours" },
  rhythm: { en: "A rhythm that fits", fr: "Un rythme qui vous convient" },
  ideas: { en: "Three videos to start with", fr: "Trois vidéos pour commencer" },
  fit: { en: "What fits you at {studio}", fr: "Ce qui vous convient chez {studio}" },
  closing: {
    qualified: {
      title: { en: "You're a good fit for a strategy call.", fr: "Vous êtes un bon candidat pour un appel stratégique." },
      call: { en: "A strategist from {studio} will call you to go through this plan and answer your questions.", fr: "Un stratège de {studio} vous appellera pour parcourir ce plan et répondre à vos questions." },
      noCall: { en: "A strategist from {studio} will write to you about this plan. Reply whenever you'd like a call.", fr: "Un stratège de {studio} vous écrira au sujet de ce plan. Répondez dès que vous souhaitez un appel." },
    },
    possible: {
      title: { en: "Your plan is with {studio} too.", fr: "Votre plan est aussi chez {studio}." },
      call: { en: "Someone from the studio will be in touch to see where we can help.", fr: "Quelqu'un du studio vous contactera pour voir où nous pouvons aider." },
      noCall: { en: "Someone from the studio will write to you. Reply whenever you'd like to talk it through.", fr: "Quelqu'un du studio vous écrira. Répondez dès que vous souhaitez en parler." },
    },
    not_yet: {
      title: { en: "Start with the first step above.", fr: "Commencez par la première étape ci-dessus." },
      call: { en: "This plan works on your own too. We've kept your answers, and we'll gladly pick it up with you when the time is right.", fr: "Ce plan fonctionne aussi par vous-même. Nous avons gardé vos réponses, et nous le reprendrons avec plaisir quand ce sera le bon moment." },
      noCall: { en: "This plan works on your own too. We've kept your answers, and we'll gladly pick it up with you when the time is right.", fr: "Ce plan fonctionne aussi par vous-même. Nous avons gardé vos réponses, et nous le reprendrons avec plaisir quand ce sera le bon moment." },
    },
  },
  errors: {
    name: { en: "Enter your first name.", fr: "Entrez votre prénom." },
    business: { en: "Enter the name of your business.", fr: "Entrez le nom de votre entreprise." },
    contact: { en: "Enter an email or a phone number, so we can reach you.", fr: "Entrez un courriel ou un numéro de téléphone, pour qu'on puisse vous joindre." },
    email: { en: "That email address doesn't look right.", fr: "Cette adresse courriel ne semble pas correcte." },
    answers: { en: "Something went missing. Go back and answer each question.", fr: "Il manque quelque chose. Revenez en arrière et répondez à chaque question." },
    busy: { en: "We couldn't save your answers. Try again in a moment.", fr: "Nous n'avons pas pu enregistrer vos réponses. Réessayez dans un instant." },
  },
} as const;
