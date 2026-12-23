"use client";

import { memo, useEffect, useId, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { gradientCss, type Typography } from "@/lib/typography";
import { fitText, fitUnit, inkStyle, typeFontStyle } from "./type-fonts";

// A look, shown the way the engine draws it: a title with its accent word, and captions written
// in its own way. Everything is sized in cqw, so the same drawing serves a tile and a phone.

// "#RRGGBB" with an opacity.
const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const SHADOW: CSSProperties = { filter: "drop-shadow(0 0.5cqw 1.4cqw rgba(0,0,0,0.45))" };

function Title({ look, lines, accent, width, max }: { look: Typography; lines: string[]; accent: string; width: number; max: number }) {
  // Every title line in the size of the widest one, as on a video.
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), "");
  const size = fitText("title", look.fonts.title, longest, width, max);
  const line = (text: string) => (
    <span className="block whitespace-nowrap" style={{ ...typeFontStyle("title", look.fonts.title), ...inkStyle(look, "title"), fontSize: size, lineHeight: 1.04, textTransform: "uppercase" }}>
      {text}
    </span>
  );
  return (
    <span className="flex flex-col items-center text-center" style={SHADOW}>
      {line(lines[0])}
      <span className="block whitespace-nowrap" style={{ ...typeFontStyle("accent", look.fonts.accent), ...inkStyle(look, "accent"), fontSize: fitText("accent", look.fonts.accent, accent, width * 0.92, max * 1.1), lineHeight: 1.12 }}>
        {accent}
      </span>
      {lines[1] && line(lines[1])}
    </span>
  );
}

