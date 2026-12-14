// The director's skills: how a professional films each kind of shot. A shot of the script is
// matched to one recipe (a line said to camera, an interview answer, hands at work, a pour, a
// storefront, someone walking in…), and the recipe brings what a videographer knows about it:
// the set-up in a few steps, the one thing to say before rolling, the cue on "Action", how long
// to roll for the edit, what the checks should allow (eyes off the lens in an interview, an empty
// frame before an entrance, a moving camera's sway), and the extra shot to grab for the edit.
// Pure: the same shot always gets the same skill.

import type { Lang } from "../i18n.ts";
import { specOf, type Spec } from "./grammar.ts";
import type { Shot } from "./types.ts";

type L = { en: string; fr: string };

export type SkillId =
  | "to-camera"
  | "interview"
  | "walk-and-talk"
  | "follow"
  | "entrance"
  | "exit"
  | "reaction"
  | "moment"
  | "over-the-shoulder"
  | "team"
  | "hands-at-work"
  | "top-down"
  | "pour-and-food"
  | "product-hero"
  | "texture"
  | "screen"
  | "storefront"
  | "the-room"
  | "reveal"
  | "before-after";

export type Skill = {
  id: SkillId;
  name: L;
  // Why it looks professional, in one line.
  why: L;
  // The set-up, in order, before rolling.
  steps: L[];
  // Said when the shot is given: the one thing that matters most.
  say: L;
  // On the picture at "Action" and while rolling (never said: the microphone is recording).
  cue: L;
  // Roll at least this long: the editor needs room before and after the action.
  roll?: number;
  // The eyes belong off the lens (an answer to someone, a reaction, a moment caught).
  eyesOff?: boolean;
  // The frame starts empty: no one in view yet is right, not a fault.
  emptyStart?: boolean;
  // A camera that moves with the action sways more: how much more counts as steady.
  sway?: number;
  // Straight lines matter: walls and door frames must stand straight (tighter level).
  level?: boolean;
  // Small detail: the picture must be stiller than usual.
  still?: boolean;
  // The thing goes in the middle of the frame.
  centered?: boolean;
  // After a keeper: the extra shot a professional grabs for the edit.
  bonus: L;
};

const l = (en: string, fr: string): L => ({ en, fr });

