import "server-only";
import type { Lang } from "@/lib/i18n";
import { advise, type Pillar } from "./advice";
import { indexDays, place } from "./compute";
import { lastDay, loadNumbers, loadPages, loadPillars, zoneOf, type Connection, type Numbers } from "./data";
import { exampleNumbers } from "./sample";
import { addDays } from "./time";
import type { AccountRow, Scope } from "./types";

// Everything a screen (or the plan's "add to calendar") needs for one client or the studio:
// the pages, about six months of their numbers, and the advice worked out from them, written in
// the person's language.
export async function loadBoard(scope: Scope, lang: Lang) {
  const { accounts, connections } = await loadPages(scope);
  const active = accounts.filter((a) => a.active);
  const from = addDays(lastDay(zoneOf(active)), -186);
  const [numbers, pillars] = await Promise.all([loadNumbers(active, from), loadPillars(scope)]);
  return lay({ accounts, connections, numbers, pillars }, lang);
}

// The same screens with made-up numbers, for whoever asked to see an example.
export const exampleBoard = (scope: Scope, name: string, lang: Lang): Board => lay({ ...exampleNumbers(scope, name, lang), connections: [], pillars: [] }, lang);

function lay({ accounts, connections, numbers, pillars }: { accounts: AccountRow[]; connections: Connection[]; numbers: Numbers; pillars: Pillar[] }, lang: Lang) {
  const active = accounts.filter((a) => a.active);
  const zone = zoneOf(active);
  const end = lastDay(zone);
  const index = indexDays(numbers.days);
  // One clock for the whole scope: the plan and the "best time" charts read in the same time.
  const placed = place(numbers.posts, new Map(active.map((a) => [a.id, zone])));
  const advice = advise({ accounts: active, index, posts: placed, lists: numbers.lists, end, pillars }, lang);
  return { accounts, connections, active, zone, end, numbers, index, placed, advice };
}

export type Board = ReturnType<typeof lay>;
