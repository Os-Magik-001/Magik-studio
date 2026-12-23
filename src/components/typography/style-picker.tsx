"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { BadgeCheck, LayoutGrid, Palette, RotateCcw, Type } from "lucide-react";
import { ColorField } from "@/components/color-field";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { EDIT_STYLES, GRADIENTS, PALETTES, STYLE_MOODS, type StyleMood } from "@/lib/edit-styles";
import { COLOR_ROLES, FONT_ROLES, GRADIENT_ROLES, TYPE_FONTS, WRITING, gradientCss, sameColors, sameTypography, type ColorRole, type FontRole, type Gradient, type GradientRole, type Typography, type Writing } from "@/lib/typography";
import { fitText, typeFontStyle } from "./type-fonts";
import { StylePreview, StyleTile } from "./style-preview";

// The style of an edit, picked by eye: the client's brand (where every video starts), a gallery
// of ready-made looks, or any font, color and gradient. The preview draws it as the engine will.
// The choice posts as two hidden fields: `typography` (JSON) and `asBrand`.

export type StyleBrand = { name: string; look: Typography; set: boolean };
export type StyleChoice = { initial: Typography; brand: StyleBrand; others: { id: string; name: string; look: Typography }[]; title: string; hasClient: boolean };

type Tab = "brand" | "styles" | "fonts" | "colors";