export const SKILLS: Record<SkillId, Skill> = {
  "to-camera": {
    id: "to-camera",
    name: l("Talking to camera", "Face caméra"),
    why: l("Eyes in the lens, light on the face, phone at eye level: it feels like a conversation.", "Le regard dans l'objectif, la lumière sur le visage, le téléphone à hauteur des yeux : on dirait une conversation."),
    steps: [l("Face a window: the light on your face, never behind you.", "Face à une fenêtre : la lumière sur le visage, jamais derrière."), l("Phone at eye level, an arm's length away.", "Téléphone à hauteur des yeux, à bout de bras."), l("Look into the lens, not at yourself on the screen.", "Regardez l'objectif, pas votre image à l'écran.")],
    say: l("Talk to one person you like, right in the lens.", "Parlez à une personne que vous aimez, droit dans l'objectif."),
    cue: l("Talk to one person, in the lens.", "Parlez à une personne, dans l'objectif."),
    bonus: l("Say the first words once more, stronger: the hook is cut from the best start.", "Redites les premiers mots, plus fort : l'accroche se coupe dans le meilleur départ."),
  },
  interview: {
    id: "interview",
    name: l("Interview", "Entrevue"),
    why: l("Eyes just beside the lens, on the person asking: it reads as a real conversation.", "Le regard juste à côté de l'objectif, sur la personne qui pose les questions : on y croit."),
    steps: [l("The person asking sits right beside the phone, at the same height.", "La personne qui pose les questions s'assoit juste à côté du téléphone, à la même hauteur."), l("Answer them, not the lens.", "Répondez-lui à elle, pas à l'objectif."), l("Frame a little to one side, with room on the side you look to.", "Cadrez un peu de côté, avec de l'espace du côté du regard.")],
    say: l("Look at the person asking, just beside the lens.", "Regardez la personne qui pose les questions, juste à côté de l'objectif."),
    cue: l("Answer them, not the camera.", "Répondez-lui, pas à la caméra."),
    eyesOff: true,
    bonus: l("One more answer, shorter: say it in one breath.", "Une autre réponse, plus courte : dites-la d'un seul souffle."),
  },
  "walk-and-talk": {
    id: "walk-and-talk",
    name: l("Walk and talk", "Marcher en parlant"),
    why: l("Moving while talking makes a line feel alive and sure.", "Marcher en parlant donne de la vie et de l'assurance."),
    steps: [l("0.5x lens, the phone at chest height, elbows in.", "Objectif 0.5x, téléphone à hauteur de poitrine, coudes serrés."), l("Start walking two steps before the line.", "Commencez à marcher deux pas avant la réplique."), l("Walk heel to toe, knees soft.", "Marchez du talon vers les orteils, genoux souples.")],
    say: l("Walk first, then talk. Knees soft.", "Marchez d'abord, puis parlez. Genoux souples."),
    cue: l("Walk, then talk.", "Marchez, puis parlez."),
    sway: 2.2,
    bonus: l("One more walking the other way: the editor gets a cut.", "Une autre en marchant dans l'autre sens : le monteur aura une coupe."),
  },
  follow: {
    id: "follow",
    name: l("Following", "Suivi"),
    why: l("The camera walks with them: the viewer comes along.", "La caméra marche avec la personne : on l'accompagne."),
    steps: [l("Same distance behind or beside them the whole way.", "Même distance derrière ou à côté, tout le long."), l("Bend your knees and walk heel to toe.", "Pliez les genoux et marchez du talon vers les orteils."), l("Start moving before Action, keep going after Cut.", "Bougez avant Action, continuez après Coupez.")],
    say: l("Stay the same distance, knees soft.", "Gardez la même distance, genoux souples."),
    cue: l("Walk naturally. Don't look at the camera.", "Marchez naturellement. Ne regardez pas la caméra."),
    eyesOff: true,
    sway: 2.2,
    roll: 6,
    bonus: l("One from the front, walking backward ahead of them, slowly.", "Une de face, en reculant devant la personne, lentement."),
  },
  entrance: {
    id: "entrance",
    name: l("Walking in", "Entrée dans le cadre"),
    why: l("An empty frame someone walks into gives the editor a clean cut.", "Un cadre vide où quelqu'un entre donne au monteur une coupe nette."),
    steps: [l("Rest the phone and frame the empty spot.", "Posez le téléphone et cadrez l'endroit vide."), l("Start out of the frame.", "Commencez hors du cadre."), l("Walk in on Action and stop on your mark.", "Entrez à Action et arrêtez-vous sur votre marque.")],
    say: l("Start out of the frame, walk in on Action.", "Commencez hors du cadre, entrez à Action."),
    cue: l("Walk in now.", "Entrez maintenant."),
    emptyStart: true,
    roll: 6,
    bonus: l("One more, walking in from the other side.", "Une autre, en entrant par l'autre côté."),
  },
  exit: {
    id: "exit",
    name: l("Walking out", "Sortie du cadre"),
    why: l("Leaving the frame closes a scene: the editor cuts on the empty frame.", "Sortir du cadre ferme une scène : le monteur coupe sur le cadre vide."),
    steps: [l("Rest the phone, the person in the frame.", "Posez le téléphone, la personne dans le cadre."), l("On Action, walk out of the frame.", "À Action, sortez du cadre."), l("Keep rolling two seconds on the empty frame.", "Laissez tourner deux secondes sur le cadre vide.")],
    say: l("Walk out on Action, and I keep rolling after.", "Sortez à Action, je continue de filmer après."),
    cue: l("Walk out, and keep going.", "Sortez, et continuez."),
    roll: 6,
    bonus: l("One where they walk toward the lens until it goes dark.", "Une où la personne s'approche de l'objectif jusqu'à le masquer."),
  },
  reaction: {
    id: "reaction",
    name: l("Reaction", "Réaction"),
    why: l("Faces listening and reacting sell the story more than words.", "Un visage qui écoute et réagit vend l'histoire mieux que les mots."),
    steps: [l("Someone talks to them from beside the camera.", "Quelqu'un leur parle depuis le côté de la caméra."), l("Eyes on that person, not the lens.", "Le regard sur cette personne, pas sur l'objectif."), l("Roll before the reaction and keep rolling after.", "Filmez avant la réaction et continuez après.")],
    say: l("Listen for real, and let it show.", "Écoutez vraiment, et laissez-le paraître."),
    cue: l("Listen, and react.", "Écoutez, et réagissez."),
    eyesOff: true,
    roll: 5,
    bonus: l("A quiet one: just listening, no reaction, for the editor.", "Une plus calme : juste écouter, sans réagir, pour le monteur."),
  },
  moment: {
    id: "moment",
    name: l("A real moment", "Moment naturel"),
    why: l("Real action, not posing: let it happen in front of the lens.", "Une vraie action, pas une pose : laissez-la se passer devant l'objectif."),
    steps: [l("Do it for real, at your normal pace.", "Faites-le pour vrai, à votre rythme normal."), l("Don't look at the camera.", "Ne regardez pas la caméra."), l("Start a second before, finish a second after.", "Commencez une seconde avant, finissez une seconde après.")],
    say: l("Do it for real, and forget the camera.", "Faites-le pour vrai, et oubliez la caméra."),
    cue: l("Go. Forget the camera.", "Allez-y. Oubliez la caméra."),
    eyesOff: true,
    roll: 5,
    bonus: l("The same action, closer: just the hands or the face.", "La même action, plus près : juste les mains ou le visage."),
  },
  "over-the-shoulder": {
    id: "over-the-shoulder",
    name: l("Over the shoulder", "Par-dessus l'épaule"),
    why: l("A shoulder at the edge puts the viewer in the room.", "Une épaule au bord du cadre met le spectateur dans la pièce."),
    steps: [l("Phone behind one shoulder, a little of it in the frame.", "Téléphone derrière une épaule, un peu d'épaule dans le cadre."), l("Frame what they look at, or the other person's face.", "Cadrez ce que la personne regarde, ou le visage de l'autre."), l("Keep the shoulder soft at the edge, a third of the frame at most.", "L'épaule floue au bord, un tiers du cadre au plus.")],
    say: l("Phone behind the shoulder, a bit of it in the frame.", "Le téléphone derrière l'épaule, un peu d'épaule dans le cadre."),
    cue: l("Keep going, I'm behind you.", "Continuez, je suis derrière vous."),
    eyesOff: true,
    bonus: l("The reverse: the other side's face, over the other shoulder.", "Le contrechamp : l'autre visage, par-dessus l'autre épaule."),
  },
  team: {
    id: "team",
    name: l("The team", "L'équipe"),
    why: l("Everyone close and lit together reads as a team people trust.", "Tout le monde proche et bien éclairé : une équipe à qui on fait confiance."),
    steps: [l("Everyone in the frame, every face visible.", "Tout le monde dans le cadre, chaque visage visible."), l("Closer together than feels normal; tallest at the back or the sides.", "Plus serrés que d'habitude ; les plus grands derrière ou sur les côtés."), l("Phone at eye level, 0.5x if the room is small.", "Téléphone à hauteur des yeux, 0.5x si la pièce est petite.")],
    say: l("Everyone closer together, all faces in view.", "Tout le monde plus serré, tous les visages visibles."),
    cue: l("A real laugh, together.", "Un vrai rire, ensemble."),
    bonus: l("One moment of them working together, no one looking at the lens.", "Un moment où l'équipe travaille ensemble, sans regarder l'objectif."),
  },
  "hands-at-work": {
    id: "hands-at-work",
    name: l("Hands at work", "Mains au travail"),
    why: l("Close, slow hands show the skill better than any line.", "Des mains de près, lentes, montrent le savoir-faire mieux qu'une phrase."),
    steps: [l("From the side or above, the hands filling the frame.", "De côté ou du dessus, les mains remplissent le cadre."), l("Light from the side shows the texture.", "Une lumière de côté montre la texture."), l("Do it slower than usual, three times.", "Faites-le plus lentement que d'habitude, trois fois.")],
    say: l("Slower than usual, and three times.", "Plus lentement que d'habitude, et trois fois."),
    cue: l("Slowly. Again. Once more.", "Lentement. Encore. Une dernière fois."),
    eyesOff: true,
    roll: 7,
    bonus: l("The same from straight above, for a cut.", "La même chose vue du dessus, pour une coupe."),
  },
  "top-down": {
    id: "top-down",
    name: l("From above", "Vue de dessus"),
    why: l("A flat, clean table from above looks designed.", "Une table nette vue du dessus a l'air pensée."),
    steps: [l("Phone flat above, parallel to the table.", "Téléphone à plat au-dessus, parallèle à la table."), l("Clear the table: only what the shot needs.", "Videz la table : seulement ce dont le plan a besoin."), l("Hands come in from the bottom or the side.", "Les mains entrent par le bas ou par le côté.")],
    say: l("Phone flat above, straight down. Clear the table.", "Téléphone à plat au-dessus, droit vers le bas. Videz la table."),
    cue: l("Bring it in, slowly.", "Amenez-le, lentement."),
    eyesOff: true,
    roll: 5,
    bonus: l("The finished table, still, for three seconds.", "La table terminée, immobile, trois secondes."),
  },
  "pour-and-food": {
    id: "pour-and-food",
    name: l("Food and pours", "Nourriture et versés"),
    why: l("Slow pours, steam and drops make food look irresistible.", "Un versé lent, la vapeur et les gouttes rendent la nourriture irrésistible."),
    steps: [l("Low, a little from the side.", "Bas, un peu de côté."), l("Light from behind the food: steam and drops shine.", "La lumière derrière la nourriture : la vapeur et les gouttes brillent."), l("Pour slowly, all the way, then hold.", "Versez lentement, jusqu'au bout, puis tenez.")],
    say: l("Pour slowly, all the way, and hold after.", "Versez lentement, jusqu'au bout, et tenez après."),
    cue: l("Slowly, all the way.", "Lentement, jusqu'au bout."),
    eyesOff: true,
    roll: 6,
    bonus: l("A close one of the finished plate, with a slow push in.", "Un gros plan de l'assiette finie, en avançant lentement."),
  },
  "product-hero": {
    id: "product-hero",
    name: l("Product", "Produit en vedette"),
    why: l("A clear background and a slow move make any product look premium.", "Un fond dégagé et un mouvement lent rendent tout produit haut de gamme."),
    steps: [l("Product in the middle, the background clear.", "Le produit au centre, le fond dégagé."), l("2x lens, a step back: no distortion.", "Objectif 2x, un pas en arrière : pas de déformation."), l("Push in or turn around it, slowly.", "Avancez ou tournez autour, lentement.")],
    say: l("In the middle, background clear, move slowly.", "Au centre, le fond dégagé, bougez lentement."),
    cue: l("Slowly, keep it centered.", "Lentement, gardez-le au centre."),
    eyesOff: true,
    centered: true,
    roll: 5,
    bonus: l("One in a hand, being used.", "Un dans une main, en train de servir."),
  },
  texture: {
    id: "texture",
    name: l("Detail", "Détail"),
    why: l("A detail filling the frame gives the edit its rhythm.", "Un détail qui remplit le cadre donne du rythme au montage."),
    steps: [l("As close as the phone can focus, then a little back.", "Aussi près que le téléphone peut faire le point, puis un peu en arrière."), l("Tap the detail on the screen to focus.", "Touchez le détail à l'écran pour faire le point."), l("Hold perfectly still, or move a few millimetres.", "Restez parfaitement immobile, ou bougez de quelques millimètres.")],
    say: l("Close, tap to focus, and hold very still.", "De près, touchez pour faire le point, et restez très immobile."),
    cue: l("Very still.", "Très immobile."),
    eyesOff: true,
    still: true,
    roll: 4,
    bonus: l("A second detail of the same thing, from another side.", "Un deuxième détail de la même chose, d'un autre côté."),
  },
  screen: {
    id: "screen",
    name: l("A screen", "Un écran"),
    why: l("A bright, clean screen with no glare reads at a glance.", "Un écran lumineux, sans reflet, se lit d'un coup d'œil."),
    steps: [l("Brightness all the way up, no window reflected in it.", "Luminosité au maximum, aucune fenêtre qui s'y reflète."), l("Turn it a little to kill reflections.", "Tournez-le un peu pour enlever les reflets."), l("Scroll slowly, one tap at a time.", "Faites défiler lentement, une touche à la fois.")],
    say: l("Brightness all the way up, no glare, scroll slowly.", "Luminosité au maximum, sans reflet, défilez lentement."),
    cue: l("Scroll slowly.", "Défilez lentement."),
    eyesOff: true,
    roll: 5,
    bonus: l("The face looking at the screen, from the side.", "Le visage qui regarde l'écran, de côté."),
  },
  storefront: {
    id: "storefront",
    name: l("The storefront", "La façade"),
    why: l("Straight lines and a still frame say an established business.", "Des lignes droites et un cadre fixe disent une entreprise établie."),
    steps: [l("From across the street, the whole front in the frame.", "De l'autre côté de la rue, toute la façade dans le cadre."), l("Phone level: the building's lines straight up.", "Téléphone droit : les lignes du bâtiment bien verticales."), l("Rest it and hold; people passing by is a plus.", "Posez-le et tenez ; des passants, c'est un plus.")],
    say: l("The whole front, phone straight, and hold.", "Toute la façade, téléphone droit, et tenez."),
    cue: l("Hold it still.", "Tenez immobile."),
    level: true,
    roll: 6,
    bonus: l("The sign, close, from a low angle.", "L'enseigne, de près, en contre-plongée."),
  },
  "the-room": {
    id: "the-room",
    name: l("The place", "Le lieu"),
    why: l("A tidy, bright room from a corner shows the whole place at its best.", "Une pièce rangée et lumineuse, filmée d'un coin, montre le lieu sous son meilleur jour."),
    steps: [l("0.5x lens, from a corner, at chest height.", "Objectif 0.5x, depuis un coin, à hauteur de poitrine."), l("All the lights on, the place tidy.", "Toutes les lumières allumées, le lieu rangé."), l("A slow pan, or perfectly still.", "Un panoramique lent, ou parfaitement fixe.")],
    say: l("From a corner, 0.5x, lights on, slowly.", "Depuis un coin, 0.5x, lumières allumées, lentement."),
    cue: l("Slowly across.", "Lentement, d'un côté à l'autre."),
    level: true,
    roll: 6,
    bonus: l("The same room with someone at work in it.", "La même pièce avec quelqu'un qui y travaille."),
  },
  reveal: {
    id: "reveal",
    name: l("Reveal", "Révélation"),
    why: l("Starting close and moving back makes the viewer wait for the picture.", "Commencer de près et reculer fait attendre l'image au spectateur."),
    steps: [l("Start close on a detail, or on a wall.", "Commencez de près sur un détail, ou sur un mur."), l("Move back, or slide to the side, to show the scene.", "Reculez, ou glissez de côté, pour montrer la scène."), l("One smooth move, then hold at the end.", "Un seul mouvement fluide, puis tenez à la fin.")],
    say: l("Start close, one slow move back, then hold.", "Commencez de près, un lent mouvement en arrière, puis tenez."),
    cue: l("Back, slowly. Hold.", "Reculez lentement. Tenez."),
    eyesOff: true,
    sway: 1.6,
    roll: 6,
    bonus: l("The same move, faster, for a transition.", "Le même mouvement, plus rapide, pour une transition."),
  },
  "before-after": {
    id: "before-after",
    name: l("Before and after", "Avant / après"),
    why: l("The very same frame twice makes the change obvious.", "Exactement le même cadre deux fois rend le changement évident."),
    steps: [l("Mark the phone's spot: tape, or rest it on something.", "Marquez la place du téléphone : un ruban, ou posez-le sur quelque chose."), l("Same light, same height, same distance.", "Même lumière, même hauteur, même distance."), l("Film the after from the exact same spot.", "Filmez l'après exactement du même endroit.")],
    say: l("Don't move the phone between before and after.", "Ne bougez pas le téléphone entre l'avant et l'après."),
    cue: l("Don't move the phone.", "Ne bougez pas le téléphone."),
    still: true,
    roll: 4,
    bonus: l("A slow turn of the result, close.", "Un lent tour du résultat, de près."),
  },
};

