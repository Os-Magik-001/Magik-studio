"use client";

import { useState, useTransition } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import type { CalendarView } from "@/lib/preferences";
import type { GoogleLink } from "@/lib/calendar";
import { GoogleSettings } from "@/components/calendar/google-calendar";
import { Button, Input } from "@/components/ui";
import { Choice } from "@/components/switch";
import { SettingsGroup, SettingsRow } from "@/components/settings/settings-shell";
import { calendarLink, savePreferences } from "@/app/actions/account";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";

// Settings > Calendar: Google Calendar (both ways), how the calendar looks, and the private link
// that puts it in Apple Calendar or Outlook.
export function CalendarSettings({ weekStart, view, google, googleResult, role }: { weekStart: 0 | 1; view: CalendarView; google: GoogleLink; googleResult: string | null; role: string }) {
  const [start, setStart] = useState<0 | 1>(weekStart);
  const brand = useBrand();
  const t = useT();
  const [shown, setShown] = useState<CalendarView>(view);
  const [link, setLink] = useState<{ https: string; webcal: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const getLink = (fresh: boolean) =>
    startTransition(async () => {
      setLink(await calendarLink(fresh));
      setCopied(false);
      setConfirming(false);
    });

  return (
    <>
      <GoogleSettings link={google} role={role} result={googleResult} />

      <SettingsGroup title={t("Calendar", "Calendrier")}>
        <SettingsRow label={t("Weeks start on", "Les semaines commencent le")}>
          <Choice<"0" | "1">
            label={t("Weeks start on", "Les semaines commencent le")}
            value={String(start) as "0" | "1"}
            onChange={(v) => {
              const n = Number(v) as 0 | 1;
              setStart(n);
              savePreferences({ weekStart: n }).catch(() => {});
            }}
            options={[
              { value: "0", label: t("Sunday", "Dimanche") },
              { value: "1", label: t("Monday", "Lundi") },
            ]}
          />
        </SettingsRow>
        <SettingsRow label={t("Opens on", "S'ouvre sur")}>
          <Choice<CalendarView>
            label={t("The calendar opens on", "Le calendrier s'ouvre sur")}
            value={shown}
            onChange={(v) => {
              setShown(v);
              savePreferences({ calendarView: v }).catch(() => {});
            }}
            options={[
              { value: "month", label: t("Month", "Mois") },
              { value: "week", label: t("Week", "Semaine") },
              { value: "day", label: t("Day", "Jour") },
              { value: "agenda", label: t("List", "Liste") },
            ]}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup
        title={t("Apple Calendar, Outlook and others", "Calendrier Apple, Outlook et autres")}
        description={t(
          `Your ${brand.short} calendar in any other calendar. Keep the link private: anyone with it can see your calendar.`,
          `Votre calendrier ${brand.short} dans tout autre calendrier. Gardez le lien privé : toute personne qui l'a peut voir votre calendrier.`,
        )}
      >
        <div className="flex flex-col gap-3 p-4">
          {!link ? (
            <Button variant="primary" className="self-start" onClick={() => getLink(false)} disabled={pending}>
              {pending ? t("Getting your link…", "Création de votre lien…") : t("Get my calendar link", "Obtenir mon lien de calendrier")}
            </Button>
          ) : (
            <>
              <div className="flex gap-2">
                <Input readOnly value={link.https} onFocus={(e) => e.currentTarget.select()} aria-label={t("Your calendar link", "Votre lien de calendrier")} className="font-mono text-[12.5px]" />
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(link.https);
                    setCopied(true);
                  }}
                >
                  {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={link.webcal} className="inline-flex h-8 items-center rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]" data-native>
                  {t("Add to Apple Calendar", "Ajouter à Calendrier Apple")}
                </a>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-[12.5px] text-muted">
                <li>{t("iPhone or Mac: tap Add to Apple Calendar.", "iPhone ou Mac : touchez Ajouter à Calendrier Apple.")}</li>
                <li>{t("Outlook: Add calendar, Subscribe from web, paste the link.", "Outlook : Ajouter un calendrier, S'abonner à partir du web, collez le lien.")}</li>
              </ol>
            </>
          )}
        </div>
        <SettingsRow label={t("Make a new link", "Créer un nouveau lien")} hint={t("The old link stops working everywhere.", "L'ancien lien cesse de fonctionner partout.")}>
          {confirming ? (
            <span className="flex gap-2">
              <Button variant="danger" size="sm" onClick={() => getLink(true)} disabled={pending}>
                <RefreshCw size={13} aria-hidden /> {t("Replace it", "Le remplacer")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                {t("Cancel", "Annuler")}
              </Button>
            </span>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
              {t("New link", "Nouveau lien")}
            </Button>
          )}
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
