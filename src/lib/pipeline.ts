// The pipeline at a glance: the phases the board groups videos in, the steps of one video's page,
// and for each video the next thing to do and who it's waiting on. Shared by the Pipeline board
// and the video page, so both always say the same thing.

import { videoStatusIndex, type ScriptStatus, type VersionStatus, type VideoStatus } from "@/lib/workflow";
import { l, type L } from "@/lib/i18n";

// Who a video is waiting on.
export type Who = "studio" | "client" | "crew" | "engine" | "done";

// `after`: the name as it follows "Waiting on", "En attente".
export const WHO: Record<Who, { label: L; after: L; tone: "accent" | "neutral" | "success" | "warning" | "danger" }> = {
  studio: { label: l("The studio", "Le studio"), after: l("the studio", "du studio"), tone: "accent" },
  client: { label: l("The client", "Le client"), after: l("the client", "du client"), tone: "neutral" },
  crew: { label: l("The videographer", "Le vidéaste"), after: l("the videographer", "du vidéaste"), tone: "neutral" },
  engine: { label: l("The edit engine", "Le moteur de montage"), after: l("the edit engine", "du moteur de montage"), tone: "warning" },
  done: { label: l("Done", "Terminé"), after: l("nobody", "de personne"), tone: "success" },
};

export const PHASES: { key: string; label: L; hint: L; statuses: VideoStatus[] }[] = [
  { key: "plan", label: l("Plan", "Préparation"), hint: l("Brief, references, script", "Brief, références, script"), statuses: ["script"] },
  { key: "shoot", label: l("Shoot", "Tournage"), hint: l("Shoot and footage", "Tournage et images"), statuses: ["shoot", "footage_in"] },
  { key: "edit", label: l("Edit", "Montage"), hint: l("The edit engine edits, the editor checks", "Le moteur monte, le monteur vérifie"), statuses: ["editing", "editor_check"] },
  { key: "review", label: l("Review", "Révision"), hint: l("The client reviews", "Le client révise"), statuses: ["client_review", "approved"] },
  { key: "done", label: l("Delivered", "Livrées"), hint: l("Finished videos", "Vidéos terminées"), statuses: ["delivered"] },
];

// Each phase's colour, for the counts and the ring of the studio's desktop: checked together, so
// they stay apart for colour-blind people too. "welcome": before the first video.
export const PHASE_COLOR: Record<string, string> = { welcome: "var(--accent)", plan: "#9887ef", shoot: "#e76624", edit: "#338ced", review: "#e24d8b", done: "#0aac23" };

export const phaseOf = (status: VideoStatus) => PHASES.find((p) => p.statuses.includes(status))!;

// What the board and the video page know about a video.
export type PipelineFacts = {
  status: VideoStatus;
  hasBrief: boolean;
  script: { status: ScriptStatus; hasBody: boolean; hasPrompt: boolean } | null;
  // The next shoot on the calendar (ISO), if any.
  nextShoot: string | null;
  footage: number;
  footageComplete: boolean;
  // The edit job in progress, or the last one when it failed.
  job: { status: "queued" | "running" | "failed"; progress: string | null } | null;
  // The newest version.
  version: { number: number; status: VersionStatus } | null;
  // The studio works with a videographer and booked shoots (brand.crew); off, it films itself.
  crew?: boolean;
};

export type NextStep = { label: L; who: Who; step: StepKey };

