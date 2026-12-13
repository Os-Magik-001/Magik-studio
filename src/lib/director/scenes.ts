// What the director knows how to ask for: short scenes anyone can act out alone with a phone,
// by place and by what they should read as. Each one says what to do, how to film it and how
// long to hold. A plan picks from these (src/lib/director/plan.ts).
//
// The library speaks English and French. A plan keeps the English (it is saved with the film,
// and the clips are named from it); the screens show it in the person's language with
// localPlan() / localShot() at the bottom of this file.

import type { Lang } from "../i18n.ts";
import type { Plan, Scene, Shot, Story } from "./types.ts";

export const STORIES: Story[] = [
  {
    id: "journey",
    name: "Struggle, work, win",
    line: "Where you started, what you did about it, where it got you.",
    beats: [
      { id: "struggle", name: "Struggle", mood: "low" },
      { id: "work", name: "Work", mood: "work" },
      { id: "win", name: "Win", mood: "high" },
    ],
  },
  {
    id: "care",
    name: "Problem, care, result",
    line: "What a client arrives with, how you look after them, how they leave.",
    beats: [
      { id: "problem", name: "Problem", mood: "low" },
      { id: "care", name: "Care", mood: "work" },
      { id: "result", name: "Result", mood: "high" },
    ],
  },
  {
    id: "day",
    name: "A day with you",
    line: "The slow start, the busy middle, the calm end.",
    beats: [
      { id: "morning", name: "Morning", mood: "low" },
      { id: "busy", name: "Busy", mood: "work" },
      { id: "evening", name: "Evening", mood: "high" },
    ],
  },
];

// The stories in French, by id: the name, the line, and each beat's name.
const STORIES_FR: Record<string, { name: string; line: string; beats: Record<string, string> }> = {
  journey: { name: "Difficulté, travail, victoire", line: "D'où vous partez, ce que vous avez fait, où ça vous a mené.", beats: { struggle: "Difficulté", work: "Travail", win: "Victoire" } },
  care: { name: "Problème, soin, résultat", line: "Ce qui amène le client, comment vous en prenez soin, comment il repart.", beats: { problem: "Problème", care: "Soin", result: "Résultat" } },
  day: { name: "Une journée avec vous", line: "Le début tranquille, le milieu chargé, la fin calme.", beats: { morning: "Matin", busy: "Plein régime", evening: "Soir" } },
};

// The places, in French. "On set" is where a script's shot goes when it names no place.
const PLACES_FR: Record<string, string> = {
  Kitchen: "Cuisine",
  Desk: "Bureau",
  "Living room": "Salon",
  Window: "Fenêtre",
  Mirror: "Miroir",
  Outside: "Dehors",
  Car: "Voiture",
  "Treatment room": "Salle de soins",
  Reception: "Réception",
  "On set": "Sur le plateau",
};

// A scene's words in French.
type SceneFr = { title: string; direction: string; feeling: string; tip: string; setup?: string };

type Short = Omit<Scene, "id" | "place" | "camera" | "zoom" | "setup" | "hold" | "textRoom"> & Partial<Pick<Scene, "camera" | "zoom" | "setup" | "hold" | "textRoom">> & { fr: SceneFr };

const SETUP = {
  face: "Phone upright at chest height, two steps away.",
  close: "Phone upright at eye level, one step away.",
  hands: "Phone upright, close, looking down at your hands.",
  wide: "Phone upright, leaned against something across the room.",
  shoulder: "Phone upright behind your shoulder, looking past it.",
};

const SETUP_FR = {
  face: "Téléphone à la verticale, à hauteur de poitrine, à deux pas.",
  close: "Téléphone à la verticale, à hauteur des yeux, à un pas.",
  hands: "Téléphone à la verticale, tout près, pointé vers vos mains.",
  wide: "Téléphone à la verticale, appuyé contre un objet à l'autre bout de la pièce.",
  shoulder: "Téléphone à la verticale derrière votre épaule, pointé par-dessus.",
  mirror: "Téléphone à la verticale à côté du miroir, orienté vers votre reflet.",
  dash: "Téléphone à la verticale sur le tableau de bord, côté passager. Filmez seulement stationné.",
};
const SETUP_FR_OF = new Map(Object.entries(SETUP).map(([key, en]) => [en, SETUP_FR[key as keyof typeof SETUP]]));

