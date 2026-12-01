import type { Role } from "@/lib/auth";
import type { Board } from "@/lib/analytics/board";
import { KIND, type AccountRow, type Period } from "@/lib/analytics/types";

// What every tab of the Analytics app is handed.
export type Ctx = {
  board: Board;
  days: Period;
  role: Role;
  // "studio" or a client's id, as the address carries it.
  scope: string;
  canManage: boolean;
  // The same screen with some of its address changed.
  link: (patch: Record<string, string | undefined>) => string;
};

export const versus = (days: number) => `vs the ${days} days before`;

// A page's name in a chart: the platform, or the page's own name when two share a platform.
export function seriesName(a: AccountRow, all: AccountRow[]) {
  return all.filter((x) => x.kind === a.kind).length > 1 ? `${KIND[a.kind].name} · ${a.name}` : KIND[a.kind].name;
}

export const TABS = [
  { key: "overview", label: "Overview" },
  { key: "content", label: "Content" },
  { key: "audience", label: "Audience" },
  { key: "website", label: "Website" },
  { key: "plan", label: "Plan" },
] as const;
export type Tab = (typeof TABS)[number]["key"];
