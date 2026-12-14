// The film grammar the director speaks: how big the shot is (where the frame cuts the body), the
// camera's angle, how it moves, what the shot is of, and the things that must be in it. A shot's
// spec comes from the scriptwriter's own fields when the script has them, else from the words it
// used ("gros plan sur les mains", "slow push in", "vue de dessus"), English or French. Pure.

import type { Lang } from "../i18n.ts";
import type { Shot } from "./types.ts";

// From the tightest to the widest. A person's sizes are named by where the frame cuts the body.
export type Size = "ecu" | "cu" | "mcu" | "ms" | "mws" | "ws" | "ews";
export const SIZES: Size[] = ["ecu", "cu", "mcu", "ms", "mws", "ws", "ews"];
export type Angle = "eye" | "high" | "low" | "top";
export type Move = "static" | "pan" | "tilt" | "push" | "pull" | "follow" | "orbit" | "handheld";
// What the shot is of: a person (speaking or acting), their hands, a thing, a place.
export type Focus = "person" | "hands" | "object" | "place";

// A thing the camera can recognise (the object detector's own names), and the words that ask for it.
export type Prop = { id: string; labels: string[] };

export type Spec = { size: Size; angle: Angle; move: Move; focus: Focus; props: Prop[] };

type L = { en: string; fr: string };

export const SIZE_NAME: Record<Size, L> = {
  ecu: { en: "Extreme close-up", fr: "Très gros plan" },
  cu: { en: "Close-up", fr: "Gros plan" },
  mcu: { en: "Medium close-up", fr: "Plan rapproché" },
  ms: { en: "Medium shot", fr: "Plan taille" },
  mws: { en: "Medium wide", fr: "Plan américain" },
  ws: { en: "Wide shot", fr: "Plan en pied" },
  ews: { en: "Establishing shot", fr: "Plan d'ensemble" },
};
export const SIZE_SHORT: Record<Size, string> = { ecu: "TGP", cu: "GP", mcu: "PR", ms: "PT", mws: "PA", ws: "PE", ews: "PG" };
export const SIZE_SHORT_EN: Record<Size, string> = { ecu: "ECU", cu: "CU", mcu: "MCU", ms: "MS", mws: "MWS", ws: "WS", ews: "EWS" };

// Where the frame cuts, said plainly: what a person sees in the picture.
export const SIZE_CUT: Record<Size, L> = {
  ecu: { en: "just the eyes", fr: "seulement les yeux" },
  cu: { en: "just the face", fr: "seulement le visage" },
  mcu: { en: "from the chest up", fr: "de la poitrine à la tête" },
  ms: { en: "from the waist up", fr: "de la taille à la tête" },
  mws: { en: "from the knees up", fr: "des genoux à la tête" },
  ws: { en: "head to toe", fr: "de la tête aux pieds" },
  ews: { en: "the whole place", fr: "tout le lieu" },
};

// The same, for what a shot of hands or of a thing shows.
const DETAIL_CUT: Record<Size, L> = {
  ecu: { en: "one detail fills the frame", fr: "un seul détail remplit le cadre" },
  cu: { en: "it fills the frame", fr: "il remplit le cadre" },
  mcu: { en: "with a little room around it", fr: "avec un peu d'espace autour" },
  ms: { en: "with the space around it", fr: "avec l'espace autour" },
  mws: { en: "with the space around it", fr: "avec l'espace autour" },
  ws: { en: "the whole place", fr: "tout le lieu" },
  ews: { en: "the whole place", fr: "tout le lieu" },
};

