"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, LoaderCircle, Play } from "lucide-react";
import { useT } from "@/components/i18n";
import { useNow } from "@/components/use-now";
import { Badge, Button, cx } from "@/components/ui";
import { TRIAL_HOURS, type Stage } from "@/lib/trials/rules";
import { colorOf } from "@/lib/trials/words";

// The pieces the Trial reels screens share.

// While the app is open, a trial whose hour comes goes out at once instead of waiting for the timer.
export function TrialPulse() {
  const router = useRouter();
  useEffect(() => {
    const beat = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch("/api/trials/pulse", { method: "POST" }).catch(() => null);
      if (res?.ok && ((await res.json().catch(() => null)) as { due?: boolean } | null)?.due) setTimeout(() => router.refresh(), 6_000);
    };
    void beat();
    const id = setInterval(beat, 60_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}

// A file's signed link changes each time the page is read again: the one already shown is kept as
// long as it is the same file, so a video playing isn't cut and pictures don't blink. `renew` takes
// the latest, once the kept one has run out.
const fileOf = (url: string | null) => url?.split("?")[0] ?? null;
export function useKept(url: string | null): [string | null, () => void] {
  const [kept, setKept] = useState(url);
  if (fileOf(kept) !== fileOf(url)) setKept(url);
  return [fileOf(kept) === fileOf(url) ? kept : url, () => setKept(url)];
}

// A reel as it looks in a phone: its cover, else a still of its video.
export function Cover({ cover, video, className, children }: { cover: string | null; video: string | null; className?: string; children?: ReactNode }) {
  const [picture, renewPicture] = useKept(cover);
  const [still, renewStill] = useKept(video);
  return (
    <span className={cx("trial-cover", className)}>
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture} onError={renewPicture} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : still ? (
        <video src={`${still}#t=0.8`} onError={renewStill} muted playsInline preload="metadata" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Clapperboard size={22} aria-hidden className="text-white/40" />
      )}
      {children}
    </span>
  );
}

// The three days of a trial, as a ring that fills, with the hours left in it.
export function TrialRing({ postedAt, size = 64 }: { postedAt: string; size?: number }) {
  const t = useT();
  const now = useNow(60_000);
  const age = now ? (now.getTime() - Date.parse(postedAt)) / 3_600_000 : 0;
  const done = Math.max(0, Math.min(1, age / TRIAL_HOURS));
  const left = Math.max(0, Math.ceil(TRIAL_HOURS - age));
  const r = 21;
  const round = 2 * Math.PI * r;
  const words = left >= 48 ? t(`${Math.round(left / 24)} d`, `${Math.round(left / 24)} j`) : `${left} h`;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={t(`${left} hours left in the trial`, `Encore ${left} heures d'essai`)}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${Math.max(0.5, round * done)} ${round}`} />
      </svg>
      <span className="font-semibold text-ink tabular-nums" style={{ fontSize: size * 0.24 }}>
        {now ? words : ""}
      </span>
    </span>
  );
}

export function Letter({ children, size = 26 }: { children: string; size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]" style={{ width: size, height: size, fontSize: size * 0.54, background: colorOf(children) }}>
      {children}
    </span>
  );
}

export function StageBadge({ stage, shared }: { stage: Stage; shared?: boolean }) {
  const t = useT();
  if (stage === "failed") return <Badge tone="danger">{t("To fix", "À régler")}</Badge>;
  if (stage === "sending")
    return (
      <Badge tone="accent">
        <LoaderCircle size={14} className="animate-spin" aria-hidden /> {t("Going out", "Publication")}
      </Badge>
    );
  if (stage === "running") return <Badge tone="accent">{t("On trial", "En essai")}</Badge>;
  if (stage === "planned") return <Badge>{t("Planned", "Prévu")}</Badge>;
  return shared ? <Badge tone="success">{t("Shared with everyone", "Partagé à tous")}</Badge> : <Badge>{t("Over", "Terminé")}</Badge>;
}

// Signs in at Facebook with the right to post.
export function ConnectToPost({ scope, children, variant = "primary", className }: { scope: string; children: ReactNode; variant?: "primary" | "secondary"; className?: string }) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    // Back from Facebook with the browser's own button: the button works again.
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  return (
    <Button
      type="button"
      variant={variant}
      disabled={leaving}
      className={className}
      onClick={() => {
        setLeaving(true);
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        // A full navigation: the address answers by sending the browser on to Facebook.
        window.location.assign(new URL(`/api/connect/meta/start?k=publish&for=${encodeURIComponent(scope)}&tz=${encodeURIComponent(zone)}`, window.location.origin).href);
      }}
    >
      {leaving ? t("Opening…", "Ouverture…") : children}
    </Button>
  );
}

// A video that plays when pressed, big enough to judge.
export function PhoneVideo({ src, poster, className, small }: { src: string | null; poster?: string | null; className?: string; small?: boolean }) {
  const t = useT();
  const [on, setOn] = useState(false);
  const [film, renew] = useKept(src);
  return (
    <div className={cx("trial-phone", className)}>
      {film && on ? (
        <video src={film} onError={renew} poster={poster ?? undefined} controls autoPlay playsInline className="absolute inset-0 h-full w-full object-contain" />
      ) : (
        <button type="button" disabled={!src} onClick={() => setOn(true)} aria-label={t("Play", "Lire")} className="group absolute inset-0">
          <Cover cover={poster ?? null} video={src} className="absolute! inset-0 h-full w-full rounded-none!" />
          {src && (
            <span aria-hidden className={cx("absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)] backdrop-blur-md transition-transform group-hover:scale-105", small ? "h-11 w-11" : "h-14 w-14")}>
              <Play size={small ? 19 : 24} fill="currentColor" strokeWidth={0} className="ml-1" />
            </span>
          )}
        </button>
      )}
    </div>
  );
}
