"use client";

import { useState, useTransition } from "react";
import type { Brand } from "@/lib/brand";
import { WALLPAPERS } from "@/lib/wallpapers";
import { APPS, OPTIONAL_APPS } from "@/lib/apps";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { ColorField } from "@/components/color-field";
import { SettingsGroup } from "@/components/settings/settings-shell";
import { resetBranding, saveBranding } from "@/app/actions/agency";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";

type Kind = "mark" | "horizontal" | "horizontalDark" | "icon";

const FILES: { kind: Kind; label: L; hint: L; light?: boolean }[] = [
  { kind: "mark", label: l("Mark", "Symbole"), hint: l("The small symbol in the menu bar, the sign-in page and the Home icon, on a dark background.", "Le petit symbole de la barre des menus, de la page de connexion et de l'icône Accueil, sur fond sombre.") },
  { kind: "horizontal", label: l("Logo, for dark backgrounds", "Logo, pour fonds sombres"), hint: l("The full logo in a row, shown when a client sets up their account.", "Le logo complet en ligne, affiché quand un client configure son compte.") },
  { kind: "horizontalDark", label: l("Logo, for white pages", "Logo, pour pages blanches"), hint: l("The full logo on invoices.", "Le logo complet sur les factures."), light: true },
  { kind: "icon", label: l("Browser tab icon", "Icône d'onglet"), hint: l("A square image, at least 180 pixels wide.", "Une image carrée d'au moins 180 pixels de large.") },
];

