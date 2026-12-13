"use client";

import { WindowPage } from "@/components/desktop/window-page";
import { Button, PageHeader } from "@/components/ui";
import { useT } from "@/components/i18n";

// A page that failed on the server, shown in its window; the other windows keep working.
export default function ScreenError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <WindowPage>
      <PageHeader title={t("Something went wrong", "Un problème est survenu")} description={t("This page couldn't load. The other windows are fine.", "Cette page n'a pas pu se charger. Les autres fenêtres fonctionnent.")} />
      <Button variant="secondary" onClick={() => reset()}>
        {t("Try again", "Réessayer")}
      </Button>
    </WindowPage>
  );
}