// Where the frame cuts for this shot, said plainly: "from the chest up", "the hands fill the frame".
export function cutOf(spec: Pick<Spec, "size" | "focus" | "props">, lang: Lang): string {
  const fr = lang === "fr";
  if (spec.focus === "person" || spec.focus === "place") return fr ? SIZE_CUT[spec.size].fr : SIZE_CUT[spec.size].en;
  if (spec.size === "cu" || spec.size === "ecu") {
    const what = spec.focus === "hands" ? (fr ? "les mains" : "the hands") : spec.props.length && PROP_NAME[spec.props[0].id] ? (fr ? PROP_NAME[spec.props[0].id].fr : PROP_NAME[spec.props[0].id].en) : null;
    if (what) {
      const plural = fr ? what.startsWith("les ") : what === "the hands" || what === "the flowers" || what === "the scissors";
      return spec.size === "ecu" ? (fr ? `très près, ${what} ${plural ? "remplissent" : "remplit"} le cadre` : `very close, ${what} ${plural ? "fill" : "fills"} the frame`) : fr ? `${what} ${plural ? "remplissent" : "remplit"} le cadre` : `${what} ${plural ? "fill" : "fills"} the frame`;
    }
  }
  return fr ? DETAIL_CUT[spec.size].fr : DETAIL_CUT[spec.size].en;
}

export const ANGLE_NAME: Record<Angle, L> = {
  eye: { en: "Eye level", fr: "Hauteur des yeux" },
  high: { en: "High angle", fr: "Plongée" },
  low: { en: "Low angle", fr: "Contre-plongée" },
  top: { en: "Top-down", fr: "Vue de dessus" },
};
export const ANGLE_HOW: Record<Angle, L> = {
  eye: { en: "phone at eye level, straight", fr: "téléphone à hauteur des yeux, bien droit" },
  high: { en: "phone above, pointing down a little", fr: "téléphone au-dessus, pointé un peu vers le bas" },
  low: { en: "phone low, pointing up", fr: "téléphone en bas, pointé vers le haut" },
  top: { en: "phone flat above, pointing straight down", fr: "téléphone à plat au-dessus, pointé droit vers le bas" },
};

export const MOVE_NAME: Record<Move, L> = {
  static: { en: "Still", fr: "Fixe" },
  pan: { en: "Pan", fr: "Panoramique" },
  tilt: { en: "Tilt", fr: "Panoramique vertical" },
  push: { en: "Push in", fr: "Travelling avant" },
  pull: { en: "Pull out", fr: "Travelling arrière" },
  follow: { en: "Follow", fr: "Suivi" },
  orbit: { en: "Orbit", fr: "Tour autour" },
  handheld: { en: "Handheld", fr: "Caméra à la main" },
};
export const MOVE_HOW: Record<Move, L> = {
  static: { en: "keep the phone still, rest it on something", fr: "gardez le téléphone immobile, posez-le" },
  pan: { en: "turn slowly from one side to the other", fr: "tournez lentement d'un côté à l'autre" },
  tilt: { en: "tilt slowly from bottom to top", fr: "inclinez lentement du bas vers le haut" },
  push: { en: "walk slowly toward it while filming", fr: "avancez lentement vers le sujet en filmant" },
  pull: { en: "step slowly back while filming", fr: "reculez lentement en filmant" },
  follow: { en: "walk with them, same speed, same distance", fr: "marchez avec la personne, même vitesse, même distance" },
  orbit: { en: "circle slowly around it, the subject in the middle", fr: "tournez lentement autour, le sujet au centre" },
  handheld: { en: "hold it in your hand, elbows in", fr: "à la main, les coudes contre le corps" },
};

export const FOCUS_NAME: Record<Focus, L> = {
  person: { en: "Person", fr: "Personne" },
  hands: { en: "Hands", fr: "Mains" },
  object: { en: "Detail", fr: "Détail" },
  place: { en: "Place", fr: "Lieu" },
};

// ---------------------------------------------------------------- the words of a script

// Whole words only, accents included: \b stops at accented letters.
const words = (alternatives: string) => new RegExp(`(?<!\\p{L})(?:${alternatives})(?!\\p{L})`, "iu");

const SIZE_WORDS: [Size, RegExp][] = [
  ["ecu", words("extreme close[- ]?up|extreme closeup|ecu|macro|très gros plan|tres gros plan|insert serré")],
  ["ews", words("establishing|extreme wide|plan d'ensemble|plan d’ensemble|plan général|plan general|vue d'ensemble|vue d’ensemble|aerial|drone")],
  ["mcu", words("medium close[- ]?up|medium closeup|mcu|chest up|plan rapproché|plan rapproche|plan poitrine|buste|from the chest")],
  ["mws", words("medium wide|medium-wide|medium long|cowboy|american shot|plan américain|plan americain|knees up|genoux|mi-cuisse")],
  ["ms", words("medium shot|mid shot|waist up|plan taille|plan moyen|mi-corps|from the waist|medium")],
  ["ws", words("wide shot|full shot|full body|full-body|head to toe|plan en pied|en pied|de la tête aux pieds|plan large|wide")],
  ["cu", words("close[- ]?up|closeup|close shot|tight|detail|details|insert|gros plan|serré|serrée|détail|détails|close")],
];