export function BrandingForm({ brand, own, customized }: { brand: Brand; own: Record<Kind, boolean>; customized: boolean }) {
  const t = useT();
  const [accent, setAccent] = useState(brand.accent.toUpperCase());
  const [first, setFirst] = useState(brand.wordmark[0]);
  const [second, setSecond] = useState(brand.wordmark[1]);
  const [removed, setRemoved] = useState<Partial<Record<Kind, boolean>>>({});
  const [confirming, setConfirming] = useState(false);
  const [resetNote, setResetNote] = useState<string | null>(null);
  const [resetting, startReset] = useTransition();
  const current: Record<Kind, string | null> = { mark: brand.logos.mark, horizontal: brand.logos.horizontal, horizontalDark: brand.logos.horizontalDark, icon: brand.icon };

  return (
    <>
      <ActionForm action={saveBranding} className="flex flex-col gap-5">
        {!brand.under && (
          <>
            <SettingsGroup title={t("Names", "Noms")}>
              <div className="grid gap-4 p-4 @min-[40rem]:grid-cols-2">
                <Field label={t("The app's name", "Nom de l'app")} hint={t("In the browser tab and wherever the app names itself.", "Dans l'onglet du navigateur et partout où l'app se nomme.")}>
                  <Input name="product" required maxLength={60} defaultValue={brand.product} />
                </Field>
                <Field label={t("The studio's name", "Nom du studio")} hint={t("On scripts, invoices and invitations.", "Sur les scripts, les factures et les invitations.")}>
                  <Input name="studio" required maxLength={60} defaultValue={brand.studio} />
                </Field>
                <Field label={t("Short name", "Nom court")} hint={t(`As in "your website with ${brand.short}".`, `Comme dans « votre site web avec ${brand.short} ».`)}>
                  <Input name="short" required maxLength={60} defaultValue={brand.short} />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-ink-2">{t("Name in the menu bar", "Nom dans la barre des menus")}</span>
                  <div className="flex gap-2">
                    <Input name="wordmarkFirst" required maxLength={24} value={first} onChange={(e) => setFirst(e.target.value.toUpperCase())} aria-label={t("First part", "Première partie")} />
                    <Input name="wordmarkSecond" maxLength={12} value={second} onChange={(e) => setSecond(e.target.value.toUpperCase())} aria-label={t("Second part, in the accent colour", "Deuxième partie, dans la couleur d'accent")} className="w-28" />
                  </div>
                  <p className="rounded-[10px] bg-black/50 px-3 py-2 font-display text-[13px] font-semibold tracking-[0.38em] text-white">
                    {first} <span style={{ color: accent }}>{second}</span>
                  </p>
                </div>
              </div>
            </SettingsGroup>

            <SettingsGroup title={t("Colour and wallpaper", "Couleur et fond d'écran")} description={t("The accent colours buttons and highlights. Each person can still pick their own wallpaper.", "L'accent colore les boutons et les surlignages. Chacun peut encore choisir son fond d'écran.")}>
              <div className="grid gap-4 p-4 @min-[40rem]:grid-cols-2">
                <div>
                  <ColorField label={t("Accent colour", "Couleur d'accent")} value={accent} onChange={setAccent} />
                  <input type="hidden" name="accent" value={accent} />
                </div>
                <Field label={t("Wallpaper before a person picks one", "Fond d'écran par défaut")}>
                  <Select name="wallpaper" defaultValue={brand.wallpaper}>
                    {WALLPAPERS.filter((w) => w.image && (!w.brand || w.brand === brand.slug)).map((w) => (
                      <option key={w.id} value={w.id}>
                        {t(w.name)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </SettingsGroup>

          </>
        )}

        <SettingsGroup title={t("Look and apps", "Style et apps")} description={t("How the desktop looks for your whole studio, and which apps it has.", "L'apparence du bureau pour tout votre studio, et ses apps.")}>
          <div className="grid gap-4 p-4">
            <Field label={t("Look", "Style")} className="max-w-[320px]">
              <Select name="look" defaultValue={brand.look}>
                <option value="glass">{t("Liquid Glass: clear glass, calm and modern", "Liquid Glass : verre clair, sobre et moderne")}</option>
                <option value="classic">{t("Classic: glass icons, full greeting", "Classique : icônes en verre, accueil complet")}</option>
                <option value="simple">{t("Simple: line icons, plain Home", "Simple : icônes au trait, accueil épuré")}</option>
              </Select>
            </Field>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ink-2">{t("Apps your studio uses", "Apps utilisées par votre studio")}</legend>
              <div className="grid gap-x-5 gap-y-2 @min-[40rem]:grid-cols-3">
                {OPTIONAL_APPS.map((id) => (
                  <label key={id} className="flex items-center gap-2 text-[13.5px] text-ink">
                    <input type="checkbox" name="app" value={id} defaultChecked={!brand.hiddenApps.includes(id)} className="h-4 w-4 accent-[var(--accent)]" />
                    {t(APPS.find((a) => a.id === id)?.name ?? { en: id, fr: id })}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">{t("An unticked app leaves the Dock for everyone. Nothing in it is deleted.", "Une app décochée quitte le Dock pour tous. Rien n'y est supprimé.")}</p>
            </fieldset>
            <label className="flex items-start gap-2.5 text-[13.5px] text-ink">
              <input type="checkbox" name="crew" defaultChecked={brand.crew} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
              <span>
                {t("A videographer and booked shoots", "Un vidéaste et des tournages planifiés")}
                <span className="block text-xs text-muted">{t("Off: you film yourselves; approved scripts go straight to their footage.", "Désactivé : vous filmez vous-mêmes; les scripts approuvés passent directement aux images.")}</span>
              </span>
            </label>
          </div>
        </SettingsGroup>

        {!brand.under && (
          <SettingsGroup title={t("Logos", "Logos")} description={t("PNG, JPG, WebP or SVG, up to 1 MB each. Without a mark, the studio's initials show instead.", "PNG, JPG, WebP ou SVG, 1 Mo maximum chacun. Sans symbole, les initiales du studio s'affichent.")}>
            {FILES.map((f) => {
              const shown = removed[f.kind] ? null : current[f.kind];
              return (
                <div key={f.kind} className="flex flex-wrap items-center gap-4 px-4 py-3.5">
                  <span className={`flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[10px] p-2 ${f.light ? "bg-white" : "bg-black/60 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"}`}>
                    {shown ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={shown} alt="" className="max-h-full max-w-full" />
                    ) : (
                      <span className={`text-[11px] ${f.light ? "text-black/40" : "text-muted"}`}>{t("None", "Aucun")}</span>
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] text-ink">{t(f.label)}</p>
                    <p className="text-[12.5px] text-muted">{t(f.hint)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        name={f.kind}
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        aria-label={t(`${f.label.en}: choose a file`, `${f.label.fr} : choisir un fichier`)}
                        className="max-w-full text-[12.5px] text-ink-2 file:mr-3 file:h-8 file:cursor-pointer file:rounded-full file:border-0 file:bg-white/[0.1] file:px-3.5 file:text-[12.5px] file:font-medium file:text-ink hover:file:bg-white/[0.16]"
                      />
                      {own[f.kind] && (
                        <label className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
                          <input type="checkbox" name={`${f.kind}Remove`} value="1" checked={!!removed[f.kind]} onChange={(e) => setRemoved((r) => ({ ...r, [f.kind]: e.target.checked }))} className="h-4 w-4 accent-[var(--accent)]" />
                          {t("Remove", "Retirer")}
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </SettingsGroup>
        )}

        <div>
          <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{t("Save branding", "Enregistrer l'image de marque")}</SubmitButton>
        </div>
      </ActionForm>

      {customized && !brand.under && (
        <SettingsGroup title={t("Start over", "Recommencer")} description={t("Puts back the names, colour and logos the studio started with.", "Remet les noms, la couleur et les logos du départ.")}>
          <div className="flex flex-wrap items-center gap-3 p-4">
            {confirming ? (
              <>
                <Button
                  variant="danger"
                  disabled={resetting}
                  onClick={() =>
                    startReset(async () => {
                      const result = await resetBranding();
                      setResetNote(result.error ?? result.message ?? null);
                      setConfirming(false);
                    })
                  }
                >
                  {resetting ? t("Resetting…", "Réinitialisation…") : t("Yes, reset the branding", "Oui, réinitialiser l'image de marque")}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  {t("Cancel", "Annuler")}
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => setConfirming(true)}>
                {t("Reset branding", "Réinitialiser l'image de marque")}
              </Button>
            )}
            {resetNote && <p className="text-[13px] text-muted">{resetNote}</p>}
          </div>
        </SettingsGroup>
      )}
    </>
  );
}
