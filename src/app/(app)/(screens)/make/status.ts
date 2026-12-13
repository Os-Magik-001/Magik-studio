// Where a video made in Make a video stands, from its footage, edit jobs and versions.

import { l } from "@/lib/i18n";

type Job = { status: string; progress: string | null; created_at: string };
type Made = { versions: { number: number; created_at: string }[]; edit_jobs: Job[]; footage: { id: string }[] };

export function madeStatus(v: Made) {
  const jobs = [...v.edit_jobs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latest = [...v.versions].sort((a, b) => b.number - a.number)[0];
  const open = jobs.find((j) => j.status === "queued" || j.status === "running");
  if (open) return { label: open.status === "queued" ? l("Waiting for the engine", "En attente du moteur") : l("Making…", "En cours…"), tone: "accent", busy: true, progress: open.progress } as const;
  const failed = jobs[0]?.status === "failed" && (!latest || jobs[0].created_at > latest.created_at);
  if (failed) return { label: l("Failed", "Échec"), tone: "danger", busy: false, progress: null } as const;
  if (latest) return { label: l(`Ready · v${latest.number}`, `Prête · v${latest.number}`), tone: "success", busy: false, progress: null } as const;
  if (v.footage.length) return { label: l("Ready to make", "Prête à faire"), tone: "neutral", busy: false, progress: null } as const;
  return { label: l("Add footage", "Ajouter des images"), tone: "neutral", busy: false, progress: null } as const;
}
