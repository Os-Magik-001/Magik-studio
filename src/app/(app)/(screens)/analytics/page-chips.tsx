import Link from "next/link";
import { cx } from "@/components/ui";
import { chipLook } from "@/components/analytics/looks";
import { PageFace } from "@/components/analytics/page-face";
import type { AccountRow } from "@/lib/analytics/types";
import { seriesName, type Ctx } from "./view";

// One page at a time, or all of them (`all`): each with its own picture.
export function PageChips({ ctx, pages, chosen, all = true }: { ctx: Ctx; pages: AccountRow[]; chosen: string | undefined; all?: boolean }) {
  const { t } = ctx;
  return (
    <nav aria-label={t("Page", "Page")} className="flex max-w-full gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {all && (
        <Link href={ctx.link({ p: undefined })} scroll={false} aria-current={chosen ? undefined : "page"} className={chipLook(!chosen)}>
          {t("All", "Tout")}
        </Link>
      )}
      {pages.map((a) => (
        <Link key={a.id} href={ctx.link({ p: a.id })} scroll={false} aria-current={chosen === a.id ? "page" : undefined} className={cx(chipLook(chosen === a.id), "!pl-1.5")}>
          <PageFace src={ctx.faces.get(a.id) ?? null} name={a.name} kind={a.kind} size={26} />
          {a.handle ?? seriesName(a, pages, t)}
        </Link>
      ))}
    </nav>
  );
}
