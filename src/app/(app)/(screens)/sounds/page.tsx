import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createPlatformClient } from "@/lib/supabase/admin";
import { driveServiceEmail } from "@/lib/drive";
import type { Database } from "@/lib/database.types";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { removeSoundLibrary, syncSoundLibrary } from "@/app/actions/sounds";
import { AddLibraryForm } from "./forms";
import { WindowPage } from "@/components/desktop/window-page";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import { l, localeOf, plural, type T } from "@/lib/i18n";
import { progressText } from "@/lib/progress";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Sound", "Son") };
}

type Library = Database["public"]["Tables"]["sound_libraries"]["Row"];

// Which of the engine's sound sets a built-in library is part of (agencies.sound_sets). Its own
// synthesized effects are in none: every studio has them.
const setOf = (name: string) => ["freepd", "incompetech", "mixkit"].find((s) => name.toLowerCase().includes(s)) ?? (/^studio picks/i.test(name) ? "studio" : null);

const STATUS = {
  queued: { label: l("Waiting for the engine", "En attente du moteur"), tone: "neutral" },
  running: { label: l("Measuring", "Analyse"), tone: "accent" },
  done: { label: l("Ready", "Prête"), tone: "success" },
  failed: { label: l("Failed", "Échec"), tone: "danger" },
} as const;

export default async function SoundsPage() {
  const t = await getT();
  await requireApp("sounds");
  const viewer = await requireRole("admin", "editor");
  const supabase = await createClient();
  const [{ data: libraries }, { data: agency }] = await Promise.all([
    supabase.from("sound_libraries").select("*").order("source").order("name"),
    createPlatformClient().from("agencies").select("sound_sets").eq("id", viewer.agencyId).maybeSingle(),
  ]);
  // The engine's built-in libraries are shared rows: a studio sees the ones it may use.
  const sets = agency?.sound_sets ?? [];
  const all = (libraries ?? []).filter((l) => {
    if (l.source !== "builtin") return true;
    const set = setOf(l.name);
    return !set || sets.includes(set);
  });
  const busy = all.some((l) => l.source === "drive" && (l.status === "queued" || l.status === "running"));

  return (
    <WindowPage>
      <PageHeader
        title={t("Sound", "Son")}
        description={t("The libraries the sound designer searches on every edit for music and sound effects.", "Les bibliothèques où le concepteur sonore cherche la musique et les effets à chaque montage.")}
      />
      {busy && <AutoRefresh seconds={8} />}
      <div className="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Libraries t={t} title={t("Music", "Musique")} items={all.filter((l) => l.kind === "music")} canRemove={viewer.role === "admin"} />
          <Libraries t={t} title={t("Sound effects", "Effets sonores")} items={all.filter((l) => l.kind === "sfx")} canRemove={viewer.role === "admin"} />
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader
              title={t("Add a Google Drive library", "Ajouter une bibliothèque Google Drive")}
              description={t("A folder of music or sound effects the studio may use. Each file is measured once.", "Un dossier de musique ou d'effets sonores que le studio peut utiliser. Chaque fichier est analysé une fois.")}
            />
            <div className="p-5">
              <AddLibraryForm driveEmail={driveServiceEmail()} />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Pixabay"
              description={t("Free for commercial use, no credit needed. Apps can't download it, so the studio picks the tracks.", "Gratuit pour un usage commercial, sans mention requise. Les apps ne peuvent pas le télécharger : le studio choisit les pistes.")}
            />
            <ol className="flex list-decimal flex-col gap-2 py-5 pr-5 pl-10 text-[13px] text-ink-2">
              <li>
                {t("On", "Sur")}{" "}
                <a href="https://pixabay.com/music/" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  {t("Pixabay music", "Pixabay Musique")}
                </a>{" "}
                ({t("or", "ou")}{" "}
                <a href="https://pixabay.com/sound-effects/" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  {t("sound effects", "effets sonores")}
                </a>
                ),{" "}
                {t(
                  "press Download on the tracks you like. Keep Pixabay's file names: the artist and title are read from them.",
                  "cliquez sur Télécharger pour les pistes qui vous plaisent. Gardez les noms de fichiers de Pixabay : l'artiste et le titre y sont lus.",
                )}
              </li>
              <li>{t("Put them in one Google Drive folder and share it with the address above.", "Placez-les dans un dossier Google Drive et partagez-le avec l'adresse ci-dessus.")}</li>
              <li>{t("Add the folder with the Pixabay button. Later, drop more tracks in and press Sync again.", "Ajoutez le dossier avec le bouton Pixabay. Plus tard, déposez d'autres pistes et cliquez sur Resynchroniser.")}</li>
            </ol>
          </Card>
        </div>
      </div>
    </WindowPage>
  );
}

function Libraries({ t, title, items, canRemove }: { t: T; title: string; items: Library[]; canRemove: boolean }) {
  const files = items.reduce((a, l) => a + l.file_count, 0);
  const n = (v: number) => v.toLocaleString(localeOf(t.lang));
  const fileCount = (v: number) => `${n(v)} ${plural(t.lang, v, l("file", "fichier"), l("files", "fichiers"))}`;
  return (
    <Card>
      <CardHeader
        title={title}
        description={items.length ? `${items.length} ${plural(t.lang, items.length, l("library", "bibliothèque"), l("libraries", "bibliothèques"))} · ${fileCount(files)}` : undefined}
      />
      {!items.length ? (
        <div className="p-5">
          <EmptyState title={t("Nothing listed yet", "Rien pour l'instant")}>{t("The edit engine lists its built-in libraries when it starts.", "Le moteur de montage liste ses bibliothèques intégrées au démarrage.")}</EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((l) => (
            <li key={l.id} className="flex flex-col gap-1 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">{l.name}</span>
                <Badge tone={l.source === "builtin" ? "neutral" : "accent"}>{l.source === "builtin" ? t("Built in", "Intégrée") : "Google Drive"}</Badge>
                {l.source === "drive" && <Badge tone={STATUS[l.status].tone}>{t(STATUS[l.status].label)}</Badge>}
                <span className="ml-auto text-[13px] text-ink-2">{fileCount(l.file_count)}</span>
              </div>
              {l.license && <p className="text-[13px] text-muted">{l.license}</p>}
              {l.progress && <p className="text-[13px] text-accent">{progressText(l.progress, t.lang)}…</p>}
              {l.error && <p className="text-[13px] text-danger">{friendlyError(l.error, t.lang)}</p>}
              {l.source === "drive" && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  {l.synced_at && <LocalDate value={l.synced_at} preset="short" prefix={t("Synced ", "Synchronisée le ")} />}
                  {(l.status === "done" || l.status === "failed") && (
                    <form action={syncSoundLibrary}>
                      <input type="hidden" name="libraryId" value={l.id} />
                      <button className="font-medium text-accent hover:underline">{t("Sync again", "Resynchroniser")}</button>
                    </form>
                  )}
                  {canRemove && (
                    <form action={removeSoundLibrary}>
                      <input type="hidden" name="libraryId" value={l.id} />
                      <button className="hover:text-danger">{t("Remove", "Retirer")}</button>
                    </form>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