// Each scene's French, by the scene's id.
const SCENES_FR = new Map<string, Required<SceneFr>>();

const place = (name: string, scenes: Short[]): Scene[] =>
  scenes.map(({ fr, ...s }, i) => {
    const scene: Scene = {
      id: `${name.toLowerCase().replace(/[^a-z]+/g, "-")}-${i + 1}`,
      place: name,
      camera: s.subject === "face" ? "front" : "back",
      zoom: s.framing === "close" && s.subject !== "face" ? "2x" : "1x",
      setup: s.subject === "hands" || s.subject === "object" ? SETUP.hands : s.framing === "wide" ? SETUP.wide : s.framing === "close" ? SETUP.close : SETUP.face,
      hold: 5,
      // Text sits above the head on shots of a face that aren't close-ups.
      textRoom: s.subject === "face" && s.framing !== "close",
      ...s,
    };
    SCENES_FR.set(scene.id, { ...fr, setup: fr.setup ?? SETUP_FR_OF.get(scene.setup) ?? scene.setup });
    return scene;
  });

export const SCENES: Scene[] = [
  ...place("Kitchen", [
    { title: "Counter, head down", direction: "Rest both forearms on the counter, drop your head, and breathe out slowly.", feeling: "heavy", moods: ["low"], subject: "face", framing: "medium", tip: "One light on, the rest off.", fr: { title: "Au comptoir, tête basse", direction: "Appuyez les deux avant-bras sur le comptoir, baissez la tête et expirez lentement.", feeling: "lourd", tip: "Une seule lumière allumée, le reste éteint." } },
    { title: "Coffee, hands only", direction: "Make your coffee. Keep it slow, and keep your hands in the middle of the frame.", feeling: "focused", moods: ["work", "low"], subject: "hands", framing: "close", tip: "Get closer than feels normal.", fr: { title: "Café, les mains seulement", direction: "Préparez votre café. Allez-y lentement, les mains au centre du cadre.", feeling: "concentré", tip: "Approchez-vous plus que ce qui vous semble normal." } },
    { title: "First sip", direction: "Lean back on the counter, take a sip, and look out past the camera.", feeling: "relieved", moods: ["high"], subject: "face", framing: "medium", tip: "Look past the lens, never into it.", fr: { title: "Première gorgée", direction: "Adossez-vous au comptoir, prenez une gorgée et regardez au loin, à côté de la caméra.", feeling: "soulagé", tip: "Regardez à côté de l'objectif, jamais dedans." } },
    { title: "Glass of water", direction: "Fill a glass, drink half of it, set it down and look at it for a second.", feeling: "tired", moods: ["low"], subject: "face", framing: "medium", tip: "Stand side-on to the window.", fr: { title: "Verre d'eau", direction: "Remplissez un verre, buvez-en la moitié, posez-le et regardez-le une seconde.", feeling: "fatigué", tip: "Placez-vous de profil par rapport à la fenêtre." } },
    { title: "Wiping the counter", direction: "Wipe the counter clean in one long pass, then put the cloth away.", feeling: "reset", moods: ["work", "high"], subject: "hands", framing: "close", tip: "Follow your hand, don't lead it.", fr: { title: "Essuyer le comptoir", direction: "Essuyez le comptoir d'un long geste, puis rangez le linge.", feeling: "remise à zéro", tip: "Suivez votre main, ne la devancez pas." } },
    { title: "Planning at the counter", direction: "Stand at the counter with a notebook. Think for a moment, then write.", feeling: "figuring it out", moods: ["work"], subject: "face", framing: "medium", tip: "Angle your body, not square to the phone.", fr: { title: "Planifier au comptoir", direction: "Debout au comptoir avec un carnet, réfléchissez un instant, puis écrivez.", feeling: "en réflexion", tip: "Tournez-vous un peu, pas de face au téléphone." } },
  ]),
  ...place("Desk", [
    { title: "Stuck at the screen", direction: "Sit at the laptop, rub your eyes with both hands, then stare at the screen.", feeling: "stuck", moods: ["low"], subject: "face", framing: "medium", tip: "Dim the room. Let the screen light your face.", setup: "Phone upright beside the laptop, looking at you.", fr: { title: "Bloqué devant l'écran", direction: "Assis devant l'ordinateur, frottez-vous les yeux avec les deux mains, puis fixez l'écran.", feeling: "bloqué", tip: "Tamisez la pièce. Laissez l'écran éclairer votre visage.", setup: "Téléphone à la verticale à côté de l'ordinateur, pointé vers vous." } },
    { title: "Notebook, over the shoulder", direction: "Write a few lines in a notebook. Keep the pen and your hand in the frame.", feeling: "locked in", moods: ["work"], subject: "hands", framing: "close", tip: "One light, from the side.", setup: SETUP.shoulder, fr: { title: "Carnet, par-dessus l'épaule", direction: "Écrivez quelques lignes dans un carnet. Gardez le stylo et votre main dans le cadre.", feeling: "à fond", tip: "Une seule lumière, de côté." } },
    { title: "Typing, close", direction: "Type steadily for the whole shot. Don't look up.", feeling: "working", moods: ["work"], subject: "hands", framing: "close", tip: "Shoot from the side, level with the keys.", fr: { title: "Taper, de près", direction: "Tapez sans arrêt pendant tout le plan. Ne levez pas les yeux.", feeling: "au travail", tip: "Filmez de côté, à la hauteur des touches." } },
    { title: "Laptop closed", direction: "Close the laptop, lean back in the chair, and let out a breath.", feeling: "proud", moods: ["high"], subject: "face", framing: "medium", tip: "Start wider so the lean has room.", setup: "Phone upright across the desk, looking at you.", fr: { title: "Ordinateur fermé", direction: "Fermez l'ordinateur, appuyez-vous au dossier et expirez.", feeling: "fier", tip: "Cadrez plus large pour laisser de la place au mouvement.", setup: "Téléphone à la verticale de l'autre côté du bureau, pointé vers vous." } },
    { title: "Crossing it off", direction: "Cross the last line off a list, then put the pen down.", feeling: "done", moods: ["high", "work"], subject: "hands", framing: "close", tip: "Hold still for a second after the pen lands.", fr: { title: "Rayer la dernière tâche", direction: "Rayez la dernière ligne d'une liste, puis posez le stylo.", feeling: "terminé", tip: "Restez immobile une seconde après avoir posé le stylo." } },
    { title: "Head in hand", direction: "Elbow on the desk, head in your hand, scrolling with the other.", feeling: "drained", moods: ["low"], subject: "face", framing: "medium", tip: "Keep your eyes down.", fr: { title: "La tête dans la main", direction: "Le coude sur le bureau, la tête dans une main, faites défiler avec l'autre.", feeling: "épuisé", tip: "Gardez les yeux baissés." } },
    { title: "On a call", direction: "Take a call at the desk. Listen, nod, and write one thing down.", feeling: "in it", moods: ["work"], subject: "face", framing: "medium", tip: "Look at the notes, not at the phone filming.", fr: { title: "Au téléphone", direction: "Prenez un appel au bureau. Écoutez, hochez la tête et notez une chose.", feeling: "dans l'action", tip: "Regardez vos notes, pas le téléphone qui filme." } },
  ]),
  ...place("Living room", [
    { title: "Couch, lit by the phone", direction: "Sit back on the couch and scroll. The phone is the only light.", feeling: "restless", moods: ["low"], subject: "face", framing: "medium", tip: "Lights off. Let the screen do it.", fr: { title: "Sofa, éclairé par le téléphone", direction: "Calé dans le sofa, faites défiler votre téléphone. C'est la seule lumière.", feeling: "agité", tip: "Lumières éteintes. L'écran suffit." } },
    { title: "Couch, laptop on your knees", direction: "Laptop on your knees. Type, stop to think, keep going.", feeling: "working", moods: ["work"], subject: "body", framing: "wide", tip: "Sit forward, not slouched.", fr: { title: "Sofa, ordinateur sur les genoux", direction: "L'ordinateur sur les genoux, tapez, arrêtez-vous pour réfléchir, continuez.", feeling: "au travail", tip: "Asseyez-vous vers l'avant, sans vous affaler." } },
    { title: "Putting the phone down", direction: "Put the phone face down on the table and sit back.", feeling: "calm", moods: ["high"], subject: "hands", framing: "close", tip: "Let the phone land, then hold.", fr: { title: "Poser le téléphone", direction: "Posez le téléphone face contre la table et calez-vous dans le sofa.", feeling: "calme", tip: "Laissez le téléphone se poser, puis restez immobile." } },
    { title: "Walking in", direction: "Walk into the room, drop your bag, and sit down hard.", feeling: "worn out", moods: ["low"], subject: "body", framing: "wide", tip: "Film from the far corner, low.", fr: { title: "Entrer dans la pièce", direction: "Entrez dans la pièce, laissez tomber votre sac et asseyez-vous lourdement.", feeling: "à bout", tip: "Filmez depuis le coin opposé, en position basse." } },
    { title: "Feet up", direction: "Sit down, put your feet up, and close your eyes for a breath.", feeling: "at ease", moods: ["high"], subject: "body", framing: "wide", tip: "Leave space on the side you face.", fr: { title: "Les pieds sur la table", direction: "Asseyez-vous, posez les pieds sur la table et fermez les yeux le temps d'une respiration.", feeling: "détendu", tip: "Laissez de l'espace du côté où vous regardez." } },
    { title: "Reading your notes", direction: "Sit forward with your notes. Read, then underline one line.", feeling: "learning", moods: ["work"], subject: "face", framing: "medium", tip: "Light from the side, at face height.", fr: { title: "Relire vos notes", direction: "Penché vers l'avant avec vos notes, lisez, puis soulignez une ligne.", feeling: "en apprentissage", tip: "Lumière de côté, à hauteur du visage." } },
  ]),
  ...place("Window", [
    { title: "Looking out", direction: "Stand at the window with your arms crossed and look outside. Don't move.", feeling: "thinking", moods: ["low", "work"], subject: "face", framing: "medium", tip: "Face the window. Never film into it.", fr: { title: "Regarder dehors", direction: "Debout à la fenêtre, les bras croisés, regardez dehors. Ne bougez pas.", feeling: "pensif", tip: "Faites face à la fenêtre. Ne filmez jamais vers elle." } },
    { title: "Curtains open", direction: "Open the curtains and let the light land on your face.", feeling: "free", moods: ["high"], subject: "face", framing: "medium", tip: "Expose for your face, not the window.", fr: { title: "Rideaux ouverts", direction: "Ouvrez les rideaux et laissez la lumière tomber sur votre visage.", feeling: "libre", tip: "Réglez l'exposition sur votre visage, pas sur la fenêtre." } },
    { title: "Cup at the window", direction: "Hold a cup in both hands at the window, and take one slow sip.", feeling: "settled", moods: ["high", "low"], subject: "face", framing: "medium", tip: "Stand side-on, light on one cheek.", fr: { title: "Une tasse à la fenêtre", direction: "À la fenêtre, tenez une tasse à deux mains et prenez une lente gorgée.", feeling: "posé", tip: "Placez-vous de profil, la lumière sur une joue." } },
    { title: "Forehead on the glass", direction: "Rest your forehead against the window and close your eyes.", feeling: "overwhelmed", moods: ["low"], subject: "face", framing: "close", tip: "Shoot from inside, along the glass.", fr: { title: "Le front contre la vitre", direction: "Appuyez le front contre la fenêtre et fermez les yeux.", feeling: "dépassé", tip: "Filmez de l'intérieur, le long de la vitre." } },
  ]),
  ...place("Mirror", [
    { title: "Hands on the sink", direction: "Both hands on the sink, look up at yourself in the mirror.", feeling: "unsure", moods: ["low"], subject: "face", framing: "medium", tip: "Film the mirror, keep the phone out of it.", setup: "Phone upright beside the mirror, angled at your reflection.", fr: { title: "Les mains sur le lavabo", direction: "Les deux mains sur le lavabo, levez les yeux vers votre reflet.", feeling: "hésitant", tip: "Filmez le miroir sans que le téléphone y apparaisse.", setup: SETUP_FR.mirror } },
    { title: "Fixing your collar", direction: "Straighten your collar in the mirror, and nod once.", feeling: "ready", moods: ["work", "high"], subject: "face", framing: "medium", tip: "One small nod, then hold.", setup: "Phone upright beside the mirror, angled at your reflection.", fr: { title: "Ajuster votre col", direction: "Ajustez votre col devant le miroir et hochez la tête une fois.", feeling: "prêt", tip: "Un petit hochement, puis restez immobile.", setup: SETUP_FR.mirror } },
    { title: "Water on your face", direction: "Splash water on your face, then look up.", feeling: "waking up", moods: ["low", "work"], subject: "face", framing: "close", tip: "Keep the light in front of you.", fr: { title: "De l'eau sur le visage", direction: "Aspergez-vous le visage d'eau, puis levez les yeux.", feeling: "au réveil", tip: "Gardez la lumière devant vous." } },
    { title: "A real smile", direction: "Look at yourself and let a small smile come. Don't force it.", feeling: "proud", moods: ["high"], subject: "face", framing: "close", tip: "Think of something that went well.", fr: { title: "Un vrai sourire", direction: "Regardez-vous et laissez venir un petit sourire. Ne le forcez pas.", feeling: "fier", tip: "Pensez à quelque chose qui s'est bien passé." } },
  ]),
  ...place("Outside", [
    { title: "Walking away", direction: "Walk away from the camera, hands in your pockets, without looking back.", feeling: "alone", moods: ["low"], subject: "body", framing: "wide", tip: "Phone low, leaned on something solid.", fr: { title: "S'éloigner", direction: "Éloignez-vous de la caméra, les mains dans les poches, sans vous retourner.", feeling: "seul", tip: "Téléphone bas, appuyé sur quelque chose de solide." } },
    { title: "Walking toward", direction: "Walk toward the camera at an easy pace and pass it on one side.", feeling: "moving", moods: ["work", "high"], subject: "body", framing: "wide", tip: "Start far. Don't look at the phone.", fr: { title: "S'approcher", direction: "Marchez vers la caméra d'un pas tranquille et passez à côté.", feeling: "en mouvement", tip: "Partez de loin. Ne regardez pas le téléphone." } },
    { title: "Stop and look up", direction: "Stop walking, look up at the sky, and breathe in.", feeling: "lighter", moods: ["high"], subject: "face", framing: "medium", tip: "Film in open shade, not in direct sun.", fr: { title: "S'arrêter et lever les yeux", direction: "Arrêtez-vous, levez les yeux vers le ciel et inspirez.", feeling: "plus léger", tip: "Filmez à l'ombre, pas en plein soleil." } },
    { title: "Keys in the door", direction: "Unlock the door and push it open.", feeling: "starting", moods: ["work", "low"], subject: "hands", framing: "close", tip: "Close on the lock, then follow the door.", fr: { title: "La clé dans la porte", direction: "Déverrouillez la porte et poussez-la.", feeling: "un départ", tip: "De près sur la serrure, puis suivez la porte." } },
  ]),
  ...place("Car", [
    { title: "Hands on the wheel", direction: "Parked. Both hands on the wheel, look straight ahead, and breathe out.", feeling: "dreading it", moods: ["low"], subject: "face", framing: "medium", tip: "Phone on the dash, side of your face.", setup: "Phone upright on the passenger side of the dash. Only film parked.", fr: { title: "Les mains sur le volant", direction: "Stationné, les deux mains sur le volant, regardez droit devant et expirez.", feeling: "appréhension", tip: "Téléphone sur le tableau de bord, votre visage de profil.", setup: SETUP_FR.dash } },
    { title: "Seatbelt on", direction: "Parked. Pull the seatbelt across and click it in.", feeling: "let's go", moods: ["work"], subject: "hands", framing: "close", tip: "Close on the buckle.", setup: "Phone upright, close on the buckle. Only film parked.", fr: { title: "Boucler la ceinture", direction: "Stationné, tirez la ceinture et bouclez-la.", feeling: "c'est parti", tip: "De près sur la boucle.", setup: "Téléphone à la verticale, de près sur la boucle. Filmez seulement stationné." } },
    { title: "Engine off", direction: "Parked. Turn the engine off, sit back, and smile to yourself.", feeling: "made it", moods: ["high"], subject: "face", framing: "medium", tip: "Let a second pass before the smile.", setup: "Phone upright on the passenger side of the dash. Only film parked.", fr: { title: "Moteur coupé", direction: "Stationné, coupez le moteur, calez-vous dans le siège et souriez pour vous-même.", feeling: "réussi", tip: "Laissez passer une seconde avant de sourire.", setup: SETUP_FR.dash } },
  ]),
  ...place("Treatment room", [
    { title: "Setting the room", direction: "Lay out what you need on the tray, one thing at a time.", feeling: "careful", moods: ["work"], subject: "hands", framing: "close", tip: "Slow hands. Neat lines.", fr: { title: "Préparer la salle", direction: "Disposez ce qu'il vous faut sur le plateau, une chose à la fois.", feeling: "minutieux", tip: "Gestes lents. Lignes nettes." } },
    { title: "Gloves on", direction: "Pull on your gloves, one hand, then the other.", feeling: "ready", moods: ["work"], subject: "hands", framing: "close", tip: "Plain background behind your hands.", fr: { title: "Enfiler les gants", direction: "Enfilez vos gants, une main, puis l'autre.", feeling: "prêt", tip: "Un fond uni derrière vos mains." } },
    { title: "Listening", direction: "Sit facing the empty chair as if someone is talking. Nod once, slowly.", feeling: "attentive", moods: ["low", "work"], subject: "face", framing: "medium", tip: "Lean in a little.", fr: { title: "À l'écoute", direction: "Assis face à la chaise vide, comme si quelqu'un vous parlait, hochez la tête une fois, lentement.", feeling: "attentif", tip: "Penchez-vous un peu vers l'avant." } },
    { title: "The room, ready", direction: "Stand in the doorway and look over the room. Switch on the main light.", feeling: "proud", moods: ["high"], subject: "body", framing: "wide", tip: "Film from the far corner, straight lines.", fr: { title: "La salle est prête", direction: "Debout dans l'embrasure de la porte, regardez la salle. Allumez la lumière principale.", feeling: "fier", tip: "Filmez depuis le coin opposé, lignes droites." } },
    { title: "After the last one", direction: "Take your gloves off, drop them, and breathe out with a smile.", feeling: "satisfied", moods: ["high"], subject: "face", framing: "medium", tip: "Finish the breath before you smile.", fr: { title: "Après le dernier client", direction: "Retirez vos gants, jetez-les et expirez en souriant.", feeling: "satisfait", tip: "Finissez d'expirer avant de sourire." } },
  ]),
  ...place("Reception", [
    { title: "Empty chairs", direction: "Stand at the desk and look over the empty waiting chairs.", feeling: "worried", moods: ["low"], subject: "face", framing: "medium", tip: "Keep the chairs soft in the background.", fr: { title: "Chaises vides", direction: "Debout au comptoir, regardez les chaises vides de la salle d'attente.", feeling: "inquiet", tip: "Gardez les chaises floues en arrière-plan." } },
    { title: "The phone rings", direction: "Pick up the phone, listen, and write something down.", feeling: "busy", moods: ["work"], subject: "hands", framing: "close", tip: "Close on the pen and the phone.", fr: { title: "Le téléphone sonne", direction: "Décrochez, écoutez et notez quelque chose.", feeling: "occupé", tip: "De près sur le stylo et le téléphone." } },
    { title: "Opening the door", direction: "Open the front door wide and step aside with a welcome.", feeling: "welcoming", moods: ["work", "high"], subject: "body", framing: "wide", tip: "Film from inside, toward the light.", fr: { title: "Ouvrir la porte", direction: "Ouvrez grand la porte d'entrée et écartez-vous pour accueillir.", feeling: "accueillant", tip: "Filmez de l'intérieur, vers la lumière." } },
    { title: "A full book", direction: "Look at the booking screen, lean back, and smile.", feeling: "relieved", moods: ["high"], subject: "face", framing: "medium", tip: "Don't show the screen. Show your face.", fr: { title: "Un horaire plein", direction: "Regardez l'écran des rendez-vous, reculez-vous et souriez.", feeling: "soulagé", tip: "Ne montrez pas l'écran. Montrez votre visage." } },
  ]),
];

