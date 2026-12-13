"use client";

import { useState } from "react";
import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Button, Input, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { typeFontStyle } from "@/components/typography/type-fonts";
import { approveBrandFonts, askOtherFonts } from "@/app/actions/agents";
import { FONT_ROLES, contrast, type BrandType, type FontTrio, type Typography } from "@/lib/typography";
import type { Charte } from "@/lib/agent-types";

// The brand's look, as the strategist designed it: the palette as color cards, and the fonts shown
// set in the brand's colors (never by name). The studio approves the fonts, picks another option,
// or asks the strategist for something else.

const ROLE = {
  primary: { en: "Primary", fr: "Principale" },
  accent: { en: "Accent", fr: "Accent" },
  secondary: { en: "Secondary", fr: "Secondaire" },
  background: { en: "Background", fr: "Fond" },
  text: { en: "Text", fr: "Texte" },
} as const;

export function Palette({ palette }: { palette: Charte["palette"] }) {
  const t = useT();
  return (
    <ul className="grid grid-cols-2 gap-3 @min-[36rem]:grid-cols-3 @min-[56rem]:grid-cols-5">
      {palette.map((c) => {
        const ink = contrast("#FFFFFF", c.hex) >= contrast("#111111", c.hex) ? "#FFFFFF" : "#111111";
        const role = ROLE[c.role as keyof typeof ROLE];
        return (
          <li key={c.hex + c.name} className="brand-swatch overflow-hidden rounded-[18px]">
            <div className="flex h-24 items-end p-3" style={{ background: c.hex, color: ink }}>
              <span className="font-mono text-[11.5px] tracking-wide opacity-80">{c.hex.toUpperCase()}</span>
            </div>
            <div className="flex flex-col gap-0.5 px-3 py-2.5">
              <span className="text-[13.5px] font-semibold text-ink">{c.name}</span>
              <span className="text-[11.5px] text-muted">{role ? t(role) : c.role}</span>
              {c.why && <span className="mt-1 text-[12px] leading-snug text-ink-2">{c.why}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Three fonts set the way a video would: a title in capitals, an accent word in italic, a caption.
export function TypeSpecimen({
  fonts,
  colors,
  title,
  accent,
  body,
  size = "lg",
  className,
}: {
  fonts: FontTrio;
  colors: Typography["colors"];
  title: string;
  accent: string;
  body: string;
  size?: "lg" | "sm";
  className?: string;
}) {
  const big = size === "lg";
  return (
    <div
      aria-hidden
      className={cx("relative overflow-hidden rounded-[18px] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.16)]", big ? "px-6 py-7 @min-[40rem]:px-8 @min-[40rem]:py-9" : "px-4 py-5", className)}
      style={{ background: `radial-gradient(120% 90% at 20% 0%, color-mix(in srgb, ${colors.background} 78%, white) 0%, ${colors.background} 62%)` }}
    >
      <p className="leading-[0.95] break-words uppercase" style={{ ...typeFontStyle("title", fonts.title), color: colors.title, fontSize: big ? "clamp(30px, 7cqw, 58px)" : "clamp(20px, 6cqw, 28px)" }}>
        {title}
      </p>
      <p className="mt-1 leading-[1.05] break-words" style={{ ...typeFontStyle("accent", fonts.accent), color: colors.accent, fontSize: big ? "clamp(28px, 6.4cqw, 52px)" : "clamp(19px, 5.4cqw, 26px)" }}>
        {accent}
      </p>
      <svg viewBox="0 0 120 12" className={cx("mt-2", big ? "w-36" : "w-20")} fill="none">
        <path d="M3 8.5C28 3.5 70 2 117 5.5" stroke={colors.highlight} strokeWidth="4.5" strokeLinecap="round" />
      </svg>
      <p className={cx("max-w-[34rem] leading-snug", big ? "mt-4 text-[17px]" : "mt-2.5 text-[13px]")} style={{ ...typeFontStyle("text", fonts.text), color: colors.text }}>
        {body}
      </p>
    </div>
  );
}

function Hidden({ clientId, fonts }: { clientId: string; fonts: FontTrio }) {
  return (
    <>
      <input type="hidden" name="clientId" value={clientId} />
      {FONT_ROLES.map((r) => (
        <input key={r.id} type="hidden" name={r.id} value={fonts[r.id]} />
      ))}
    </>
  );
}

export function FontChooser({ clientId, type, sample, forClient }: { clientId: string; type: BrandType; sample: { title: string; accent: string; body: string }; forClient?: boolean }) {
  const t = useT();
  const [changing, setChanging] = useState(false);
  const approved = !!type.approved_at;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {approved ? (
          <Badge tone="success">
            <Check size={12} className="mr-1" aria-hidden /> {t("Approved", "Approuvées")}
          </Badge>
        ) : (
          <Badge tone="accent">{forClient ? t("Proposed by the studio", "Proposées par le studio") : t("Proposed by the strategist", "Proposées par le stratège")}</Badge>
        )}
        <span className="text-[12.5px] text-muted">{t("Titles, accent words and captions of every video.", "Titres, mots d'accent et sous-titres de chaque vidéo.")}</span>
      </div>

      <TypeSpecimen fonts={type.fonts} colors={type.colors} {...sample} />
      {type.why && <p className="text-[13.5px] leading-relaxed text-ink-2">{type.why}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {!approved && (
          <ActionForm action={approveBrandFonts}>
            <Hidden clientId={clientId} fonts={type.fonts} />
            <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>
              <Check size={15} aria-hidden /> {t("Use these fonts", "Utiliser ces polices")}
            </SubmitButton>
          </ActionForm>
        )}
        <Button type="button" variant="secondary" aria-expanded={changing} onClick={() => setChanging((c) => !c)}>
          {changing ? <X size={14} aria-hidden /> : <RefreshCw size={14} aria-hidden />} {changing ? t("Close", "Fermer") : t("Change", "Changer")}
        </Button>
      </div>

      {changing && (
        <div className="animate-pop-in flex flex-col gap-4 rounded-[20px] bg-white/[0.03] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
          {type.options.length > 0 && (
            <div className="grid gap-3 @min-[48rem]:grid-cols-3">
              {type.options.map((o, i) => (
                <div key={i} className="flex flex-col gap-2.5">
                  <TypeSpecimen fonts={o.fonts} colors={type.colors} {...sample} size="sm" className="flex-1" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] text-ink-2">{o.mood}</span>
                    <ActionForm action={approveBrandFonts} onSuccess={() => setChanging(false)}>
                      <Hidden clientId={clientId} fonts={o.fonts} />
                      <SubmitButton size="sm" variant="secondary" pendingText="…">
                        {t("Use these", "Choisir")}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </div>
              ))}
            </div>
          )}
          <ActionForm action={askOtherFonts} resetOnSuccess className="flex flex-col gap-2">
            <input type="hidden" name="clientId" value={clientId} />
            <label htmlFor={`fonts-note-${clientId}`} className="text-[13px] font-medium text-ink-2">
              {t("Something else? Say what to change.", "Autre chose ? Dites ce qu'il faut changer.")}
            </label>
            <div className="flex flex-wrap gap-2">
              <Input id={`fonts-note-${clientId}`} name="note" maxLength={300} placeholder={t("More elegant, more modern, rounder…", "Plus élégant, plus moderne, plus rond…")} className="min-w-0 flex-1 basis-60" />
              <SubmitButton variant="secondary" pendingText={t("Thinking…", "Réflexion…")}>
                <Sparkles size={14} aria-hidden /> {t("Ask for other fonts", "Demander d'autres polices")}
              </SubmitButton>
            </div>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
