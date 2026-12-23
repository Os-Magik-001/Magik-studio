"use client";

import { useEffect, useState } from "react";

// A sheet of small frames for the timeline. The engine saves one with each version; for a video
// that came without, the browser draws a small one from the file itself.

export type Strip = { url: string; cols: number; count: number; every: number; w: number; h: number };

const FRAMES = 20;

export function useMadeStrip(videoUrl: string | null, duration: number, aspect: number): Strip | null {
  const file = videoUrl?.split("?")[0] ?? null;
  const [made, setMade] = useState<{ file: string; strip: Strip } | null>(null);
  useEffect(() => {
    if (!videoUrl || !file || !duration || made?.file === file) return;
    let live = true;
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = videoUrl;
    const h = 108;
    const w = Math.round(h * aspect);
    const canvas = document.createElement("canvas");
    canvas.width = w * FRAMES;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const every = duration / FRAMES;
    let i = 0;
    const next = () => (v.currentTime = Math.min(duration - 0.05, (i + 0.5) * every));
    v.onloadeddata = next;
    v.onseeked = () => {
      if (!live || !ctx) return;
      ctx.drawImage(v, i * w, 0, w, h);
      if (++i < FRAMES) return next();
      canvas.toBlob(
        (blob) => {
          if (live && blob) setMade({ file, strip: { url: URL.createObjectURL(blob), cols: FRAMES, count: FRAMES, every, w, h } });
        },
        "image/jpeg",
        0.7,
      );
    };
    return () => {
      live = false;
      v.onseeked = v.onloadeddata = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [videoUrl, file, duration, aspect, made?.file]);
  return made?.file === file ? made.strip : null;
}