const ANGLE_WORDS: [Angle, RegExp][] = [
  ["top", words("top[- ]down|top shot|overhead|bird'?s[- ]eye|bird’s[- ]eye|flat ?lay|vue de dessus|vu de dessus|vue du dessus|plongée totale|plongee totale|à la verticale|au-dessus de la table")],
  ["low", words("low angle|low-angle|from below|worm'?s[- ]eye|contre[- ]plongée|contre[- ]plongee|au ras du sol|depuis le sol|from the floor|from the ground")],
  ["high", words("high angle|high-angle|from above|plongée|plongee|en surplomb|vue d'en haut|vue d’en haut")],
  ["eye", words("eye level|eye-level|hauteur des yeux|hauteur d'yeux|hauteur d’yeux")],
];

const MOVE_WORDS: [Move, RegExp][] = [
  ["orbit", words("orbit|orbiting|arc shot|circles? around|tourne autour|tour autour|autour du sujet|travelling circulaire")],
  ["push", words("push[- ]in|pushes in|dolly[- ]in|move in|moves in|creeps? in|slowly toward|travelling avant|zoom avant|zoom in|on s'approche|on s’approche|s'approche lentement|s’approche lentement")],
  ["pull", words("pull[- ]out|pull[- ]back|pulls back|dolly[- ]out|move out|travelling arrière|travelling arriere|zoom arrière|zoom arriere|zoom out|on recule|reveal|révèle|revele")],
  ["follow", words("follow|follows|following|tracking|track shot|tracking shot|walk(?:s|ing)? with|suivi|on suit|il suit|elle suit|travelling latéral|travelling lateral")],
  ["tilt", words("tilt up|tilt down|tilts up|tilts down|tilt|panoramique vertical|de bas en haut|de haut en bas")],
  ["pan", words("pan|pans|panning|panoramique")],
  ["handheld", words("handheld|hand-held|à l'épaule|à l’épaule|à main levée|caméra à la main|camera in hand|gimbal|stabilisateur|steadicam")],
  ["static", words("static|locked off|locked-off|tripod|trépied|trepied|still shot|plan fixe|fixe|posé|posée")],
];

const HANDS = words("hand|hands|fingers|mains|la main|sa main|une main|doigts");
const PERSON = words("she|he|they|person|people|client|clients|customer|customers|owner|team|staff|smiles?|walks?|talks?|looks at|says|elle|il|ils|elles|personne|cliente?s?|propriétaire|équipe|sourit|marche|parle|regarde|selfie|face caméra|face camera|to camera|talking head|interview");
const PLACE = words("storefront|shopfront|exterior|façade|facade|vitrine|devanture|enseigne|street|rue|building|bâtiment|interior|intérieur|the room|la salle|the shop|la boutique|le salon|the salon|the space|l'espace|le local|ambiance|décor|skyline|parking");
const OBJECT = words("product|products|produit|produits|object|objet|plate|assiette|bottle|bouteille|logo|sign|packaging|box|boîte|jar|pot|tube|flacon|crème|cream|serum|sérum|cake|gâteau|bûche|croissant|croissants|coffee|café|cup|tasse|dish|flour|farine|sugar|sucre|dough|pâte|bread|pain|steam|vapeur|tray|trays|plaque|plateau|food|nourriture|meat|viande|sauce|milk|lait|chocolate|chocolat|butter|beurre|oil|huile|ingredients|ingrédients|pastry|pastries|dessert|drink|boisson|glass|verre|menu|card|carte|flowers|fleurs|candle|bougie|towel|serviette|tools|outils|machine|screen|écran");

