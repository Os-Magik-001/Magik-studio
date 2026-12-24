"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import type { LogoSpec } from "@/lib/logo-templates";
import { drawLogo, logoFontsFor } from "./draw-logo";
import { loadLogoFonts, logoFontFamily, logoFontsVersion, subscribeLogoFonts } from "./logo-fonts";

// A logo drawn on a canvas that fills its box (give it a size or an aspect ratio).
export function LogoPreview({ spec, padding, className }: { spec: LogoSpec; padding?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const version = useSyncExternalStore(subscribeLogoFonts, logoFontsVersion, () => 0);
  const t = useT();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const font = spec.font;
  // Every character it draws, so the right parts of the fonts load.
  const text = `${spec.name}${spec.name.toLocaleUpperCase()}${spec.tagline.toLocaleUpperCase()}${spec.initials}`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox((b) => (b && b.w === r.width && b.h === r.height ? b : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    void loadLogoFonts(logoFontsFor({ font }), text);
  }, [font, text]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !box || !box.w || !box.h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(box.w * dpr);
    const h = Math.round(box.h * dpr);
    if (el.width !== w) el.width = w;
    if (el.height !== h) el.height = h;
    const ctx = el.getContext("2d");
    if (ctx) drawLogo(ctx, spec, { width: w, height: h }, logoFontFamily, { padding });
  }, [spec, box, version, padding]);

  return (
    <div className={cx("relative overflow-hidden bg-white", className)}>
      <canvas ref={ref} className="absolute inset-0 h-full w-full" role="img" aria-label={t(`${spec.name} logo`, `Logo de ${spec.name}`)} />
    </div>
  );
}
