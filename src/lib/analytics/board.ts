import "server-only";
import type { Lang } from "@/lib/i18n";
import { advise } from "./advice";
import { indexDays, place } from "./compute";
import { lastDay, loadNumbers, loadPages, loadPillars, zoneOf } from "./data";
import { addDays } from "./time";
import type { Scope } from "./types";

// Everything a screen (or the plan's "add to calendar") needs for one client or the studio:
// the pages, about six months of their numbers, and the advice worked out from them, written in
// the person's language.
export async function loadBoard(scope: Scope, lang: Lang) {
  const { accounts, connections } = await loadPages(scope);
  const active = accounts.filter((a) => a.active);
  const zone = zoneOf(active);
  const end = lastDay(zone);
  const [numbers, pillars] = await Promise.all([loadNumbers(active, addDays(end, -186)), loadPillars(scope)]);
  const index = indexDays(numbers.days);
  // One clock for the whole scope: the plan and the "best time" charts read in the same time.
  const placed = place(numbers.posts, new Map(active.map((a) => [a.id, zone])));
  const advice = advise({ accounts: active, index, posts: placed, lists: numbers.lists, end, pillars }, lang);
  return { accounts, connections, active, zone, end, numbers, index, placed, advice };
}

export type Board = Awaited<ReturnType<typeof loadBoard>>;
