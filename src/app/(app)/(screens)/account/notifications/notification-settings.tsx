"use client";

import { useState, useTransition } from "react";
import { NOTIFICATION_CATEGORIES } from "@/lib/preferences";
import { Switch } from "@/components/switch";
import { SettingsGroup, SettingsRow } from "@/components/settings/settings-shell";
import { savePreferences } from "@/app/actions/account";
import { useT } from "@/components/i18n";

// Which notifications the person gets: everything is on until they turn a kind off.
export function NotificationSettings({ initial, categories }: { initial: string[]; categories: string[] }) {
  const t = useT();
  const [muted, setMuted] = useState<string[]>(initial);
  const [, startTransition] = useTransition();
  const set = (key: string, on: boolean) => {
    const next = on ? muted.filter((m) => m !== key) : [...muted, key];
    setMuted(next);
    startTransition(async () => {
      await savePreferences({ muted: next });
    });
  };
  return (
    <SettingsGroup title={t("Notify me about", "M'aviser de")} description={t("They show in the menu bar's bell. Turned off, they aren't sent at all.", "Elles s'affichent dans la cloche de la barre des menus. Désactivées, elles ne sont pas envoyées.")}>
      {NOTIFICATION_CATEGORIES.filter((c) => categories.includes(c.key)).map((c) => (
        <SettingsRow key={c.key} label={t(c.label)} hint={t(c.hint)}>
          <Switch label={t(c.label)} checked={!muted.includes(c.key)} onChange={(on) => set(c.key, on)} />
        </SettingsRow>
      ))}
    </SettingsGroup>
  );
}