// The object detector's names, and the words a script uses for them.
const PROP_WORDS: [string, string[], RegExp][] = [
  ["cup", ["cup", "bowl", "wine glass"], words("cup|cups|mug|mugs|coffee|café|cafés|latte|espresso|cappuccino|tasse|tasses|tea|thé")],
  ["bottle", ["bottle", "vase", "cup"], words("bottle|bottles|bouteille|bouteilles|flacon|flacons|wine|vin|beer|bière|juice|jus|shampoo|shampoing")],
  ["glass", ["wine glass", "cup"], words("wine glass|glass of|verre|verres|coupe de champagne|cocktail")],
  ["plate", ["bowl", "dining table", "pizza", "cake", "sandwich"], words("plate|plates|assiette|assiettes|bowl|bol|dish|plat|salad|salade|soup|soupe")],
  ["cake", ["cake", "donut"], words("cake|cakes|gâteau|gâteaux|gateau|bûche|buche|bûches|pastry|pastries|pâtisserie|pâtisseries|cupcake|tarte|tart|pie|dessert|desserts|croissant|croissants|viennoiserie|viennoiseries")],
  ["donut", ["donut", "cake"], words("donut|donuts|doughnut|beigne|beignes")],
  ["pizza", ["pizza"], words("pizza|pizzas")],
  ["sandwich", ["sandwich", "hot dog", "pizza"], words("sandwich|sandwichs|sandwiches|burger|burgers|wrap|bagel|poutine")],
  ["fruit", ["banana", "apple", "orange"], words("fruit|fruits|banana|banane|apple|pomme|orange|oranges")],
  ["laptop", ["laptop", "keyboard", "tv"], words("laptop|laptops|ordinateur|ordinateurs|computer|macbook|portable")],
  ["phone", ["cell phone", "remote"], words("phone|phones|smartphone|iphone|téléphone|cellulaire|cell")],
  ["screen", ["tv", "laptop"], words("tv|television|télé|télévision|monitor|écran")],
  ["book", ["book"], words("book|books|livre|livres|notebook|cahier|carnet")],
  ["flowers", ["vase", "potted plant"], words("flowers|flower|fleurs|fleur|bouquet|vase|plant|plants|plante|plantes")],
  ["scissors", ["scissors"], words("scissors|ciseaux")],
  ["dryer", ["hair drier"], words("hair ?dryer|blow[- ]?dryer|sèche-cheveux|seche-cheveux|séchoir|sechoir|brushing")],
  ["chair", ["chair", "couch"], words("chair|chairs|chaise|chaises|fauteuil|armchair|stool|tabouret")],
  ["sofa", ["couch", "chair"], words("couch|sofa|canapé|canape|divan")],
  ["bed", ["bed"], words("bed|beds|le lit|un lit|son lit|lit de soin|table de massage|massage table")],
  ["table", ["dining table"], words("table|tables|counter|comptoir|desk|bureau")],
  ["sink", ["sink"], words("sink|lavabo|évier|evier|bac à shampoing")],
  ["fridge", ["refrigerator"], words("fridge|refrigerator|frigo|réfrigérateur")],
  ["oven", ["oven", "microwave"], words("oven|ovens|fourneau|au four|du four|le four")],
  // Not "car" alone: in French it means "because".
  ["car", ["car", "truck"], words("cars|the car|a car|his car|her car|their car|my car|in the car|car door|voiture|voitures|automobile|véhicule|vehicle|suv")],
  ["bike", ["bicycle", "motorcycle"], words("bike|bicycle|vélo|velo|moto|motorcycle|scooter")],
  ["dog", ["dog"], words("dog|dogs|chien|chiens|chiot|puppy")],
  ["bag", ["handbag", "backpack", "suitcase"], words("bag|bags|handbag|purse|sac|sacs|sac à main|backpack|sac à dos|suitcase|valise|tote")],
  ["knife", ["knife", "fork", "spoon"], words("knife|couteau|fork|fourchette|spoon|cuillère|cuillere")],
  ["clock", ["clock"], words("clock|horloge|watch|montre")],
];

