import { l, type L } from "@/lib/i18n";

// The studio's agents as the app names them, everywhere: the Agents graph, the client's
// Production panel and the pipeline. `skills`: the key their skills use (engine/skills).

export type RosterKey = "strategist" | "researcher" | "planner" | "scriptwriter" | "motion" | "sound" | "engine";

export const ROSTER: Record<RosterKey, { name: L; does: L; skills: string }> = {
  strategist: {
    name: l("Brand strategist", "Stratège de marque"),
    does: l("Turns the client's answers into the niche, the charte graphique, the content pillars and the brand kit.", "Transforme les réponses du client en niche, charte graphique, piliers de contenu et identité de marque."),
    skills: "strategist",
  },
  researcher: {
    name: l("Trend researcher", "Chercheur de tendances"),
    does: l("Finds the niche's top reels on Instagram, watches them and notes what works.", "Trouve les meilleurs reels du créneau sur Instagram, les regarde et note ce qui fonctionne."),
    skills: "researcher",
  },
  planner: {
    name: l("Content planner", "Planificateur de contenu"),
    does: l("Plans the month's videos from the strategy and the research: one brief per video.", "Planifie les vidéos du mois à partir de la stratégie et de la recherche : un brief par vidéo."),
    skills: "planner",
  },
  scriptwriter: {
    name: l("Scriptwriter", "Scénariste"),
    does: l("Writes each script in numbered beats, the shoot plan and the edit prompt.", "Écrit chaque script en séquences numérotées, le plan de tournage et le prompt de montage."),
    skills: "scriptwriter",
  },
  motion: {
    name: l("Motion director", "Directeur motion"),
    does: l("Designs the graphics of every scene from the script and the brand.", "Conçoit les graphiques de chaque scène à partir du script et de la marque."),
    skills: "motion",
  },
  sound: {
    name: l("Sound designer", "Concepteur sonore"),
    does: l("Scores each cut: the music, the sound effects and the trending sound to post with.", "Habille chaque montage : la musique, les effets sonores et le son tendance pour la publication."),
    skills: "sound",
  },
  engine: {
    name: l("Edit engine", "Moteur de montage"),
    does: l("Cuts the footage, adds the captions, the motion and the color, and renders the video.", "Coupe les images, ajoute les sous-titres, l'animation et la couleur, puis exporte la vidéo."),
    skills: "editor",
  },
};
