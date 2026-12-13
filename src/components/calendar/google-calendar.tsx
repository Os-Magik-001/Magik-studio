"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, RefreshCw } from "lucide-react";
import { GOOGLE_PROBLEMS, type GoogleLink, type GoogleProblem } from "@/lib/calendar";
import { localeOf } from "@/lib/i18n";
import { Button, cx } from "@/components/ui";
import { Switch } from "@/components/switch";
import { SettingsGroup, SettingsRow } from "@/components/settings/settings-shell";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { disconnectGoogle, setGoogleShown, syncGoogleNow } from "@/app/actions/calendar";

// Connecting one's own Google Calendar: the studio's events go into it, its events show here.
// Two places: Settings > Calendar (everything), and the Calendar app's sidebar (a button).

// Google's "G", as on its own sign-in buttons.
export function GoogleMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const start = (from: "calendar" | "settings") => window.location.assign(new URL(`/api/calendar/google/start?from=${from}`, window.location.origin).href);

// The outcome of a sign-in, as Google sent the person back (?google=...).
function resultLine(result: string, t: ReturnType<typeof useT>) {
  if (result === "done") return { ok: true, text: t("Google Calendar is connected.", "Google Agenda est connecté.") };
  if (result === "cancelled") return { ok: false, text: t("Nothing changed: Google was cancelled.", "Rien n'a changé : Google a été annulé.") };
  if (result === "not-ready") return { ok: false, text: t(GOOGLE_PROBLEMS.keys) };
  if (result in GOOGLE_PROBLEMS) return { ok: false, text: t(GOOGLE_PROBLEMS[result as GoogleProblem]) };
  return { ok: false, text: t("Google didn't connect. Try again.", "Google ne s'est pas connecté. Réessayez.") };
}

