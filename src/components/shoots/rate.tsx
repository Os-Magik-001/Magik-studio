"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition, type CSSProperties } from "react";
import { Check, ChevronLeft, Clock, ClockAlert, ClockCheck, type LucideIcon } from "lucide-react";
import { rateShoot, type Answers } from "@/app/actions/shoot-rating";
import { useT } from "@/components/i18n";
import { LocalDate, useHydrated } from "@/components/local-date";
import { ctaClass } from "@/components/production/frame";
import { StarShape } from "@/components/shoots/stars";
import { Avatar, Textarea, cx } from "@/components/ui";
import { TONE } from "@/lib/analytics/tones";
import { ARRIVALS, ARRIVAL_LABEL, LATER, STARS, STAR_WORD, shootKey, type Arrival, type StarKey, type ToRate } from "@/lib/shoots/rating";

// After a shoot, the client is asked how it went: five small questions, one at a time, a touch
// each. "Later" brings it back the next day; an answer closes it for everyone at their company.

const ICON: Record<Arrival, LucideIcon> = { on_time: ClockCheck, late: Clock, very_late: ClockAlert };
const COLOR: Record<Arrival, string> = { on_time: TONE.green, late: TONE.orange, very_late: TONE.red };

const laterKey = (viewerId: string, shoot: ToRate) => `magik:rate-later:${viewerId}:${shootKey(shoot)}`;
const putOff = (key: string) => {
  try {
    return Date.now() - Number(localStorage.getItem(key) ?? 0) < LATER;
  } catch {
    return false;
  }
};
// Never over someone's typing, nor over the camera while they film.
const busy = () => !!document.querySelector(".director-camera") || !!document.activeElement?.matches("input, textarea, select, [contenteditable]");

export function RateShoot({ viewerId, shoots }: { viewerId: string; shoots: ToRate[] }) {
  const hydrated = useHydrated();
  const [shoot, setShoot] = useState<ToRate | null>(null);
  // One question a visit: the next shoot waits for the next time.
  const asked = useRef(false);

  useEffect(() => {
    if (!hydrated || asked.current || shoot) return;
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const waiting = shoots.filter((s) => !putOff(laterKey(viewerId, s)));
      const over = waiting.find((s) => s.endsAt <= Date.now());
      if (over && !busy()) {
        asked.current = true;
        setShoot(over);
        return;
      }
      // Under way: asked once it is over, on a page left open too.
      const next = Math.min(...waiting.map((s) => s.endsAt - Date.now()).filter((ms) => ms > 0));
      if (over) timer = setTimeout(look, 10_000);
      else if (Number.isFinite(next)) timer = setTimeout(look, Math.min(next + 1000, 2 ** 31 - 1));
    };
    // The desktop first, then the question.
    timer = setTimeout(look, 1100);
    return () => clearTimeout(timer);
  }, [hydrated, shoots, shoot, viewerId]);

  if (!shoot) return null;
  return (
    <Sheet
      shoot={shoot}
      onLater={() => {
        try {
          localStorage.setItem(laterKey(viewerId, shoot), String(Date.now()));
        } catch {}
        setShoot(null);
      }}
      onClose={() => setShoot(null)}
    />
  );
}

const STEPS = 1 + STARS.length;

