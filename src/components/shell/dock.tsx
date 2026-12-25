"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { useRouter } from "next/navigation";
import { HOME, appById, windowTitle, type AppDef } from "@/lib/apps";
import { cx } from "@/components/ui";
import { AppIcon } from "@/components/shell/app-icon";
import { useDesktop } from "@/components/desktop/context";
import type { Win } from "@/components/desktop/windows";
import { useT } from "@/components/i18n";

// The Dock: Home, then the role's apps, big, with their names; a dot under each app with open
// windows, the focused one lit in gold. Minimized windows wait on the right. A right-click on
// an app lists its windows.
export function Dock({ ref }: { ref?: Ref<HTMLElement> }) {
  const d = useDesktop();
  const t = useT();
  const router = useRouter();
  const items = [HOME, ...d.apps.filter((a) => a.dock !== false)];
  const focusedApp = d.wins.find((w) => w.id === d.focused)?.appId ?? (d.focused === null ? "home" : null);
  const minimized = d.wins.filter((w) => w.minimized).slice(-6);
  const [menu, setMenu] = useState<{ app: AppDef; x: number } | null>(null);

  // The icons' size, in pixels, set on each icon itself: the size the person chose in Appearance,
  // made smaller when there are more apps and open windows than the screen is wide, so the Dock
  // never runs off it.
  const [screen, setScreen] = useState<{ width: number; choice: string } | null>(null);
  useEffect(() => {
    const read = () => setScreen({ width: window.innerWidth, choice: document.documentElement.dataset.dock ?? "large" });
    read();
    window.addEventListener("resize", read);
    window.addEventListener("magik:look", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("magik:look", read);
    };
  }, []);
  const width = screen?.width ?? 1440;
  const chosen = width < 640 ? 54 : screen?.choice === "small" ? 50 : screen?.choice === "medium" ? 62 : 74;
  const slots = items.length + minimized.length + (minimized.length ? 0.4 : 0);
  // A phone keeps its icons big enough for a thumb, and the Dock scrolls sideways instead.
  const item = Math.max(width < 640 ? 46 : 34, Math.floor(Math.min(chosen, (width - 96) / slots)));
  const size = { item, icon: Math.round(item * 0.76) };

  const openApp = (app: AppDef) => {
    if (app.id === "home") return d.showDesktop();
    const wins = d.wins.filter((w) => w.appId === app.id).sort((a, b) => b.z - a.z);
    // The app in front, with several windows: show them all (App Exposé).
    if (focusedApp === app.id && wins.filter((w) => !w.minimized).length > 1) return d.setMission(true, app.id);
    const main = wins.find((w) => !w.doc);
    if (main) d.focus(main.id);
    else d.open(app.href);
  };

  return (
    <nav ref={ref} aria-label="Dock" className="dock-wrap pointer-events-none fixed inset-x-0 bottom-[max(10px,env(safe-area-inset-bottom))] z-[8900] flex justify-center px-2 select-none sm:bottom-[max(12px,env(safe-area-inset-bottom))]">
      <ul
        className="dock pointer-events-auto flex max-w-full snap-x snap-proximity items-end overflow-x-auto overflow-y-visible overscroll-x-contain rounded-[28px] px-2 pt-2.5 pb-1.5 [scrollbar-width:none] sm:rounded-[32px] sm:px-3 sm:pt-3"
      >
        {items.map((app) => {
          const running = app.id !== "home" && d.wins.some((w) => w.appId === app.id);
          const on = app.id === focusedApp;
          return (
            <li key={app.id} className="shrink-0 snap-start">
              <button
                type="button"
                ref={(el) => d.registerDockIcon(app.id, el)}
                onClick={() => openApp(app)}
                onPointerEnter={() => app.id !== "home" && router.prefetch(app.href)}
                onContextMenu={(e) => {
                  if (app.id === "home") return;
                  e.preventDefault();
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu({ app, x: r.left + r.width / 2 });
                }}
                aria-label={app.id === "home" ? t("Home: show the desktop", "Bureau : afficher le bureau") : running ? t(`${t(app.name)}, open`, `${t(app.name)}, ouverte`) : t(app.name)}
                aria-current={on ? "page" : undefined}
                className="dock-item group relative flex flex-col items-center gap-1 rounded-[18px] pb-1 focus-visible:outline-offset-0 sm:gap-1.5"
                style={{ width: size.item }}
              >
                <span className="dock-icon relative block" style={{ width: size.icon, height: size.icon }}>
                  <AppIcon icon={app.icon} size="fill" />
                </span>
                <span className={cx("dock-label max-w-full truncate px-0.5 text-[10.5px] font-medium sm:text-[11.5px]", on ? "text-accent" : "text-white/80")}>{t(app.short ?? app.name)}</span>
                <span
                  aria-hidden
                  className={cx(
                    "absolute -bottom-1 h-[4px] w-[4px] rounded-full transition-opacity",
                    on ? "bg-accent opacity-100 shadow-[0_0_8px_2px_rgb(var(--accent-rgb)/0.55)]" : running ? "bg-white/70 opacity-100" : "opacity-0",
                  )}
                />
              </button>
            </li>
          );
        })}
        {minimized.length > 0 && (
          <>
            <li aria-hidden className="mx-1.5 mb-6 w-px shrink-0 self-end bg-white/15 sm:mx-2" style={{ height: size.icon * 0.8 }} />
            {minimized.map((w) => (
              <MinimizedTile key={w.uid} win={w} size={size} onOpen={() => d.focus(w.id)} />
            ))}
          </>
        )}
      </ul>
      {menu && <AppMenu app={menu.app} x={menu.x} onClose={() => setMenu(null)} />}
    </nav>
  );
}

