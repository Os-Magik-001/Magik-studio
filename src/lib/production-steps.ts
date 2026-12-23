import { l, type L } from "@/lib/i18n";

// The steps of a client's production, shared by the server (@/lib/production-view) and the
// screens (components/production).

export type StepKey = "brand" | "plan" | "scripts" | "shoot" | "edit";
// current: the next thing to do; ready: can be done now too (videos move at their own pace).
export type StepState = "done" | "busy" | "current" | "ready" | "todo" | "failed";

export const STEP_NAME: Record<StepKey, L> = {
  brand: l("Brand", "Marque"),
  plan: l("Plan", "Plan"),
  scripts: l("Scripts", "Scripts"),
  shoot: l("Shoot", "Tournage"),
  edit: l("Edit", "Montage"),
};

// What the step is, as something to do: the client page's card.
export const STEP_TODO: Record<StepKey, L> = {
  brand: l("Build their brand", "Créer sa marque"),
  plan: l("Plan the month", "Planifier le mois"),
  scripts: l("Write the scripts", "Écrire les scripts"),
  shoot: l("Book the shoot", "Réserver le tournage"),
  edit: l("Edit and deliver", "Monter et livrer"),
};

export const STEP_STATE: Record<StepState, L> = {
  done: l("Done", "Terminé"),
  busy: l("Working", "En cours"),
  current: l("Next", "Suivant"),
  ready: l("Ready", "Prêt"),
  todo: l("Later", "Plus tard"),
  failed: l("Needs you", "À vous"),
};

export const isStep = (v: unknown): v is StepKey => typeof v === "string" && v in STEP_NAME;

// The most videos planned at once: a pack can hold more than a dozen.
export const MAX_PLAN = 30;

// The month being planned: this one until the 20th, then the next.
export function planMonthStart(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth() + (date.getDate() > 20 ? 1 : 0), 1);
}

// The days of a month that carry a video when `n` are spread over it (1-based).
export function spreadDays(n: number, days: number) {
  const count = Math.max(0, Math.min(n, days));
  return Array.from({ length: count }, (_, i) => Math.min(days, Math.floor(((i + 0.5) * days) / count) + 1));
}