export const SKILL_LIST: Skill[] = Object.values(SKILLS);

// ---------------------------------------------------------------- which skill a shot needs

const words = (alternatives: string) => new RegExp(`(?<!\\p{L})(?:${alternatives})(?!\\p{L})`, "iu");

// "Before and after" said as such, a transformation, or a shot titled "Before:" / "Après :".
const BEFORE_AFTER = /(?<!\p{L})(?:before[\s/&-]+(?:and\s+)?after|avant[\s/&-]+(?:et\s+)?apr[eè]s|transformation|glow[- ]?up|r[ée]sultat final|final result)(?!\p{L})|^\s*(?:before|after|avant|apr[eè]s|result|r[ée]sultat)\s*[:—–-]/iu;
const INTERVIEW = words("interview|interviews|entrevue|entretien|answers|répond|repond|off[- ]camera|hors[- ]champ|to the interviewer|à l'intervieweur");
// Not "marche" alone: "ça marche" is "it works".
const WALK = words("walks?|walking|en marchant|marchant|marche vers|marche dans|marche avec|walk and talk");
const SCREEN = words("screen|écran|ecran|app|website|site web|scroll|défile|defile|dashboard|tableau de bord");
// Not "plat" (also "flat": "à plat") nor "pain" (also the English word).
const FOOD = words("pours?|pouring|verse|versant|versé|steam|vapeur|drizzle|sprinkle|saupoudre|garnish|plating|dressage|sauce|coffee|café|latte|espresso|tea|thé|drink|boisson|cocktail|plate|assiette|dish|cake|gâteau|bûche|croissant|pastry|pâtisserie|food|nourriture|sandwich|burger|pizza|taco|tacos|poutine|soup|soupe|bread|baguette|dessert");
const POUR = words("pours?|pouring|poured|verse|versant|versé|verser|drizzles?|drizzling|sprinkles?|saupoudre|nappe|coule");
const PRODUCT = words("product|products|produit|produits|packaging|bottle|bouteille|flacon|jar|pot|box|boîte|serum|sérum|cream|crème|label|étiquette|hero");
const FRONT = words("storefront|shopfront|exterior|façade|facade|vitrine|devanture|enseigne|street|rue|building|bâtiment|sign");
const REVEAL = words("reveal|reveals|révèle|revele|révéler|reveler|dévoile|devoile");
const ENTER = words("walks in|walking in|comes in|enters|entering|arrives|arriving|entre dans|entrer dans|arrive|s'approche|s’approche|walks toward|walking toward|s'approcher|s’approcher");
const EXIT = words("walks away|walking away|walks out|leaves|leaving|exits|s'éloigne|s’éloigne|s'éloigner|s’éloigner|sort du|sort de|sortir|quitte");
const FOLLOW = words("follow|follows|following|suivi|on suit|tracking|walks with|walking with");
const OTS = words("over the shoulder|over-the-shoulder|par-dessus l'épaule|par-dessus l’épaule|par dessus l'épaule|ots");
const TEAM = words("team|équipe|equipe|group|groupe|staff|everyone|tout le monde|colleagues|collègues");
const REACT = words("reacts?|reaction|réaction|reaction shot|listens|listening|écoute|ecoute|laughs?|rit|rire|smiles?|sourit|sourire|surprised|surprise|nods|hoche");

