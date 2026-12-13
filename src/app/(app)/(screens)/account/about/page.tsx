import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { BrandMark } from "@/components/brand";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsGroup, SettingsRow, SettingsShell } from "@/components/settings/settings-shell";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const product = (await getBrand()).product;
  return { title: t(`About ${product}`, `À propos de ${product}`) };
}

const SHORTCUTS: [L, L][] = [
  [l("⌘ K", "⌘ K"), l("Search apps, clients, videos and events", "Chercher des apps, des clients, des vidéos et des événements")],
  [l("F3 or Ctrl ↑", "F3 ou Ctrl ↑"), l("Mission Control: every open window", "Mission Control : toutes les fenêtres ouvertes")],
  [l("⌥ W", "⌥ W"), l("Close the window in front", "Fermer la fenêtre au premier plan")],
  [l("⌥ M", "⌥ M"), l("Minimize the window in front", "Réduire la fenêtre au premier plan")],
  [l("⌘-click a link", "⌘-clic sur un lien"), l("Open it in a new window", "L'ouvrir dans une nouvelle fenêtre")],
  [l("Double-click a title bar", "Double-clic sur une barre de titre"), l("Fill the screen, or back to its size", "Remplir l'écran, ou revenir à sa taille")],
  [l("Drag a window to an edge", "Glisser une fenêtre vers un bord"), l("Fill half the screen, or all of it at the top", "Remplir la moitié de l'écran, ou tout l'écran en haut")],
];

export default async function AboutPage() {
  const viewer = await getViewer();
  const brand = await getBrand();
  const t = await getT();
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="about" title={t(`About ${brand.product}`, `À propos de ${brand.product}`)}>
        <div className="frost flex items-center gap-5 rounded-[18px] p-6">
          <BrandMark brand={brand} className="h-auto max-h-[60px] w-auto max-w-[70px]" />
          <div>
            <p className="font-display text-[22px] font-bold tracking-[0.2em] text-ink">
              {brand.wordmark[0]} <span className="text-accent">{brand.wordmark[1]}</span>
            </p>
            <p className="text-[13px] text-muted">{t(`The workspace of ${brand.studio}: plan, script, shoot, edit, review and approve.`, `L'espace de travail de ${brand.studio} : planifier, écrire, tourner, monter, réviser et approuver.`)}</p>
          </div>
        </div>
        {brand.mascot && (
        <div className="frost flex items-center gap-5 rounded-[18px] p-6">
          <Image src="/motchi/motchi.webp" alt="Motchi" width={80} height={90} unoptimized className="h-[90px] w-auto drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)]" />
          <div>
            <p className="text-[17px] font-semibold text-ink">{t("Meet Motchi", "Voici Motchi")}</p>
            <p className="text-[13px] text-muted">{t(`The assistant of ${brand.product}, bottom right of your screen: click him and ask how anything works.`, `L'assistant de ${brand.product}, en bas à droite de votre écran : cliquez dessus et demandez-lui comment tout fonctionne.`)}</p>
          </div>
        </div>
        )}
        <SettingsGroup title={t("Keyboard shortcuts", "Raccourcis clavier")}>
          {SHORTCUTS.map(([keys, what]) => (
            <SettingsRow key={keys.en} label={t(what)}>
              <kbd className="rounded-md bg-white/10 px-2 py-0.5 font-sans text-[12.5px] text-ink-2">{t(keys)}</kbd>
            </SettingsRow>
          ))}
        </SettingsGroup>
        <SettingsGroup>
          <Link href="/help" className="block px-4 py-3 text-[13.5px] text-accent hover:bg-white/[0.04]">
            {t("Open Help", "Ouvrir l'aide")}
          </Link>
        </SettingsGroup>
      </SettingsShell>
    </WindowPage>
  );
}
