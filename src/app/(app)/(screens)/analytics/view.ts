import { CircleCheck, Lightbulb, TriangleAlert } from "lucide-react";
import type { Role } from "@/lib/auth";
import type { TipGroup } from "@/lib/analytics/advice";
import type { Board } from "@/lib/analytics/board";
import { KIND, type AccountRow, type Period } from "@/lib/analytics/types";
import { l, type T } from "@/lib/i18n";

// What every tab of the Analytics app is handed.
export type Ctx = {
  board: Board;
  days: Period;
  role: Role;
  // "studio" or a client's id, as the address carries it.
  scope: string;
  canManage: boolean;
  // Made-up numbers, for whoever asked to see an example.
  example: boolean;
  // The one page picked in Overview and Content, if any; and each page's own picture.
  page?: string;
  faces: Map<string, string>;
  // The same screen with some of its address changed.
  link: (patch: Record<string, string | undefined>) => string;
  // The person's language.
  t: T;
};

export const versus = (days: number, t: T) => t(`vs the ${days} days before`, `vs les ${days} jours d'avant`);

// A page's name in a chart: the platform, or the page's own name when two share a platform.
export function seriesName(a: AccountRow, all: AccountRow[], t: T) {
  return all.filter((x) => x.kind === a.kind).length > 1 ? `${t(KIND[a.kind].name)} · ${a.name}` : t(KIND[a.kind].name);
}

export const TABS = [
  { key: "overview", label: l("Overview", "Vue d'ensemble") },
  { key: "content", label: l("Content", "Contenu") },
  { key: "audience", label: l("Audience", "Audience") },
  { key: "website", label: l("Website", "Site web") },
  { key: "plan", label: l("Plan", "Plan") },
] as const;
export type Tab = (typeof TABS)[number]["key"];

// How each kind of tip looks: a coloured bead with its icon, and its name beside it.
export const TIP_STYLE: Record<TipGroup, { label: ReturnType<typeof l>; icon: typeof TriangleAlert; tone: "red" | "accent" | "green" }> = {
  fix: { label: l("Fix first", "À corriger"), icon: TriangleAlert, tone: "red" },
  try: { label: l("Try next", "À essayer"), icon: Lightbulb, tone: "accent" },
  keep: { label: l("Keep doing", "À garder"), icon: CircleCheck, tone: "green" },
};