export function StylePicker({ initial, brand, others, title, hasClient, wide, onChange }: StyleChoice & { wide?: boolean; onChange?: (look: Typography, asBrand: boolean) => void }) {
  const t = useT();
  const [look, setLook] = useState<Typography>(initial);
  const [keep, setKeep] = useState(false);
  const [tab, setTab] = useState<Tab>("brand");
  const ownBrand = look.source === "brand";

  const update = (next: Typography, nextKeep = keep) => {
    // Coming back to the brand's look by hand is the brand again.
    const settled: Typography = next.source !== "brand" && sameTypography(next, brand.look) ? brand.look : next;
    const kept = settled.source === "brand" ? false : nextKeep;
    setLook(settled);
    setKeep(kept);
    onChange?.(settled, kept);
  };
  const change = (part: Partial<Typography>) => update({ ...look, ...part, source: "video" });
  const wear = (other: Typography) => update({ ...other, source: "video" });

  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "brand", label: t("Brand", "Marque"), icon: <BadgeCheck size={15} aria-hidden /> },
    { id: "styles", label: t("Styles", "Styles"), icon: <LayoutGrid size={15} aria-hidden /> },
    { id: "fonts", label: t("Fonts", "Polices"), icon: <Type size={15} aria-hidden /> },
    { id: "colors", label: t("Colors", "Couleurs"), icon: <Palette size={15} aria-hidden /> },
  ];

  return (
    <section aria-label={t("Style", "Style")} className="@container">
      <input type="hidden" name="typography" value={JSON.stringify(look)} />
      <input type="hidden" name="asBrand" value={keep ? "1" : ""} />
      <div className={cx("grid gap-4", !wide && "@min-[38rem]:grid-cols-[210px_minmax(0,1fr)]")}>
        {wide ? (
          <StylePreview wide look={look} title={title} />
        ) : (
          <div className="@min-[38rem]:sticky @min-[38rem]:top-4 @min-[38rem]:self-start">
            <StylePreview look={look} title={title} className="mx-auto aspect-[4/5] w-full max-w-[250px] @min-[38rem]:aspect-[9/16] @min-[38rem]:max-w-none" />
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-4">
          <div role="tablist" aria-label={t("Style", "Style")} className="lg-row flex rounded-full p-1">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={cx(
                  "inline-flex h-8 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-full px-1.5 text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-200",
                  tab === x.id ? "bg-white/15 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_-2px_rgba(0,0,0,0.5)]" : "text-muted hover:text-ink",
                )}
              >
                {x.icon}
                <span className="truncate">{x.label}</span>
              </button>
            ))}
          </div>

          {tab === "brand" && <BrandTab look={look} brand={brand} others={others} onBrand={() => update(brand.look)} onOther={wear} />}
          {tab === "styles" && <StylesTab look={look} onPick={wear} />}
          {tab === "fonts" && <FontsTab look={look} onChange={change} />}
          {tab === "colors" && <ColorsTab look={look} onChange={change} />}

          {!ownBrand && (
            <div className="lg-row flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] px-3.5 py-2.5 text-[12.5px]">
              {hasClient ? (
                <label className="flex cursor-pointer items-center gap-2.5 text-ink-2">
                  <span className="relative inline-flex">
                    <input type="checkbox" checked={keep} onChange={(e) => update(look, e.target.checked)} className="peer sr-only" />
                    <span className="h-5 w-9 rounded-full bg-white/15 shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)] transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
                    <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
                  </span>
                  {keep ? t(`For all ${brand.name} videos`, `Pour toutes les vidéos de ${brand.name}`) : t("For this video only", "Pour cette vidéo seulement")}
                </label>
              ) : (
                <span className="text-ink-2">{t("For this video only", "Pour cette vidéo seulement")}</span>
              )}
              <button type="button" onClick={() => update(brand.look)} className="ml-auto inline-flex items-center gap-1.5 text-muted transition-colors hover:text-ink">
                <RotateCcw size={13} aria-hidden /> {hasClient ? t("Back to the brand", "Revenir à la marque") : t("Start over", "Recommencer")}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-x-3 gap-y-3.5";

function BrandTab({ look, brand, others, onBrand, onOther }: { look: Typography; brand: StyleBrand; others: StyleChoice["others"]; onBrand: () => void; onOther: (l: Typography) => void }) {
  const t = useT();
  const on = look.source === "brand";
  const { colors } = brand.look;
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        aria-pressed={on}
        onClick={onBrand}
        className={cx(
          "lg @container flex items-center gap-4 rounded-[18px] p-4 text-left transition-shadow",
          on ? "shadow-[0_0_0_2px_var(--accent),0_0_0_5px_rgb(var(--accent-rgb)/0.2)]" : "hover:shadow-[0_0_0_1px_rgba(255,255,255,0.3)]",
        )}
        style={{ "--tint": colors.highlight } as React.CSSProperties}
      >
        <span className="flex -space-x-2" aria-hidden>
          {[colors.title, colors.highlight, colors.background].map((c, i) => (
            <span key={i} className="size-8 rounded-full shadow-[0_0_0_2px_rgba(30,30,34,0.95),inset_0_0_0_0.5px_rgba(255,255,255,0.35),inset_0_1px_0_rgba(255,255,255,0.4)]" style={{ background: c }} />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold text-ink">{brand.name}</span>
          <span className="block text-[12.5px] text-muted">{brand.set ? t("Same look on every video", "Le même style dans chaque vidéo") : t("No brand yet: a neutral look", "Pas encore de marque : un style neutre")}</span>
        </span>
        {on && <BadgeCheck size={20} className="shrink-0 text-accent" aria-hidden />}
      </button>
      {others.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <p className="text-[12.5px] font-medium text-ink-2">{t("Another brand", "Une autre marque")}</p>
          <div className={cx(GRID, "max-h-[380px] overflow-y-auto p-1.5 -m-1.5")}>
            {others.map((o) => (
              <StyleTile key={o.id} look={o.look} name={o.name} on={!on && sameTypography(look, o.look)} onPick={() => onOther(o.look)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const pill = (on: boolean) =>
  cx(
    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
    on ? "bg-white/90 text-[#17181b]" : "bg-white/[0.07] text-ink-2 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)] hover:bg-white/[0.13] hover:text-ink",
  );

function StylesTab({ look, onPick }: { look: Typography; onPick: (l: Typography) => void }) {
  const t = useT();
  const [mood, setMood] = useState<StyleMood | "all">("all");
  const shown = useMemo(() => EDIT_STYLES.filter((s) => mood === "all" || s.mood === mood), [mood]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Mood", "Ambiance")}>
        <button type="button" aria-pressed={mood === "all"} onClick={() => setMood("all")} className={pill(mood === "all")}>
          {t("All", "Tous")}
        </button>
        {STYLE_MOODS.map((m) => (
          <button key={m.id} type="button" aria-pressed={mood === m.id} onClick={() => setMood(m.id)} className={pill(mood === m.id)}>
            {t(m.label)}
          </button>
        ))}
      </div>
      <div className={cx(GRID, "max-h-[430px] overflow-y-auto p-1.5 -m-1.5")}>
        {shown.map((s) => (
          <StyleTile key={s.id} look={s.typography} name={t(s.name)} on={look.source !== "brand" && sameTypography(look, s.typography)} onPick={() => onPick(s.typography)} />
        ))}
      </div>
    </div>
  );
}

const tile = (on: boolean) =>
  cx(
    "@container flex h-14 min-w-0 items-center justify-center overflow-hidden rounded-[12px] px-2 transition-[background-color,box-shadow] duration-150",
    on
      ? "bg-accent-soft text-ink shadow-[0_0_0_1.5px_var(--accent)]"
      : "bg-white/[0.05] text-ink-2 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12),inset_0_1px_0_rgba(255,255,255,0.06)] hover:bg-white/[0.1] hover:text-ink",
  );

function FontsTab({ look, onChange }: { look: Typography; onChange: (p: Partial<Typography>) => void }) {
  const t = useT();
  const [part, setPart] = useState<FontRole | "captions">("title");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Which text", "Quel texte")}>
        {FONT_ROLES.map((r) => (
          <button key={r.id} type="button" aria-pressed={part === r.id} title={t(r.hint)} onClick={() => setPart(r.id)} className={pill(part === r.id)}>
            {t(r.label)}
          </button>
        ))}
        <button type="button" aria-pressed={part === "captions"} onClick={() => setPart("captions")} className={pill(part === "captions")}>
          {t("Captions", "Sous-titres")}
        </button>
      </div>
      {part === "captions" ? (
        <WritingGrid look={look} onChange={onChange} />
      ) : (
        <div className="grid max-h-[430px] grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 overflow-y-auto p-1 -m-1">
          {TYPE_FONTS[part].map((f) => {
            const on = look.fonts[part] === f.id;
            const name = f.name.replace(/ (Italic|Display|Condensed|Expanded|Black|One SC|One)$/, "");
            return (
              <button key={f.id} type="button" aria-pressed={on} title={f.name} onClick={() => onChange({ fonts: { ...look.fonts, [part]: f.id } })} className={tile(on)}>
                <span className="block max-w-full leading-[1.25] whitespace-nowrap" style={{ ...typeFontStyle(part, f.id), fontSize: fitText(part, f.id, name, 92, 25), textTransform: part === "title" ? "uppercase" : undefined }}>
                  {name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// How the captions are written: the current look in each of the seven ways, or the engine's pick.
function WritingGrid({ look, onChange }: { look: Typography; onChange: (p: Partial<Typography>) => void }) {
  const t = useT();
  const set = (writing: Writing | undefined) => onChange({ writing });
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-x-3 gap-y-3.5 p-1 -m-1">
      {WRITING.map((w) => (
        <StyleTile key={w.id} look={{ ...look, writing: w.id }} name={t(w.label)} on={look.writing === w.id} onPick={() => set(w.id)} />
      ))}
      <StyleTile look={{ ...look, writing: undefined }} name={t("Best for the video", "Selon la vidéo")} on={!look.writing} onPick={() => set(undefined)} />
    </div>
  );
}

const isGradientRole = (r: ColorRole): r is GradientRole => (GRADIENT_ROLES as readonly string[]).includes(r);

function ColorsTab({ look, onChange }: { look: Typography; onChange: (p: Partial<Typography>) => void }) {
  const t = useT();
  const [part, setPart] = useState<ColorRole | "all">("all");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Which color", "Quelle couleur")}>
        <button type="button" aria-pressed={part === "all"} onClick={() => setPart("all")} className={pill(part === "all")}>
          {t("Palettes", "Palettes")}
        </button>
        {COLOR_ROLES.map((r) => {
          const g = isGradientRole(r.id) ? look.gradients?.[r.id] : undefined;
          return (
            <button key={r.id} type="button" aria-pressed={part === r.id} title={"hint" in r ? t(r.hint) : undefined} onClick={() => setPart(r.id)} className={pill(part === r.id)}>
              <span className="size-3 rounded-full shadow-[0_0_0_0.5px_rgba(255,255,255,0.4),0_0_0_1px_rgba(0,0,0,0.25)]" style={{ background: g ? gradientCss(g) : look.colors[r.id] }} aria-hidden />
              {t(r.label)}
            </button>
          );
        })}
      </div>
      {part === "all" ? (
        <div className="grid max-h-[430px] grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 overflow-y-auto p-1 -m-1">
          {PALETTES.map((p) => {
            const on = sameColors(p.colors, look.colors) && !look.gradients;
            const { title, accent, highlight, background } = p.colors;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                aria-label={`${title} ${highlight} ${background}`}
                onClick={() => onChange({ colors: p.colors, gradients: undefined })}
                className={cx("flex h-12 overflow-hidden rounded-[12px] transition-shadow", on ? "shadow-[0_0_0_2px_var(--accent)]" : "shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2)] hover:shadow-[0_0_0_1.5px_rgba(255,255,255,0.45)]")}
              >
                {[background, title, accent, highlight].map((c, i) => (
                  <span key={i} aria-hidden className={i === 0 ? "flex-[1.7]" : "flex-1"} style={{ background: c }} />
                ))}
              </button>
            );
          })}
        </div>
      ) : (
        <ColorPart key={part} role={part} look={look} onChange={onChange} />
      )}
    </div>
  );
}

const ANGLES = [90, 180, 135, 45];

function ColorPart({ role, look, onChange }: { role: ColorRole; look: Typography; onChange: (p: Partial<Typography>) => void }) {
  const t = useT();
  const id = useId();
  const g = isGradientRole(role) ? look.gradients?.[role] : undefined;
  const setGradient = (next: Gradient | undefined) => {
    const gradients = { ...look.gradients };
    delete gradients[role as GradientRole];
    if (next) gradients[role as GradientRole] = next;
    onChange({
      gradients: Object.keys(gradients).length ? gradients : undefined,
      // The plain color behind a gradient (thin lines, small dots) follows its middle.
      ...(next ? { colors: { ...look.colors, [role]: next.stops[Math.floor(next.stops.length / 2)] } } : {}),
    });
  };
  const solid = (hex: string) => {
    const gradients = { ...look.gradients };
    delete gradients[role as GradientRole];
    onChange({ colors: { ...look.colors, [role]: hex }, gradients: Object.keys(gradients).length ? gradients : undefined });
  };
  const face = role === "accent" ? "accent" : "title";
  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-[190px]">
        <ColorField label={isGradientRole(role) ? t("One color", "Une couleur") : t("Color", "Couleur")} value={look.colors[role]} onChange={solid} />
      </div>
      {isGradientRole(role) && (
        <div className="flex flex-col gap-2.5">
          <p id={id} className="text-[13px] font-medium text-ink-2">
            {t("Gradient", "Dégradé")}
          </p>
          <div role="group" aria-labelledby={id} className="grid max-h-[270px] grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2 overflow-y-auto p-1 -m-1">
            {GRADIENTS.map((x) => {
              const on = !!g && gradientCss(g) === gradientCss(x.gradient);
              return (
                <button key={x.id} type="button" aria-pressed={on} title={t(x.name)} aria-label={t(x.name)} onClick={() => setGradient(x.gradient)} className={tile(on)}>
                  <span
                    aria-hidden
                    className="px-1 text-[25px] leading-[1.3]"
                    style={{ ...typeFontStyle(face, look.fonts[face]), backgroundImage: gradientCss(x.gradient), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent" }}
                  >
                    Aa
                  </span>
                </button>
              );
            })}
          </div>
          {g && (
            <div className="lg-row flex flex-wrap items-center gap-2.5 rounded-[14px] p-2.5">
              {g.stops.map((c, i) => (
                <input
                  key={i}
                  type="color"
                  aria-label={t(`Gradient color ${i + 1}`, `Couleur ${i + 1} du dégradé`)}
                  value={c.toLowerCase()}
                  onChange={(e) => setGradient({ ...g, stops: g.stops.map((s, k) => (k === i ? e.target.value.toUpperCase() : s)) })}
                  className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-white/30 [&::-webkit-color-swatch-wrapper]:p-0"
                />
              ))}
              <span className="mx-1 h-5 w-px bg-white/12" aria-hidden />
              {ANGLES.map((a) => (
                <button key={a} type="button" aria-pressed={g.angle === a} aria-label={t(`Direction ${a}°`, `Direction ${a}°`)} onClick={() => setGradient({ ...g, angle: a })} className={cx("size-8 rounded-full p-1 transition-shadow", g.angle === a ? "shadow-[0_0_0_2px_var(--accent)]" : "shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2)] hover:shadow-[0_0_0_1px_rgba(255,255,255,0.4)]")}>
                  <span className="block size-full rounded-full" style={{ background: gradientCss({ ...g, angle: a }) }} />
                </button>
              ))}
              <button type="button" onClick={() => setGradient(undefined)} className="ml-auto px-1 text-[12.5px] text-muted hover:text-ink">
                {t("Remove", "Retirer")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
