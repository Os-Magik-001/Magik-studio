import { l, type L } from "@/lib/i18n";

// The looks a batch of clips can wear (drawn by engine/src/clips/type.ts). `auto` is the client's
// own: their fonts and colours. The pictures are in public/clips/<id>-<lang>.webp.
export const LOOKS: { id: string; name: L; line: L }[] = [
  { id: "auto", name: l("The client's", "Celui du client"), line: l("Their fonts and colours", "Ses polices et ses couleurs") },
  { id: "clean", name: l("Clean", "Net"), line: l("White box, white words", "Boîte blanche, mots blancs") },
  { id: "headline", name: l("Headline", "Manchette"), line: l("Black box, one phrase in colour", "Boîte noire, une phrase en couleur") },
  { id: "quiet", name: l("Quiet", "Sobre"), line: l("Small and calm, like a documentary", "Petit et calme, comme un documentaire") },
  { id: "magazine", name: l("Magazine", "Magazine"), line: l("Two typefaces that build a page", "Deux polices qui composent une page") },
  { id: "poster", name: l("Poster", "Affiche"), line: l("Tall capitals, key words in colour", "Grandes capitales, mots clés en couleur") },
];
export const isLook = (id: string) => LOOKS.some((x) => x.id === id);
export const lookName = (id: string) => (LOOKS.find((x) => x.id === id) ?? LOOKS[0]).name;