function when(iso: string | null, lang: "en" | "fr") {
  if (!iso) return null;
  return new Date(iso).toLocaleString(localeOf(lang), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// The Calendar app's sidebar: a button, or who is connected.
export function GoogleSidebar({ link, role, result }: { link: GoogleLink; role: string; result: string | null }) {
  const t = useT();
  const line = result ? resultLine(result, t) : null;
  if (!link.ready && role !== "admin") return null;
  return (
    <div className="flex flex-col gap-2">
      {line && <p className={cx("rounded-[10px] px-2.5 py-1.5 text-[12px]", line.ok ? "bg-[#30d158]/15 text-[#7ee2a0]" : "bg-[#ff9f0a]/15 text-[#ffc56b]")}>{line.text}</p>}
      {link.connected ? (
        <a href="/account/calendar" className="flex items-center gap-2.5 rounded-[12px] bg-white/[0.05] px-3 py-2.5 text-[12.5px] hover:bg-white/[0.08]">
          <GoogleMark size={18} />
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-ink">{t("Google Calendar", "Google Agenda")}</span>
            <span className={cx("block truncate", link.problem ? "text-[#ffc56b]" : "text-muted")}>{link.problem ? t(GOOGLE_PROBLEMS[link.problem]) : (link.email ?? t("Connected", "Connecté"))}</span>
          </span>
          {link.problem ? <AlertTriangle size={14} className="shrink-0 text-[#ffc56b]" aria-hidden /> : <Check size={14} className="shrink-0 text-[#30d158]" aria-hidden />}
        </a>
      ) : link.ready ? (
        <button type="button" onClick={() => start("calendar")} className="flex items-center gap-2.5 rounded-[12px] bg-white/[0.07] px-3 py-2.5 text-left text-[13px] font-medium text-ink hover:bg-white/[0.11]">
          <GoogleMark size={18} />
          {t("Connect Google Calendar", "Connecter Google Agenda")}
        </button>
      ) : (
        <a href="/analytics/setup?p=google" className="flex items-center gap-2.5 rounded-[12px] bg-white/[0.05] px-3 py-2.5 text-[12.5px] text-ink-2 hover:bg-white/[0.08]">
          <GoogleMark size={18} />
          <span>
            <span className="block font-medium text-ink">{t("Google Calendar", "Google Agenda")}</span>
            {t("Add the studio's Google keys first.", "Ajoutez d'abord les clés Google du studio.")}
          </span>
        </a>
      )}
    </div>
  );
}

// Settings > Calendar.
export function GoogleSettings({ link: initial, role, result }: { link: GoogleLink; role: string; result: string | null }) {
  const t = useT();
  const brand = useBrand();
  const [link, setLink] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const line = result ? resultLine(result, t) : null;

  if (!link.ready) {
    return (
      <SettingsGroup title={t("Google Calendar", "Google Agenda")}>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <GoogleMark /> {t("Not available yet", "Pas encore disponible")}
            </span>
          }
          hint={role === "admin" ? t("Add the studio's Google keys in Analytics first.", "Ajoutez d'abord les clés Google du studio dans Statistiques.") : t("Your studio hasn't turned it on yet.", "Votre studio ne l'a pas encore activé.")}
        >
          {role === "admin" && (
            <a href="/analytics/setup?p=google" className="inline-flex h-8 items-center rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
              {t("Set up", "Configurer")}
            </a>
          )}
        </SettingsRow>
      </SettingsGroup>
    );
  }

  if (!link.connected) {
    return (
      <SettingsGroup
        title={t("Google Calendar", "Google Agenda")}
        description={t(`Adds a "${brand.product}" calendar to your Google account. Nothing else is changed.`, `Ajoute un agenda « ${brand.product} » à votre compte Google. Rien d'autre n'est modifié.`)}
      >
        {line && !line.ok && <p className="px-4 pt-3 text-[12.5px] text-[#ffc56b]">{line.text}</p>}
        <div className="flex flex-col gap-3 p-4">
          <ul className="flex flex-col gap-1.5 text-[13px] text-ink-2">
            <li className="flex items-center gap-2">
              <Check size={14} className="text-[#30d158]" aria-hidden /> {t("Your shoots, posts and events in Google", "Vos tournages, publications et événements dans Google")}
            </li>
            <li className="flex items-center gap-2">
              <Check size={14} className="text-[#30d158]" aria-hidden /> {t("Your Google events here", "Vos événements Google ici")}
            </li>
          </ul>
          <Button variant="primary" className="self-start" onClick={() => start("settings")}>
            <GoogleMark /> {t("Connect Google Calendar", "Connecter Google Agenda")}
          </Button>
        </div>
      </SettingsGroup>
    );
  }

  const fixable = link.problem === "ended" || link.problem === "scopes";
  return (
    <SettingsGroup title={t("Google Calendar", "Google Agenda")}>
      {line && <p className={cx("px-4 pt-3 text-[12.5px]", line.ok ? "text-[#30d158]" : "text-[#ffc56b]")}>{line.text}</p>}
      <SettingsRow
        label={
          <span className="flex items-center gap-2">
            <GoogleMark /> {link.email ?? t("Connected", "Connecté")}
          </span>
        }
        hint={
          link.problem ? (
            <span className="text-[#ffc56b]">{t(GOOGLE_PROBLEMS[link.problem])}</span>
          ) : link.syncedAt ? (
            t(`Up to date · ${when(link.syncedAt, "en")}`, `À jour · ${when(link.syncedAt, "fr")}`)
          ) : (
            t("First update on its way…", "Première mise à jour en cours…")
          )
        }
      >
        <span className="flex flex-wrap gap-2">
          {fixable ? (
            <Button variant="primary" size="sm" onClick={() => start("settings")}>
              {t("Connect again", "Reconnecter")}
            </Button>
          ) : link.problem === "api-off" && role === "admin" ? (
            <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-full bg-accent px-3.5 text-[13px] font-semibold text-accent-ink">
              {t("Turn it on", "L'activer")}
            </a>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await syncGoogleNow();
                  setLink((l) => ({ ...l, problem: r.problem, syncedAt: r.syncedAt ?? l.syncedAt }));
                })
              }
            >
              <RefreshCw size={13} className={pending ? "animate-spin" : undefined} aria-hidden /> {t("Update now", "Mettre à jour")}
            </Button>
          )}
        </span>
      </SettingsRow>
      <SettingsRow label={t(`My Google events in ${brand.short}`, `Mes événements Google dans ${brand.short}`)}>
        <Switch
          label={t(`My Google events in ${brand.short}`, `Mes événements Google dans ${brand.short}`)}
          checked={link.showGoogle}
          onChange={(on) => {
            setLink((l) => ({ ...l, showGoogle: on }));
            setGoogleShown(on).catch(() => {});
          }}
        />
      </SettingsRow>
      <SettingsRow label={t("Disconnect", "Déconnecter")} hint={t(`Removes the "${brand.product}" calendar from Google.`, `Retire l'agenda « ${brand.product} » de Google.`)}>
        {confirming ? (
          <span className="flex gap-2">
            <Button
              variant="danger"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await disconnectGoogle();
                  setLink((l) => ({ ...l, connected: false, email: null, problem: null, syncedAt: null }));
                  setConfirming(false);
                })
              }
            >
              {t("Disconnect", "Déconnecter")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              {t("Cancel", "Annuler")}
            </Button>
          </span>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
            {t("Disconnect", "Déconnecter")}
          </Button>
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}
