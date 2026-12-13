"use client";

import { WindowPage } from "@/components/desktop/window-page";
import { EmptyState, PageHeader } from "@/components/ui";
import { useT } from "@/components/i18n";

// A page that isn't there (or isn't for this person), shown in its window.
export default function NotFound() {
  const t = useT();
  return (
    <WindowPage>
      <PageHeader title={t("Not here", "Page introuvable")} />
      <EmptyState title={t("This page doesn't exist, or it isn't shared with you.", "Cette page n'existe pas, ou elle n'est pas partagée avec vous.")}>
        {t("Close this window, or open another app from the Dock.", "Fermez cette fenêtre, ou ouvrez une autre app depuis le Dock.")}
      </EmptyState>
    </WindowPage>
  );
}
