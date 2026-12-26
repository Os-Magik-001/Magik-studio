import type { EditPlan, ShotFrame } from "../plan.ts";
import type { Brand } from "../render.ts";
import type { Painter } from "../graphics.ts";
import { clipPainter, lookFor, type Scene } from "./type.ts";

// What a clip wears: its look (type.ts), where a whole picture is set in the tall frame, and the
// mention of who paid for it.
export type Dress = {
  brand: Brand;
  window: (ratio: number, frame: { focus: { x: number; y: number }; span?: number }) => Extract<ShotFrame, { kind: "window" }>;
  painter: (scene: Omit<Scene, "label" | "frames" | "cuts">, plan: EditPlan, shots: { seg: EditPlan["segments"][number]; start: number; end: number }[]) => Painter;
};

// The words the law asks for on a paid clip, in the language of the clip.
const paid = (label: string | null, language: string) => (label === null ? null : label !== "auto" ? label : language.startsWith("fr") ? "Partenariat rémunéré" : "Paid partnership");

export function dressOf(look: string, brand: Brand, o: { label: string | null; language: string }): Dress {
  const drawn = lookFor(look, brand);
  const label = paid(o.label, o.language);
  return {
    brand,
    // People: about a square around them, more of the width only when they need it (a wide picture
    // small on black is the mark of an automatic clip). A slide or a screen keeps its whole width.
    window: (ratio, { focus, span }) => {
      const high = (share: number) => 1080 / (ratio * share) / 1920;
      const height = Math.min(0.58, Math.max(high(1), span === undefined ? 0 : high(Math.min(1, span / 0.9))));
      return { kind: "window", y: Math.max(0.42, 0.23 + height / 2), height, background: "#0C0C0E", focus };
    },
    painter: (scene, _plan, shots) =>
      clipPainter(drawn, {
        ...scene,
        label,
        frames: shots.map((s) => {
          const f = s.seg.frame;
          if (f?.kind === "window") return { start: s.start, end: s.end, kind: "window" as const, box: { top: (f.y - f.height / 2) * 1920, bottom: (f.y + f.height / 2) * 1920 } };
          return { start: s.start, end: s.end, kind: f?.kind === "split" ? ("split" as const) : ("fill" as const) };
        }),
        cuts: shots.slice(1).map((s) => s.start),
      }),
  };
}

// The picture that stands for a clip: early, while its title is up.
export const posterAt = (seconds: number) => Math.min(1.1, seconds / 2);