// One caption: words said so far, the one that counts in the highlight color.
function Caption({ look, words, strong, said, unit, keyWidth = 62 }: { look: Typography; words: string[]; strong: number; said: number; unit: number; keyWidth?: number }) {
  const { colors } = look;
  const writing = look.writing ?? "bold_pop";
  const text = typeFontStyle("text", look.fonts.text);
  const hi = inkStyle(look, "highlight");
  const shadow = "0 0.4cqw 1.6cqw rgba(0,0,0,0.7)";
  const word = (w: string, i: number, style?: CSSProperties) => (
    <span key={i} style={{ ...(i === strong ? hi : {}), ...style }}>
      {w}
      {i < words.length - 1 ? " " : ""}
    </span>
  );

  if (writing === "mixed_type") {
    const big = words[strong];
    return (
      <span className="flex flex-col items-center leading-none" style={{ ...text, color: colors.text, fontSize: `${unit * 0.9}cqw` }}>
        <span style={{ textShadow: shadow }}>{words.slice(0, strong).join(" ")}</span>
        <span className="block whitespace-nowrap" style={{ ...typeFontStyle("title", look.fonts.title), ...(look.gradients?.highlight ? hi : { ...hi, backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${colors.highlight} 50%, white), ${colors.highlight})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent" }), fontSize: fitText("title", look.fonts.title, big, keyWidth, unit * 2.6), lineHeight: 1.1, opacity: said >= strong ? 1 : 0.25 }}>
          {big}
        </span>
        <span style={{ textShadow: shadow }}>{words.slice(strong + 1).join(" ")}</span>
      </span>
    );
  }
  if (writing === "classic" || writing === "karaoke_box") {
    return (
      <span className="inline-block" style={{ ...text, color: colors.text, fontSize: `${unit * 0.86}cqw`, lineHeight: 1.25, padding: "0.34em 0.62em", borderRadius: "0.38em", background: alpha(colors.background, writing === "classic" ? 0.8 : 0.92) }}>
        {words.map((w, i) => word(w, i, writing === "karaoke_box" && i > said ? { color: alpha(colors.text, 0.42), backgroundImage: "none", WebkitTextFillColor: "currentColor" } : undefined))}
      </span>
    );
  }
  const size = writing === "bold_pop" ? unit * 1.12 : writing === "minimal" ? unit * 0.72 : writing === "subtitle" ? unit * 0.8 : unit;
  const builds = writing === "bold_pop" || writing === "subtitle";
  return (
    <span
      style={{
        ...text,
        ...(writing === "bold_pop" ? { fontWeight: 900, filter: "drop-shadow(0 0 0.5cqw rgba(0,0,0,0.95)) drop-shadow(0 0.5cqw 1cqw rgba(0,0,0,0.5))" } : { filter: "drop-shadow(0 0.3cqw 1.1cqw rgba(0,0,0,0.75))" }),
        color: colors.text,
        fontSize: `${size}cqw`,
        lineHeight: 1.22,
      }}
    >
      {words.map((w, i) =>
        word(w, i, {
          ...(builds && i > said ? { opacity: 0 } : {}),
          ...(writing === "editorial" && i === strong ? { ...typeFontStyle("accent", look.fonts.accent), fontSize: "1.2em" } : {}),
        }),
      )}
    </span>
  );
}

const sample = (fr: boolean) =>
  fr ? { title: "La recette", accent: "secrète", words: ["et", "personne", "ne le sait"], strong: 1 } : { title: "The secret", accent: "recipe", words: ["and", "nobody", "knows it"], strong: 1 };

// A small poster of a look, for the gallery.
export const StyleTile = memo(function StyleTile({ look, name, on, onPick, tall }: { look: Typography; name: string; on: boolean; onPick: () => void; tall?: boolean }) {
  const t = useT();
  const s = sample(t.lang === "fr");
  const { background } = look.colors;
  // The padding holds the chosen style's ring: content-visibility cuts what goes past the button.
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={name}
      onClick={onPick}
      className="group -m-1.5 flex flex-col gap-1.5 p-1.5 text-left outline-none [content-visibility:auto] [contain-intrinsic-size:auto_162px]"
    >
      <span
        aria-hidden
        className={cx(
          "@container relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[14px] transition-[box-shadow,transform] duration-200 group-hover:-translate-y-0.5 group-active:translate-y-0 group-active:scale-[0.98]",
          tall ? "aspect-[4/5]" : "aspect-[6/5]",
          on
            ? "shadow-[0_0_0_2px_var(--accent),0_0_0_5px_rgb(var(--accent-rgb)/0.22),0_14px_28px_-14px_rgba(0,0,0,0.9)]"
            : "shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.18),inset_0_1px_0_rgba(255,255,255,0.14),0_12px_24px_-16px_rgba(0,0,0,0.9)] group-hover:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.4),inset_0_1px_0_rgba(255,255,255,0.2),0_16px_28px_-14px_rgba(0,0,0,0.95)] group-focus-visible:shadow-[0_0_0_2px_var(--accent)]",
        )}
        style={{ background: `radial-gradient(120% 95% at 24% 0%, color-mix(in srgb, ${background} 62%, #8d95a1) 0%, color-mix(in srgb, ${background} 88%, #23262b) 48%, ${background} 100%)` }}
      >
        <Title look={look} lines={[s.title]} accent={s.accent} width={80} max={19} />
        <span className="mt-[6cqw] block text-center">
          {/* On one line, whatever the font: 74cqw leaves room for the wider ways of writing. */}
          <Caption look={look} words={s.words} strong={s.strong} said={9} unit={look.writing === "mixed_type" ? 7.6 : fitUnit("text", look.fonts.text, s.words.join(" "), 74, 8.4)} />
        </span>
      </span>
      <span className={cx("truncate px-0.5 text-[12px] transition-colors", on ? "font-medium text-ink" : "text-muted group-hover:text-ink-2")}>{name}</span>
    </button>
  );
});

// The video's title as a brand guide would set it: the longest word after the first in the accent
// face, the words around it in the title face.
function titleOf(title: string, fr: boolean) {
  const words = title.replace(/[|–—:]+/g, " ").split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 7 || title.length > 44) return fr ? { lines: ["Comment j'ai bâti", "de mes rêves"], accent: "l'entreprise" } : { lines: ["How I built", "business"], accent: "my dream" };
  const at = words.reduce((best, w, i) => (i > 0 && w.length > words[best].length ? i : best), 1);
  return { lines: [words.slice(0, at).join(" "), words.slice(at + 1).join(" ")].filter(Boolean), accent: words[at] };
}