// ---------------------------------------------------------------- in the person's language

export const placeName = (place: string, lang: Lang) => (lang === "fr" ? (PLACES_FR[place] ?? place) : place);

// A story as the screens show it. A script's story is named after the video: only its
// fallbacks and its two beats ("Scenes", "B-roll") are the app's words.
export function localStory(story: Story, lang: Lang): Story {
  if (lang !== "fr" || !story) return story;
  const fr = STORIES_FR[story.id];
  if (fr) return { ...story, name: fr.name, line: fr.line, beats: story.beats.map((b) => ({ ...b, name: fr.beats[b.id] ?? b.name })) };
  if (story.id !== "script") return story;
  const beats: Record<string, string> = { scene: "Scènes", broll: "Plans de coupe" };
  return {
    ...story,
    name: story.name === "The script" ? "Le script" : story.name,
    line: story.line === "The video's script, scene by scene." ? "Le script de la vidéo, scène par scène." : story.line,
    beats: story.beats.map((b) => ({ ...b, name: beats[b.id] ?? b.name })),
  };
}

// The words the app writes into a script's shot when the script leaves them out.
const SCRIPT_FR: Record<string, string> = {
  "As the script describes.": "Comme le décrit le script.",
  "B-roll: no one speaks.": "Plan de coupe : personne ne parle.",
  "Leave room for the text on screen.": "Laissez de la place pour le texte à l'écran.",
  "Keep the phone steady and upright.": "Gardez le téléphone stable et à la verticale.",
};

