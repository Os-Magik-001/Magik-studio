"use client";

import { useMemo } from "react";
import { CircleAlert, RotateCw, Video } from "lucide-react";
import { useT } from "@/components/i18n";
import { whereAmI } from "@/lib/director/camera";

// When the camera can't open: what happened, the steps to allow it on this very device, and two
// ways on (try again from a tap, which Safari needs to ask again; or the phone's own camera app).
export function CameraHelp({ error, tries, onRetry, onCameraApp }: { error: string; tries: number; onRetry: () => void; onCameraApp?: () => void }) {
  const t = useT();
  const where = useMemo(() => whereAmI(), []);
  const blocked = error === "NotAllowedError" || error === "SecurityError";
  const safari = where === "ios" || where === "ios-app" || where === "mac-safari";
  const phone = where !== "mac-safari" && where !== "computer";

  const title = blocked
    ? safari
      ? t("Safari is blocking the camera", "Safari bloque la caméra")
      : t("The browser is blocking the camera", "Le navigateur bloque la caméra")
    : error === "NotFoundError"
      ? t("No camera found on this device", "Aucune caméra trouvée sur cet appareil")
      : error === "NotReadableError" || error === "AbortError"
        ? t("Another app is using the camera", "Une autre app utilise la caméra")
        : t("The camera couldn't start", "La caméra n'a pas pu démarrer");

  const tap = phone ? t("Tap", "Touchez") : t("Click", "Cliquez sur");
  const again = phone ? t("Come back here and tap Try again.", "Revenez ici et touchez Réessayer.") : t("Click Try again.", "Cliquez sur Réessayer.");
  const steps: string[] = blocked
    ? where === "ios"
      ? [
          t("In the address bar, tap the page menu (aA or ⋯).", "Dans la barre d'adresse, touchez le menu de la page (aA ou ⋯)."),
          t("Website Settings → Camera and Microphone: Allow.", "Réglages du site web → Caméra et Micro : Autoriser."),
          again,
        ]
      : where === "ios-app"
        ? [t("Open Settings → Apps → Safari.", "Ouvrez Réglages → Apps → Safari."), t("Camera and Microphone: Ask.", "Caméra et Micro : Demander."), again]
        : where === "ios-other"
          ? [t("Open Settings → Apps → your browser.", "Ouvrez Réglages → Apps → votre navigateur."), t("Turn Camera and Microphone on.", "Activez Caméra et Micro."), again]
          : where === "mac-safari"
            ? [t("In the menu bar: Safari → Settings for this website…", "Dans la barre des menus : Safari → Réglages pour ce site web…"), t("Camera and Microphone: Allow.", "Caméra et Micro : Autoriser."), again]
            : [
                t(`${tap} the icon at the left of the address.`, `${tap} l'icône à gauche de l'adresse.`),
                where === "android" ? t("Permissions → Camera and Microphone: Allow.", "Autorisations → Caméra et Micro : Autoriser.") : t("Camera and Microphone: Allow.", "Caméra et Micro : Autoriser."),
                again,
              ]
    : error === "NotReadableError" || error === "AbortError"
      ? [t("Close FaceTime, the Camera app, or another tab that films.", "Fermez FaceTime, l'app Appareil photo ou un autre onglet qui filme."), again]
      : [];

  // Safari can keep its "no" until the page is opened again.
  const reload = blocked && tries >= 2;
  const note =
    blocked && where === "ios"
      ? t("Not in the menu? Settings → Apps → Safari → Camera: Ask.", "Pas dans le menu ? Réglages → Apps → Safari → Caméra : Demander.")
      : reload
        ? t("Still blocked? Reload the page: Safari asks again.", "Toujours bloquée ? Rechargez la page : Safari redemande.")
        : null;

  // Over the whole camera screen under its top bar (which keeps its close button).
  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-y-auto bg-black px-5 pt-[calc(max(8px,env(safe-area-inset-top))+64px)] pb-[max(20px,env(safe-area-inset-bottom))] text-center" role="alert">
      <div className="m-auto flex w-full flex-col items-center gap-3">
        <CircleAlert size={26} className="shrink-0 text-warning" aria-hidden />
        <p className="text-[17px] font-semibold">{title}</p>
        {steps.length > 0 && (
          <ol className="flex w-full max-w-[340px] flex-col gap-2 text-left">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-2.5 rounded-[12px] bg-white/[0.08] px-3 py-2.5 text-[14px] leading-snug">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11.5px] font-bold text-black tabular-nums">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        )}
        {note && <p className="max-w-[340px] text-[12.5px] text-white/65">{note}</p>}
        <div className="mt-1 flex w-full max-w-[340px] flex-col gap-2">
          {error !== "NotFoundError" && (
            <button type="button" onClick={reload ? () => window.location.reload() : onRetry} className="flex h-12 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-black">
              <RotateCw size={16} aria-hidden /> {reload ? t("Reload the page", "Recharger la page") : t("Try again", "Réessayer")}
            </button>
          )}
          {reload && (
            <button type="button" onClick={onRetry} className="h-10 text-[13.5px] font-medium text-white/75">
              {t("Try again", "Réessayer")}
            </button>
          )}
          {onCameraApp && (
            <button type="button" onClick={onCameraApp} className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-white/12 px-4 py-2 text-[14.5px] font-semibold">
              <Video size={16} className="shrink-0" aria-hidden /> {phone ? t("Film with the phone's camera app", "Filmer avec l'appareil photo du téléphone") : t("Choose a filmed clip", "Choisir un clip filmé")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