// The skill for a shot: from what it is (its spec) and the words of the script.
export function skillFor(shot: Pick<Shot, "subject" | "framing" | "setup" | "direction" | "title" | "lines" | "tip"> & { spec?: Shot["spec"] }, spec: Spec = specOf(shot)): Skill {
  const text = `${shot.title ?? ""} ${shot.direction ?? ""} ${shot.setup ?? ""}`;
  const speaks = !!shot.lines?.trim();
  if (speaks) {
    if (INTERVIEW.test(text)) return SKILLS.interview;
    if (spec.move === "follow" || WALK.test(text)) return SKILLS["walk-and-talk"];
    return SKILLS["to-camera"];
  }
  if ((BEFORE_AFTER.test(shot.title ?? "") || BEFORE_AFTER.test(text)) && spec.focus !== "place") return SKILLS["before-after"];
  // A pour is about the liquid, whoever pours ("Il verse le lait").
  if (POUR.test(text)) return SKILLS["pour-and-food"];
  if (spec.move === "pull" || REVEAL.test(text)) return SKILLS.reveal;
  const thing = spec.focus === "object" || spec.focus === "hands";
  if (thing && SCREEN.test(text)) return SKILLS.screen;
  // Where the camera stands, whatever it looks at.
  if (OTS.test(text)) return SKILLS["over-the-shoulder"];
  // Someone moving through the frame, even down a street or into a room.
  if (!thing) {
    if (spec.move === "follow" || FOLLOW.test(text)) return SKILLS.follow;
    if (EXIT.test(text)) return SKILLS.exit;
    if (ENTER.test(text)) return SKILLS.entrance;
  }
  if (spec.focus === "place") return FRONT.test(text) ? SKILLS.storefront : SKILLS["the-room"];
  if (thing) {
    if (FOOD.test(text) && spec.focus === "object") return SKILLS["pour-and-food"];
    if (spec.angle === "top") return SKILLS["top-down"];
    if (spec.focus === "hands") return SKILLS["hands-at-work"];
    if (spec.size === "ecu") return SKILLS.texture;
    if (PRODUCT.test(text) || spec.move === "push" || spec.move === "orbit") return SKILLS["product-hero"];
    return spec.size === "cu" ? SKILLS.texture : SKILLS["product-hero"];
  }
  // A person, without a line.
  if (TEAM.test(text)) return SKILLS.team;
  if (REACT.test(text)) return SKILLS.reaction;
  if (spec.angle === "top") return SKILLS["top-down"];
  return SKILLS.moment;
}

export const told = (s: L, lang: Lang) => (lang === "fr" ? s.fr : s.en);

// How long the camera rolls for this shot when it stops on its own: the script's hold, or longer
// when the skill needs room around the action.
export const rollFor = (shot: Pick<Shot, "hold">, skill: Skill) => Math.max(shot.hold, skill.roll ?? 0);

// The other half of a before/after: for the "after" shot, the plan's "before" shot, so the after
// can be lined up on it. A shot is the after when its title says so ("After:", "Après :",
// "Result", "Résultat").
const AFTER = /^\s*(?:after|apr[eè]s|result|r[ée]sultat)(?!\p{L})/iu;
const BEFORE = /^\s*(?:before|avant)(?!\p{L})/iu;
export function beforeOf<S extends Pick<Shot, "id" | "title" | "direction" | "setup" | "subject" | "framing" | "lines" | "tip"> & { spec?: Shot["spec"] }>(shot: S, shots: S[]): S | null {
  if (skillFor(shot).id !== "before-after" || !AFTER.test(shot.title ?? "")) return null;
  return shots.find((s) => s.id !== shot.id && BEFORE.test(s.title ?? "") && skillFor(s).id === "before-after") ?? null;
}
