"use client";

import { useRef, useState } from "react";
import { Check, Clock } from "lucide-react";
import { WALLPAPERS, resolveWallpaper, wallpaperThumb, wallpaperUrl, type Wallpaper } from "@/lib/wallpapers";
import type { DockSize } from "@/lib/preferences";
import { cx } from "@/components/ui";
import { Choice, Switch } from "@/components/switch";
import { SettingsGroup, SettingsRow } from "@/components/settings/settings-shell";
import { applyLook, type Look } from "@/components/shell/look";
import { savePreferences } from "@/app/actions/account";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";

function preview(w: Wallpaper) {
  if (w.live) return "repeating-linear-gradient(90deg, rgb(var(--accent-rgb)/0.2) 0 2px, transparent 2px 14px), #000";
  if (w.id === "dynamic") {
    const now = resolveWallpaper("dynamic");
    const url = wallpaperThumb(now);
    return url ? `url(${url}) center/cover, url(${wallpaperUrl(now)}) center/cover, ${now.base}` : now.base;
  }
  const thumb = wallpaperThumb(w);
  return thumb ? `url(${thumb}) center/cover, url(${wallpaperUrl(w)}) center/cover, ${w.base}` : w.base;
}

// Settings > Appearance: every change shows on the desktop at once and is saved to the account.
export function AppearanceSettings({ initial }: { initial: Look }) {
  const [look, setLook] = useState<Look>(initial);
  const brand = useBrand();
  const t = useT();
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Look>({});

  const update = (patch: Look) => {
    const next = { ...look, ...patch };
    setLook(next);
    applyLook(next);
    pending.current = { ...pending.current, ...patch };
    if (saving.current) clearTimeout(saving.current);
    saving.current = setTimeout(() => {
      const p = pending.current;
      pending.current = {};
      savePreferences(p).catch(() => {});
    }, 500);
  };

  const current = look.wallpaper ?? brand.wallpaper;
  return (
    <>
      <SettingsGroup title={t("Wallpaper", "Fond d'écran")} description={t("Dynamic changes with the time of day. Matrix is live.", "Dynamique change selon l'heure. Matrix est animé.")}>
        <div role="radiogroup" aria-label={t("Wallpaper", "Fond d'écran")} className="grid grid-cols-2 gap-3 p-4 @min-[40rem]:grid-cols-3 @min-[64rem]:grid-cols-4">
          {WALLPAPERS.filter((w) => !w.brand || w.brand === brand.slug).map((w) => {
            const on = current === w.id;
            return (
              <button key={w.id} type="button" role="radio" aria-checked={on} onClick={() => update({ wallpaper: w.id })} className="group flex flex-col gap-1.5 text-left">
                <span
                  className={cx(
                    "relative block aspect-[16/10] w-full overflow-hidden rounded-[12px] transition-shadow",
                    on ? "shadow-[0_0_0_2.5px_var(--accent)]" : "shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] group-hover:shadow-[0_0_0_2px_rgba(255,255,255,0.35)]",
                  )}
                  style={{ background: preview(w) }}
                >
                  {w.id === "dynamic" && (
                    <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white">
                      <Clock size={12} aria-hidden />
                    </span>
                  )}
                  {on && (
                    <span className="absolute right-1.5 bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-ink">
                      <Check size={12} strokeWidth={3} aria-hidden />
                    </span>
                  )}
                </span>
                <span className="text-[12.5px] text-ink-2">{t(w.name)}</span>
              </button>
            );
          })}
        </div>
        <SettingsRow label={t("Dim the wallpaper", "Assombrir le fond d'écran")} hint={t("Darker behind the windows and Home's panels.", "Plus sombre derrière les fenêtres et les panneaux de l'Accueil.")}>
          <span className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={look.dim ?? 0}
              onChange={(e) => update({ dim: Number(e.target.value) })}
              aria-label={t("Dim the wallpaper", "Assombrir le fond d'écran")}
              className="w-40 accent-[var(--accent)]"
            />
            <span className="w-9 text-right text-[12.5px] text-muted tabular-nums">{t(`${look.dim ?? 0}%`, `${look.dim ?? 0} %`)}</span>
          </span>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Dock">
        <SettingsRow label={t("Size", "Taille")}>
          <Choice<DockSize>
            label={t("Dock size", "Taille du Dock")}
            value={look.dock ?? "large"}
            onChange={(dock) => update({ dock })}
            options={[
              { value: "large", label: t("Large", "Grand") },
              { value: "medium", label: t("Medium", "Moyen") },
              { value: "small", label: t("Small", "Petit") },
            ]}
          />
        </SettingsRow>
        <SettingsRow label={t("Show app names", "Afficher le nom des apps")} hint={t("The names under the Dock's icons.", "Les noms sous les icônes du Dock.")}>
          <Switch label={t("Show app names", "Afficher le nom des apps")} checked={look.labels !== false} onChange={(labels) => update({ labels })} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title={t("Windows", "Fenêtres")}>
        <SettingsRow label={t("Glass windows", "Fenêtres en verre")} hint={t("See the wallpaper through the windows. Off is faster on older computers.", "Le fond d'écran se voit à travers. Désactivé, c'est plus rapide sur les vieux ordinateurs.")}>
          <Switch label={t("Glass windows", "Fenêtres en verre")} checked={!look.solid} onChange={(glass) => update({ solid: !glass })} />
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