export const PROP_NAME: Record<string, L> = {
  cup: { en: "the cup", fr: "la tasse" },
  bottle: { en: "the bottle", fr: "la bouteille" },
  glass: { en: "the glass", fr: "le verre" },
  plate: { en: "the plate", fr: "l'assiette" },
  cake: { en: "the cake", fr: "le gâteau" },
  donut: { en: "the donut", fr: "le beigne" },
  pizza: { en: "the pizza", fr: "la pizza" },
  sandwich: { en: "the sandwich", fr: "le sandwich" },
  fruit: { en: "the fruit", fr: "le fruit" },
  laptop: { en: "the laptop", fr: "l'ordinateur" },
  phone: { en: "the phone", fr: "le téléphone" },
  screen: { en: "the screen", fr: "l'écran" },
  book: { en: "the book", fr: "le livre" },
  flowers: { en: "the flowers", fr: "les fleurs" },
  scissors: { en: "the scissors", fr: "les ciseaux" },
  dryer: { en: "the hair dryer", fr: "le séchoir" },
  chair: { en: "the chair", fr: "la chaise" },
  sofa: { en: "the sofa", fr: "le canapé" },
  bed: { en: "the bed", fr: "le lit" },
  table: { en: "the table", fr: "la table" },
  sink: { en: "the sink", fr: "le lavabo" },
  fridge: { en: "the fridge", fr: "le frigo" },
  oven: { en: "the oven", fr: "le four" },
  car: { en: "the car", fr: "la voiture" },
  bike: { en: "the bike", fr: "le vélo" },
  dog: { en: "the dog", fr: "le chien" },
  bag: { en: "the bag", fr: "le sac" },
  knife: { en: "the cutlery", fr: "les couverts" },
  clock: { en: "the clock", fr: "l'horloge" },
};

export function propsIn(text: string): Prop[] {
  return PROP_WORDS.filter(([, , re]) => re.test(text))
    .map(([id, labels]) => ({ id, labels }))
    .slice(0, 3);
}

// A prop asked for by its plain name ("cup", "tasse", "laptop"): the scriptwriter's own list.
export function propNamed(name: string): Prop | null {
  const found = PROP_WORDS.find(([id, , re]) => id === name.toLowerCase().trim() || re.test(name));
  return found ? { id: found[0], labels: found[1] } : null;
}

const firstOf = <K>(list: [K, RegExp][], text: string): K | null => list.find(([, re]) => re.test(text))?.[0] ?? null;

export const sizeIn = (text: string): Size | null => firstOf(SIZE_WORDS, text);
export const angleIn = (text: string): Angle | null => {
  // "contre-plongée" holds "plongée": the low angle is looked for before the high one.
  return firstOf(ANGLE_WORDS, text);
};
export const moveIn = (text: string): Move | null => firstOf(MOVE_WORDS, text);

// What the shot is of, from its words: someone speaking is a person; then hands, a place, a
// thing, a person acting. A shot with none of these is a detail (null with `strict`: nothing
// in the words said).
export function focusIn(text: string, speaks: boolean): Focus;
export function focusIn(text: string, speaks: boolean, strict: true): Focus | null;
export function focusIn(text: string, speaks: boolean, strict = false): Focus | null {
  if (speaks) return "person";
  // "Hand-held" and "à main levée" are about the camera, not the hands in the shot.
  const plain = text.replace(/hand[- ]held|à main levée|a main levee/giu, " ");
  if (HANDS.test(plain)) return "hands";
  const size = sizeIn(text);
  if (PLACE.test(text) && !PERSON.test(text)) return "place";
  if (PERSON.test(text)) return "person";
  if (OBJECT.test(text) || propsIn(text).length) return "object";
  if (strict) return null;
  return size === "ws" || size === "ews" ? "place" : "object";
}

// The scriptwriter's own fields (scripts written since Dec 14 2026), in its words.
const SIZE_FIELD: Record<string, Size> = {
  "extreme close-up": "ecu",
  "close-up": "cu",
  "medium close-up": "mcu",
  medium: "ms",
  "medium wide": "mws",
  wide: "ws",
  establishing: "ews",
};
const ANGLE_FIELD: Record<string, Angle> = { "eye level": "eye", high: "high", low: "low", "top-down": "top" };
const MOVE_FIELD: Record<string, Move> = { static: "static", pan: "pan", tilt: "tilt", "push in": "push", "pull out": "pull", follow: "follow", orbit: "orbit", handheld: "handheld" };
const FOCUS_FIELD: Record<string, Focus> = { person: "person", hands: "hands", object: "object", place: "place" };