// A phone frame of the video, with captions that play.
export function StylePreview({ look, title, className, wide }: { look: Typography; title: string; className?: string; wide?: boolean }) {
  const t = useT();
  const who = useId();
  const s = titleOf(title, t.lang === "fr");
  const lines = t.lang === "fr" ? [{ words: ["Voici", "exactement", "comment"], strong: 1 }, { words: ["vos vidéos", "seront", "écrites"], strong: 2 }] : [{ words: ["This is", "exactly", "how"], strong: 1 }, { words: ["your videos", "will be", "written"], strong: 2 }];
  const [beat, setBeat] = useState(5);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => !document.hidden && setBeat((b) => (b + 1) % 10), 420);
    return () => clearInterval(id);
  }, []);
  const line = lines[beat < 5 ? 0 : 1];
  const hi = look.gradients?.highlight ? gradientCss(look.gradients.highlight) : look.colors.highlight;
  const backdrop = "radial-gradient(60% 34% at 78% 16%, rgba(255,214,170,0.34), transparent 70%), radial-gradient(70% 40% at 12% 30%, rgba(120,150,190,0.3), transparent 72%), linear-gradient(180deg, #4a4d54 0%, #2c2e33 52%, #17181b 100%)";
  // Short and wide, where the video itself is on screen: the title beside a caption.
  if (wide)
    return (
      <div aria-hidden className={cx("@container relative flex aspect-[21/10] w-full items-center overflow-hidden rounded-[16px] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2),inset_0_1px_0_rgba(255,255,255,0.18)]", className)} style={{ background: backdrop }}>
        <span className="flex w-1/2 flex-col items-center">
          <Title look={look} lines={s.lines} accent={s.accent} width={43} max={11} />
        </span>
        <span className="flex w-1/2 items-center justify-center px-[2cqw] text-center">
          <Caption look={look} words={line.words} strong={line.strong} said={beat % 5} unit={4.7} keyWidth={36} />
        </span>
      </div>
    );
  return (
    <div
      aria-hidden
      className={cx("@container relative overflow-hidden rounded-[22px] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2),inset_0_1px_0_rgba(255,255,255,0.18),0_24px_48px_-24px_rgba(0,0,0,0.9)]", className ?? "aspect-[9/16] w-full")}
      style={{ background: backdrop }}
    >
      {/* Someone facing the camera, out of focus. */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[62%] w-full blur-[5px]">
        <defs>
          <linearGradient id={who} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8b8178" />
            <stop offset="1" stopColor="#3b3835" />
          </linearGradient>
        </defs>
        <ellipse cx="50" cy="25" rx="13" ry="16.5" fill={`url(#${who})`} />
        <path d="M44 38h12v9c10 3 24 6 28 18 3 9 4 22 4 35H12c0-13 1-26 4-35 4-12 18-15 28-18z" fill="#2a2b30" />
      </svg>
      <div className="absolute inset-x-[5%] top-[13%] flex flex-col items-center">
        <Title look={look} lines={s.lines} accent={s.accent} width={86} max={17} />
        <span className="mt-[3cqw] block h-[1.6cqw] w-[30cqw] rounded-full" style={{ background: hi }} />
      </div>
      <div className="absolute inset-x-[6%] bottom-[25%] flex min-h-[20cqw] items-end justify-center text-center">
        <Caption look={look} words={line.words} strong={line.strong} said={beat % 5} unit={7.6} />
      </div>
    </div>
  );
}
