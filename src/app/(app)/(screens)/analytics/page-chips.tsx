import Link from "next/link";
import { cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import type { AccountRow } from "@/lib/analytics/types";
import { seriesName, type Ctx } from "./view";

// One page at a time, or all of them: each with its own picture.
export function PageChips({ ctx, pages, chosen }: { ctx: Ctx; pages: AccountRow[]; chosen: string | undefined }) {
  const { t } = ctx;
  const look = (on: boolean) => cx("inline-flex h-10 items-center gap-2 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors", on ? "bg-white/[0.17] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_0.5px_rgba(255,255,255,0.18)]" : "lg-row text-ink-2 hover:bg-white/[0.09]");
  return (
    <nav aria-label={t("Page", "Page")} className="flex max-w-full gap-2 overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <Link href={ctx.link({ p: undefined })} aria-current={chosen ? undefined : "page"} className={cx(look(!chosen), "px-4")}>
        {t("All pages", "Toutes les pages")}
      </Link>
      {pages.map((a) => (
        <Link key={a.id} href={ctx.link({ p: a.id })} aria-current={chosen === a.id ? "page" : undefined} className={cx(look(chosen === a.id), "pr-4 pl-1.5")}>
          <PageFace src={ctx.faces.get(a.id) ?? null} name={a.name} kind={a.kind} size={30} />
          {a.handle ?? seriesName(a, pages, t)}
        </Link>
      ))}
    </nav>
  );
}