export type SpecFields = { shot_size?: string; angle?: string; movement?: string; subject?: string; props?: string[] };

export function specFromFields(f: SpecFields): Partial<Spec> {
  const out: Partial<Spec> = {};
  const size = SIZE_FIELD[(f.shot_size ?? "").toLowerCase().trim()];
  if (size) out.size = size;
  const angle = ANGLE_FIELD[(f.angle ?? "").toLowerCase().trim()];
  if (angle) out.angle = angle;
  const move = MOVE_FIELD[(f.movement ?? "").toLowerCase().trim()];
  if (move) out.move = move;
  const focus = FOCUS_FIELD[(f.subject ?? "").toLowerCase().trim()];
  if (focus) out.focus = focus;
  const props = (f.props ?? []).map(propNamed).filter((p): p is Prop => !!p);
  if (props.length) out.props = props.slice(0, 3);
  return out;
}

// The default size for a shot that names none: a talking person is framed from the waist up (a
// vertical reel's usual talking head), hands and things are filled in close, a place is wide.
const DEFAULT_SIZE: Record<Focus, Size> = { person: "ms", hands: "cu", object: "cu", place: "ws" };

// The full spec of a shot: its own saved spec first, then the words of the script, then what the
// shot's older fields say (subject, framing).
// The app's own fallback words for a script's shot (in either language) say nothing about it:
// "Plan de coupe : personne ne parle." must not read as a person.
const FALLBACKS = /B-roll: no one speaks\.|Plan de coupe : personne ne parle\.|As the script describes\.|Comme le décrit le script\.|^Sc[eè]ne \d+$/gu;

export function specOf(shot: Pick<Shot, "subject" | "framing" | "setup" | "direction" | "title" | "lines"> & { spec?: Partial<Spec> }): Spec {
  const text = `${shot.setup ?? ""} ${shot.direction ?? ""} ${shot.title ?? ""}`.replace(FALLBACKS, " ");
  const speaks = !!shot.lines?.trim();
  const saved = shot.spec ?? {};
  // "body" was also what older script shots got when their words said nothing: the words decide,
  // and a person when they don't.
  const fromSubject: Focus | null = shot.subject === "hands" ? "hands" : shot.subject === "face" ? "person" : shot.subject === "body" ? (focusIn(text, false, true) ?? "person") : null;
  const focus: Focus = saved.focus ?? (speaks ? "person" : (fromSubject ?? focusIn(text, speaks)));
  const fromFraming: Size | null = shot.framing === "close" ? "cu" : shot.framing === "wide" ? "ws" : shot.framing === "medium" ? (focus === "person" ? "ms" : focus === "place" ? "ws" : "mcu") : null;
  let size: Size = saved.size ?? sizeIn(text) ?? fromFraming ?? DEFAULT_SIZE[focus];
  // A detail can't be shot head to toe: the words were about the place around it.
  if ((focus === "hands" || focus === "object") && (size === "ws" || size === "ews" || size === "mws")) size = "ms";
  if (focus === "place" && (size === "ecu" || size === "cu")) size = "ms";
  let angle: Angle = saved.angle ?? angleIn(text) ?? "eye";
  // Someone speaking isn't filmed from straight above: the words were about the details around.
  if (focus === "person" && angle === "top") angle = "high";
  return {
    size,
    angle,
    move: saved.move ?? moveIn(text) ?? "static",
    focus,
    props: saved.props ?? propsIn(`${shot.direction ?? ""} ${shot.title ?? ""} ${shot.setup ?? ""}`),
  };
}

// How many steps apart two sizes are: negative when `seen` is tighter than `asked`.
export const sizeSteps = (asked: Size, seen: Size) => SIZES.indexOf(seen) - SIZES.indexOf(asked);

export const said = (l: L, lang: Lang) => (lang === "fr" ? l.fr : l.en);