// A shot as the screens show it: a library scene in the person's language; a script's shot as
// the script wrote it (it is the client's words), with only the app's own fallbacks translated.
export function localShot<S extends Scene | Shot>(shot: S, lang: Lang): S {
  if (lang !== "fr") return shot;
  const fr = SCENES_FR.get(shot.id);
  if (fr) return { ...shot, ...fr, place: placeName(shot.place, lang) } as S;
  return {
    ...shot,
    place: placeName(shot.place, lang),
    title: shot.title.replace(/^Scene (\d+)$/, "Scène $1"),
    direction: shot.direction.replace(/^Film scene (\d+)\.$/, "Filmez la scène $1."),
    feeling: shot.feeling.replace(/^scene (\d+)$/, "scène $1"),
    setup: SCRIPT_FR[shot.setup] ?? shot.setup,
    tip: SCRIPT_FR[shot.tip] ?? shot.tip,
  } as S;
}

// A whole plan as the screens show it. Clip names still come from the saved plan (clipName).
export function localPlan(plan: Plan, lang: Lang): Plan {
  if (lang !== "fr") return plan;
  return { ...plan, story: localStory(plan.story, lang), places: (plan.places ?? []).map((p) => placeName(p, lang)), shots: (plan.shots ?? []).map((s) => localShot(s, lang)) };
}