function Sheet({ shoot, onLater, onClose }: { shoot: ToRate; onLater: () => void; onClose: () => void }) {
  const t = useT();
  const title = useId();
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [stars, setStars] = useState<Partial<Record<StarKey, number>>>({});
  const [comment, setComment] = useState("");
  const [thanks, setThanks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const name = shoot.name;

  // Only the question answers while it is open: the desktop behind it rests.
  useEffect(() => {
    const desktop = document.querySelector<HTMLElement>(".desktop");
    const before = document.activeElement as HTMLElement | null;
    desktop?.setAttribute("inert", "");
    box.current?.focus();
    return () => {
      desktop?.removeAttribute("inert");
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) (thanks ? onClose : onLater)();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onLater, pending, thanks]);
  useEffect(() => {
    if (!thanks) return;
    const id = setTimeout(onClose, 2600);
    return () => clearTimeout(id);
  }, [thanks, onClose]);

  // A touch answers and turns the page, after a moment to see it lit.
  const turning = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(turning.current), []);
  const turn = useCallback((from: number) => {
    clearTimeout(turning.current);
    turning.current = setTimeout(() => setStep(from + 1), 430);
  }, []);

  const send = (answers: Answers) =>
    startTransition(async () => {
      setError(null);
      const r = await rateShoot({ videographerId: shoot.videographerId, startsAt: shoot.startsAt }, answers).catch(() => ({ error: t("Couldn't send your answer. Try again.", "Impossible d'envoyer votre réponse. Réessayez.") }));
      if (r.error) setError(r.error);
      else setThanks(true);
    });
  const { attitude, direction, preparation, overall } = stars;
  const ready = arrival && attitude && direction && preparation && overall;

  const key = step > 0 ? STARS[step - 1] : null;
  const question = !key
    ? name
      ? t(`Was ${name} on time?`, `${name} était à l'heure\u00a0?`)
      : t("Was your videographer on time?", "Votre vidéaste était à l'heure\u00a0?")
    : {
        attitude: t("How was their attitude?", "Comment était son attitude\u00a0?"),
        direction: t("Did you feel at ease on camera?", "Vous étiez à l'aise à la caméra\u00a0?"),
        preparation: t("Was the shoot well prepared?", "Le tournage était bien préparé\u00a0?"),
        overall: t("And the shoot, overall?", "Et le tournage, en tout\u00a0?"),
      }[key];

  return (
    <div className="rate-veil fixed inset-0 z-[9700] flex items-center justify-center overflow-y-auto p-3">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={title} className="rate-card glass-pop outline-none">
        {thanks ? (
          <div className="rate-page flex flex-col items-center gap-5 py-10 text-center">
            <span aria-hidden className="rate-done">
              <Check size={52} strokeWidth={3} />
            </span>
            <h2 id={title} role="status" className="text-[34px] leading-none font-bold tracking-[-0.035em] text-ink">
              {t("Thank you!", "Merci\u00a0!")}
            </h2>
            <p className="text-[16px] text-ink-2">{t("The studio has it.", "Le studio l'a reçu.")}</p>
          </div>
        ) : (
          <>
            <div className="flex h-10 items-center justify-between">
              <span className="w-24">
                {step > 0 && (
                  <button type="button" disabled={pending} onClick={() => (clearTimeout(turning.current), setStep(step - 1))} aria-label={t("Back", "Retour")} className="-ml-1.5 flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-white/10 hover:text-ink">
                    <ChevronLeft size={22} aria-hidden />
                  </button>
                )}
              </span>
              <span className="flex gap-1.5" role="img" aria-label={t(`Question ${step + 1} of ${STEPS}`, `Question ${step + 1} sur ${STEPS}`)}>
                {Array.from({ length: STEPS }, (_, i) => (
                  <span key={i} className="rate-dot" data-on={i <= step ? "" : undefined} />
                ))}
              </span>
              <button type="button" disabled={pending} onClick={onLater} className="flex h-10 w-24 items-center justify-end rounded-full text-[15px] font-medium text-ink-2 hover:text-ink">
                {t("Later", "Plus tard")}
              </button>
            </div>

            <div key={step} className="rate-page flex flex-col items-center text-center">
              <span className="rate-face" aria-hidden>
                <Avatar name={name || t("Videographer", "Vidéaste")} size={84} />
              </span>
              <p className="mt-4 text-[14px] text-ink-2">
                {t("Your shoot", "Votre tournage")} · <LocalDate value={shoot.startsAt} preset="day" />
              </p>
              <h2 id={title} className="mt-1.5 min-h-[2.1em] max-w-[13em] text-[30px] leading-[1.06] font-bold tracking-[-0.035em] text-balance text-ink">
                {question}
              </h2>

              {!key ? (
                <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
                  {ARRIVALS.map((a) => {
                    const Icon = ICON[a];
                    return (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={arrival === a}
                        disabled={pending}
                        onClick={() => {
                          setArrival(a);
                          turn(0);
                        }}
                        className="rate-tile lg"
                        style={{ "--tint": COLOR[a] } as CSSProperties}
                      >
                        <span className="lg-chip h-14 w-14 rounded-full">
                          <Icon size={28} strokeWidth={2.2} aria-hidden />
                        </span>
                        {t(ARRIVAL_LABEL[a])}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <StarRow
                  value={stars[key] ?? 0}
                  disabled={pending}
                  onPick={(n) => {
                    setStars({ ...stars, [key]: n });
                    if (key !== "overall") turn(step);
                  }}
                />
              )}

              {key === "overall" && (
                <div className="mt-5 flex w-full flex-col gap-3">
                  <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={2} aria-label={t("A word for the studio (optional)", "Un mot pour le studio (facultatif)")} placeholder={t("A word for the studio (optional)", "Un mot pour le studio (facultatif)")} className="!rounded-[20px] !px-5 !py-3.5 !text-[16px]" />
                  <button type="button" disabled={!ready || pending} onClick={() => ready && send({ held: true, arrival, attitude, direction, preparation, overall, comment })} className={cx(ctaClass(), "w-full")}>
                    {pending ? t("Sending…", "Envoi…") : t("Send", "Envoyer")}
                  </button>
                </div>
              )}
              {error && (
                <p role="alert" className="mt-4 text-[14px] text-danger">
                  {error}
                </p>
              )}
              {!key && (
                <div className="mt-6 flex flex-col items-center gap-1 text-[13.5px] text-ink-2">
                  <button type="button" disabled={pending} onClick={() => send({ held: false })} className="rounded-full px-4 py-2 font-medium underline decoration-white/25 underline-offset-4 hover:text-ink">
                    {t("This shoot didn't happen", "Ce tournage n'a pas eu lieu")}
                  </button>
                  <span>{t("Only the studio's managers see your answers.", "Seuls les gestionnaires du studio voient vos réponses.")}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StarRow({ value, disabled, onPick }: { value: number; disabled: boolean; onPick: (n: number) => void }) {
  const t = useT();
  const [over, setOver] = useState(0);
  const shown = over || value;
  return (
    <div className="mt-6 flex w-full flex-col items-center gap-3">
      <div className="flex justify-center gap-1" onPointerLeave={() => setOver(0)}>
        {STAR_WORD.map((word, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-pressed={value === i + 1}
            aria-label={`${i + 1}/5 · ${t(word)}`}
            onPointerEnter={(e) => e.pointerType === "mouse" && setOver(i + 1)}
            onClick={() => {
              setOver(0);
              onPick(i + 1);
            }}
            className="rate-star"
            data-lit={i < shown ? "" : undefined}
            style={{ "--i": i } as CSSProperties}
          >
            <StarShape />
          </button>
        ))}
      </div>
      <p aria-hidden className={cx("h-6 text-[17px] font-semibold transition-opacity", shown ? "text-ink" : "opacity-0")}>
        {shown ? t(STAR_WORD[shown - 1]) : "·"}
      </p>
    </div>
  );
}
