"use client";

import { useEffect, useState, useTransition } from "react";
import { ArrowLeft, Check, PenTool } from "lucide-react";
import { Button, Textarea, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { askDesignTeam, keepLogo } from "@/app/actions/setup";
import type { ClientLogo } from "@/lib/logo";
import { renderLogoPng } from "./draw-logo";
import { logoFontFamily } from "./logo-fonts";
import { LogoPreview } from "./logo-preview";

// A client without a logo describes their idea and gets one logo drawn from it. When it isn't
// what they want, one button hands it to the studio's designers.
export function LogoMaker({ start, ready, onDone, onBack }: { start: ClientLogo; ready: boolean; onDone?: () => void; onBack?: () => void }) {
  const t = useT();
  const [logo, setLogo] = useState(start);
  const [idea, setIdea] = useState(start.idea);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [doing, setDoing] = useState<"keep" | "ask" | null>(null);
  const status = logo.status;

  // While it is being drawn, ask where it is.
  useEffect(() => {
    if (status !== "working") return;
    let on = true;
    const timer = setInterval(async () => {
      const next = (await fetch("/api/logo")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as ClientLogo | null;
      if (on && next) setLogo(next);
    }, 3000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [status]);

  const draw = () => {
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/logo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idea }) }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as (ClientLogo & { error?: string }) | null;
      if (!res?.ok || !body) setError(body?.error ?? t("Couldn't send your idea. Try again.", "Impossible d'envoyer votre idée. Réessayez."));
      else setLogo(body);
    });
  };
  const keep = () => {
    if (!logo.spec) return;
    const spec = logo.spec;
    setError(null);
    setDoing("keep");
    startTransition(async () => {
      try {
        const data = new FormData();
        data.set("logo", new File([await renderLogoPng(spec, logoFontFamily)], "logo.png", { type: "image/png" }));
        const res = await keepLogo(data);
        if (res.error) setError(res.error);
        else onDone?.();
      } catch {
        setError(t("Couldn't save your logo. Try again.", "Impossible d'enregistrer votre logo. Réessayez."));
      }
      setDoing(null);
    });
  };
  const ask = () => {
    setError(null);
    setDoing("ask");
    startTransition(async () => {
      const res = await askDesignTeam();
      if (res.error) setError(res.error);
      else {
        setLogo((x) => ({ ...x, asked: true }));
        onDone?.();
      }
      setDoing(null);
    });
  };

  const starters = [
    { label: t("Simple and elegant", "Simple et élégant"), text: t("Something simple and elegant.", "Quelque chose de simple et élégant.") },
    { label: t("My trade", "Mon métier"), text: t("An object from my trade: ", "Un objet de mon métier : ") },
    { label: t("An animal", "Un animal"), text: t("An animal: ", "Un animal : ") },
    { label: t("My initials", "Mes initiales"), text: t("My initials: ", "Mes initiales : ") },
  ];
  const team = (
    <Button type="button" variant="secondary" onClick={ask} disabled={pending} className="h-12 rounded-full px-6 text-[16px]">
      {doing === "ask" ? t("Sending…", "Envoi…") : t("Contact the design team", "Contacter l'équipe design")}
    </Button>
  );
  const problem = error && (
    <p role="alert" className="text-center text-[15px] text-danger">
      {error}
    </p>
  );
  const title = "font-display text-[clamp(28px,4.4vw,40px)] leading-[1.08] font-bold tracking-[-0.03em] text-balance text-ink";

  if (logo.asked) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success/20 text-success">
          <Check size={30} strokeWidth={2.6} aria-hidden />
        </span>
        <h2 className={title}>{t("A designer is on it", "Un designer s'en occupe")}</h2>
        <p className="max-w-md text-[17px] text-ink-2">{t("You'll be told as soon as your logo is ready.", "Vous serez averti dès que votre logo est prêt.")}</p>
      </div>
    );
  }

  if (status === "working") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-7 py-4 text-center" role="status">
        <LogoDrawing className="h-auto w-full max-w-[460px]" />
        <div>
          <h2 className={title}>{t("Your logo is being drawn", "Votre logo se dessine")}</h2>
          <p className="mt-2 text-[17px] text-ink-2">{t("A few minutes. You can leave this page.", "Quelques minutes. Vous pouvez quitter la page.")}</p>
        </div>
      </div>
    );
  }

  if (status === "done" && logo.spec) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-2">
        <LogoPreview spec={logo.spec} padding={0.16} className="logo-in aspect-[16/10] w-full max-w-[640px] rounded-[30px] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]" />
        {logo.concept && <p className="max-w-lg text-center text-[18px] text-balance text-ink-2">{logo.concept}</p>}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button type="button" variant="primary" onClick={keep} disabled={pending} className="h-12 rounded-full px-7 text-[16px]">
            {doing === "keep" ? t("Saving…", "Enregistrement…") : t("Use this logo", "Utiliser ce logo")}
          </Button>
          {team}
        </div>
        <p className="text-center text-[15px] text-balance text-muted">{t("Not what you had in mind? A designer takes over.", "Pas ce que vous imaginiez ? Un designer prend le relais.")}</p>
        {problem}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center gap-5 py-2">
      {onBack && (
        <button type="button" onClick={onBack} className="flex w-fit items-center gap-1 text-[15px] text-muted hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> {t("Back", "Retour")}
        </button>
      )}
      <div className="text-center">
        <h1 className={title}>{ready ? t("Describe your logo", "Décrivez votre logo") : t("A designer makes your logo", "Un designer fait votre logo")}</h1>
        <p className="mt-2 text-[17px] text-ink-2">{ready ? t("An object, a mood, an idea. We draw it.", "Un objet, une ambiance, une idée. On le dessine.") : t("Ask, and your setup goes on.", "Demandez-le, et votre configuration continue.")}</p>
      </div>
      {ready && (
        <>
          {status === "failed" && !error && <p className="rounded-[18px] bg-warning-soft px-4 py-3 text-center text-[16px] text-ink">{t("The drawing didn't come out. Try again.", "Le dessin n'a pas abouti. Réessayez.")}</p>}
          <Textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            maxLength={600}
            rows={4}
            placeholder={t("E.g. A croissant shaped like a moon, warm and simple.", "Ex. : un croissant en forme de lune, chaleureux et simple.")}
            aria-label={t("Your idea", "Votre idée")}
            className="rounded-[24px] px-5 py-4 text-[19px] leading-snug"
          />
          <div className="flex flex-wrap justify-center gap-2">
            {starters.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setIdea((x) => (x.trim() ? `${x.trim()} ${s.text}` : s.text))}
                className="rounded-full bg-white/[0.08] px-4 py-2 text-[15px] font-medium text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] transition hover:bg-white/[0.14] active:scale-[0.97]"
              >
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
        {ready && (
          <Button type="button" variant="primary" onClick={draw} disabled={pending || idea.trim().length < 3} className="h-12 rounded-full px-7 text-[16px]">
            <PenTool size={17} aria-hidden /> {pending && !doing ? t("Sending…", "Envoi…") : t("Draw my logo", "Dessiner mon logo")}
          </Button>
        )}
        {team}
      </div>
      {ready && <p className="text-center text-[15px] text-muted">{t("One logo per business: take your time.", "Un seul logo par entreprise : prenez votre temps.")}</p>}
      {problem}
    </div>
  );
}

// A mark drawing itself on its construction lines, for as long as the wait lasts.
function LogoDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 460 288" className={cx("logo-drawing rounded-[30px]", className)} aria-hidden>
      <rect width="460" height="288" rx="30" fill="#fff" />
      <g fill="none" stroke="#c9ccd6" strokeWidth="1">
        <path d="M230 24V264M90 144H370M131 45L329 243M329 45L131 243" />
        <circle cx="230" cy="144" r="98" />
        <circle cx="230" cy="144" r="61" />
        <circle cx="267" cy="144" r="61" />
        <rect x="132" y="46" width="196" height="196" />
      </g>
      <g className="pen" fill="none" stroke="#15161a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength="1" d="M299 74.7A98 98 0 1 0 299 213.3" />
        <path pathLength="1" d="M299 74.7A82 82 0 0 0 299 213.3" />
        <path pathLength="1" d="M291 144H328" />
      </g>
    </svg>
  );
}