export function nextStep(f: PipelineFacts): NextStep {
  const v = f.version;
  switch (f.status) {
    case "script":
      if (!f.hasBrief && !f.script?.hasBody) return { label: l("Write the brief", "Écrire le brief"), who: "studio", step: "brief" };
      if (!f.script?.hasBody) return { label: l("Write the script with the scriptwriter", "Écrire le script avec le scénariste"), who: "studio", step: "script" };
      if (f.script.status === "client_review") return { label: l("Waiting for the client to approve the script", "En attente de l'approbation du script"), who: "client", step: "script" };
      if (f.script.status === "changes_requested") return { label: l("The client asked for script changes", "Le client demande des changements au script"), who: "studio", step: "script" };
      if (f.script.status === "approved")
        return f.crew === false
          ? { label: l("Script approved: film it and add the footage", "Script approuvé : filmer et ajouter les images"), who: "studio", step: "shoot" }
          : { label: l("Script approved: plan the shoot", "Script approuvé : planifier le tournage"), who: "studio", step: "shoot" };
      return { label: l("Send the script to the client", "Envoyer le script au client"), who: "studio", step: "script" };
    case "shoot":
      if (f.footage) return { label: l(`${f.footage} footage file${f.footage > 1 ? "s" : ""} in: mark the footage complete`, `${f.footage} fichier${f.footage > 1 ? "s" : ""} reçu${f.footage > 1 ? "s" : ""} : marquer les images complètes`), who: f.crew === false ? "studio" : "crew", step: "shoot" };
      if (f.crew === false) return { label: l("Film it and add the footage", "Filmer et ajouter les images"), who: "studio", step: "shoot" };
      return { label: f.nextShoot ? l("Shoot on the planned day", "Tourner le jour prévu") : l("Plan the shoot", "Planifier le tournage"), who: f.nextShoot ? "crew" : "studio", step: "shoot" };
    case "footage_in":
      return f.footageComplete ? { label: l("Launch the edit", "Lancer le montage"), who: "studio", step: "edit" } : { label: l("Footage is in: start the edit", "Images reçues : lancer le montage"), who: "studio", step: "edit" };
    case "editing":
      if (f.job?.status === "failed") return { label: l("The edit failed: retry it", "Le montage a échoué : réessayer"), who: "studio", step: "edit" };
      if (f.job?.status === "running") return { label: f.job.progress ? l(f.job.progress, f.job.progress) : l("The edit engine is editing", "Le moteur de montage travaille"), who: "engine", step: "edit" };
      if (f.job?.status === "queued") return { label: l("Waiting for the edit engine", "En attente du moteur de montage"), who: "engine", step: "edit" };
      return { label: l("Launch the edit", "Lancer le montage"), who: "studio", step: "edit" };
    case "editor_check":
      return { label: v ? l(`Check v${v.number} and send it to the client`, `Vérifier la v${v.number} et l'envoyer au client`) : l("Check the draft", "Vérifier le brouillon"), who: "studio", step: "review" };
    case "client_review":
      return { label: v ? l(`The client is reviewing v${v.number}`, `Le client révise la v${v.number}`) : l("The client is reviewing", "Le client révise"), who: "client", step: "review" };
    case "approved":
      return { label: l("Approved: deliver it", "Approuvée : la livrer"), who: "studio", step: "review" };
    case "delivered":
      return { label: l("Delivered", "Livrée"), who: "done", step: "review" };
  }
}

// ---------------------------------------------------------------- one video's page

export const STEPS = [
  { key: "brief", label: l("Brief & references", "Brief et références") },
  { key: "script", label: l("Script", "Script") },
  { key: "design", label: l("Motion design", "Animation") },
  { key: "shoot", label: l("Shoot & footage", "Tournage et images") },
  { key: "edit", label: l("Edit", "Montage") },
  { key: "sound", label: l("Sound", "Son") },
  { key: "review", label: l("Review & delivery", "Révision et livraison") },
] as const;

export type StepKey = (typeof STEPS)[number]["key"];
// optional: a step this video skips (the engine's own graphics instead of a design).
export type StepState = "done" | "current" | "todo" | "optional";

export function stepStates(f: PipelineFacts & { designed: boolean; hasDesign: boolean; hasSound: boolean; references: number }): Record<StepKey, StepState> {
  const at = videoStatusIndex(f.status);
  const now = nextStep(f).step;
  const state = (key: StepKey, done: boolean): StepState => (done ? "done" : now === key ? "current" : "todo");
  return {
    brief: state("brief", f.hasBrief || f.references > 0 || !!f.script?.hasBody),
    script: state("script", f.script?.status === "approved" || at >= videoStatusIndex("shoot")),
    design: f.designed ? (f.hasDesign ? "done" : f.script?.hasBody && at < videoStatusIndex("editor_check") ? "current" : "todo") : "optional",
    shoot: state("shoot", f.footageComplete || at >= videoStatusIndex("editing")),
    edit: state("edit", !!f.version && at >= videoStatusIndex("editor_check")),
    sound: f.hasSound ? "done" : "todo",
    review: state("review", f.status === "delivered"),
  };
}
