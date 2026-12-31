"use client";

import { useState } from "react";
import { ChevronDown, RectangleHorizontal, RectangleVertical, Square } from "lucide-react";
import { useT } from "@/components/i18n";
import { Input, cx } from "@/components/ui";
import { WISHES, type EditWishes, type Shape } from "@/lib/edit-wishes";

// What to settle before an edit starts: a tap each, everything on Auto to begin with. The engine
// holds to what is picked here (src/lib/edit-wishes.ts), so the first version is the right one.

type Pick = keyof typeof WISHES;

function Row<T extends string>({ name, label, options, value, onPick }: { name: string; label: string; options: { value: T; label: string; icon?: React.ReactNode }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-1.5 @min-[34rem]:flex-row @min-[34rem]:items-center @min-[34rem]:justify-between @min-[34rem]:gap-4">
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      <input type="hidden" name={name} value={value} />
      <div role="radiogroup" aria-label={label} className="flex max-w-full flex-wrap gap-1 rounded-[17px] bg-white/[0.07] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            onClick={() => onPick(o.value)}
            className={cx(
              "flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors @max-[34rem]:h-[38px]",
              o.value === value ? "bg-white/[0.16] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]" : "text-muted hover:text-ink",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EditChoices({ first, shape: was }: { first: EditWishes; shape: string }) {
  const t = useT();
  const [picked, setPicked] = useState(first);
  const [shape, setShape] = useState<Shape>((["9:16", "1:1", "16:9"] as const).find((s) => s === was) ?? "9:16");
  const [more, setMore] = useState(first.rhythm !== "auto" || first.joins !== "auto" || first.music !== "auto" || !!first.show);
  const names: Record<Pick, string> = {
    length: t("Length", "Durée"),
    graphics: t("Graphics", "Graphiques"),
    captions: t("Captions", "Sous-titres"),
    rhythm: t("Rhythm", "Rythme"),
    joins: t("Between shots", "Entre les plans"),
    music: t("Music", "Musique"),
  };
  const row = (key: Pick) => (
    <Row key={key} name={`wish_${key}`} label={names[key]} value={picked[key]} options={Object.entries(WISHES[key]).map(([value, label]) => ({ value, label: t(label) }))} onPick={(v) => setPicked((p) => ({ ...p, [key]: v }) as EditWishes)} />
  );
  const line = (key: "open" | "show" | "avoid", label: string, placeholder: string) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      <Input name={`wish_${key}`} defaultValue={first[key]} maxLength={key === "avoid" ? 600 : 400} placeholder={placeholder} />
    </label>
  );
  return (
    <div className="@container flex flex-col gap-3">
      <Row
        name="shape"
        label={t("Shape", "Forme")}
        value={shape}
        onPick={setShape}
        options={[
          { value: "9:16", label: t("Vertical", "Verticale"), icon: <RectangleVertical size={14} aria-hidden /> },
          { value: "1:1", label: t("Square", "Carrée"), icon: <Square size={14} aria-hidden /> },
          { value: "16:9", label: t("Horizontal", "Horizontale"), icon: <RectangleHorizontal size={14} aria-hidden /> },
        ]}
      />
      {row("length")}
      {row("graphics")}
      {row("captions")}
      <div className="mt-1 grid gap-3 @min-[34rem]:grid-cols-2">
        {line("open", t("Open on", "Commencer par"), t("The question to the camera", "La question à la caméra"))}
        {line("avoid", t("Never", "Jamais"), t("Emojis, the voice behind the camera", "Des émojis, la voix derrière la caméra"))}
      </div>
      <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex items-center gap-1 self-start text-[13px] font-medium text-accent">
        {t("More choices", "Plus de choix")} <ChevronDown size={14} aria-hidden className={cx("transition-transform", more && "rotate-180")} />
      </button>
      <div className={cx("flex flex-col gap-3", !more && "hidden")}>
        {row("rhythm")}
        {row("joins")}
        {row("music")}
        {line("show", t("Must show", "À montrer"), t("The machine behind her, the price", "La machine derrière elle, le prix"))}
      </div>
    </div>
  );
}