// A minimized window, waiting in the Dock: its app's icon over a sliver of glass, its title.
function MinimizedTile({ win, size, onOpen }: { win: Win; size: { item: number; icon: number }; onOpen: () => void }) {
  const t = useT();
  const app = win.appId ? appById(win.appId) : null;
  const title = windowTitle(win, t);
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t(`${title}, minimized`, `${title}, réduite`)}
        title={title}
        className="dock-item group relative flex flex-col items-center gap-1 rounded-[18px] pb-1 sm:gap-1.5"
        style={{ width: size.item }}
      >
        <span className="dock-icon relative flex items-center justify-center rounded-[22%] bg-white/[0.07] p-[20%] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]" style={{ width: size.icon, height: size.icon }}>
          {app ? <AppIcon icon={app.icon} size="fill" /> : null}
        </span>
        <span className="dock-label max-w-full truncate px-0.5 text-[10.5px] font-medium text-white/60 sm:text-[11.5px]">{title}</span>
      </button>
    </li>
  );
}

// Right-click on an app: its windows, a new one, close them all.
function AppMenu({ app, x, onClose }: { app: AppDef; x: number; onClose: () => void }) {
  const d = useDesktop();
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const wins = d.wins.filter((w) => w.appId === app.id);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const item = "flex h-8 w-full items-center gap-2 rounded-[9px] px-2.5 text-left hover:bg-white/10";
  return (
    <div
      ref={root}
      role="menu"
      className="glass-pop animate-pop-in pointer-events-auto fixed bottom-[118px] w-[240px] -translate-x-1/2 rounded-[14px] p-1.5 text-[13px] text-ink"
      style={{ left: Math.max(130, Math.min(x, window.innerWidth - 130)) }}
    >
      <p className="px-2.5 pt-1 pb-1.5 text-[11.5px] font-semibold tracking-wide text-muted uppercase">{t(app.name)}</p>
      {wins.map((w) => (
        <button
          key={w.uid}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            d.focus(w.id);
          }}
          className={item}
        >
          <span className={cx("h-1.5 w-1.5 shrink-0 rounded-full", w.id === d.focused ? "bg-accent" : w.minimized ? "bg-white/25" : "bg-white/70")} />
          <span className="truncate">{windowTitle(w, t)}</span>
        </button>
      ))}
      {wins.length > 0 && <div className="mx-2 my-1 h-px bg-white/10" />}
      {wins.filter((w) => !w.minimized).length > 1 && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            d.setMission(true, app.id);
          }}
          className={item}
        >
          {t("Show all windows", "Afficher toutes les fenêtres")}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          d.open(app.href, { newWindow: wins.some((w) => !w.doc) });
        }}
        className={item}
      >
        {t("New window", "Nouvelle fenêtre")}
      </button>
      {wins.length > 0 && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            d.close(wins.map((w) => w.id));
          }}
          className={item}
        >
          {wins.length > 1 ? t(`Close all ${wins.length} windows`, `Fermer les ${wins.length} fenêtres`) : t("Close the window", "Fermer la fenêtre")}
        </button>
      )}
    </div>
  );
}
