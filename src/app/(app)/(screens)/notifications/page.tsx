import Link from "next/link";
import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Button, EmptyState, PageHeader, cx } from "@/components/ui";
import { markNotificationsRead } from "@/app/actions/workflow";
import { LocalDate } from "@/components/local-date";
import { notificationHref } from "@/lib/notification-links";
import { WindowPage } from "@/components/desktop/window-page";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Notifications", "Notifications") };
}

export default async function NotificationsPage() {
  const t = await getT();
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("notifications")
    .select("id, title, body, kind, read_at, created_at, video_id, client_id")
    .order("created_at", { ascending: false })
    .limit(100);
  const unread = (items ?? []).filter((n) => !n.read_at).length;

  const hrefFor = (n: { video_id: string | null; client_id: string | null; kind: string }) => notificationHref(viewer.role, n);

  return (
    <WindowPage>
      <PageHeader
        title={t("Notifications", "Notifications")}
        description={t("New versions, comments, approvals, footage and production news.", "Nouvelles versions, commentaires, approbations, images reçues et nouvelles de production.")}
        actions={
          unread > 0 ? (
            <form action={markNotificationsRead}>
              <Button type="submit" variant="secondary">
                {t("Mark all as read", "Tout marquer comme lu")}
              </Button>
            </form>
          ) : null
        }
      />
      {!items?.length ? (
        <EmptyState title={t("You're all caught up", "Vous êtes à jour")} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl frost">
          {items.map((n) => {
            const href = hrefFor(n);
            const inner = (
              <div className="flex gap-3 px-5 py-3.5">
                <span
                  className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")}
                  aria-label={n.read_at ? undefined : t("Unread", "Non lu")}
                />
                <div className="min-w-0 flex-1">
                  <div className={cx("text-sm", n.read_at ? "text-ink-2" : "font-medium text-ink")}>{n.title}</div>
                  {n.body && <div className="mt-0.5 line-clamp-2 text-[13px] text-muted">{friendlyError(n.body, t.lang)}</div>}
                </div>
                <span className="shrink-0 text-xs text-muted">
                  <LocalDate value={n.created_at} preset="short" />
                </span>
              </div>
            );
            return (
              <li key={n.id}>
                {href ? (
                  <Link href={href} className="block hover:bg-surface-2">
                    {inner}
                  </Link>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WindowPage>
  );
}
