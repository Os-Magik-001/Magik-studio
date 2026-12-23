import { l, type L } from "@/lib/i18n";

// What the editor's timeline shows, read from the cut the engine saved with a version
// (versions.edit_plan). Same arithmetic as the engine's timelineOf (engine/src/plan.ts): shots
// last whole frames, and a transition overlaps the two shots it joins.

export const EDIT_FPS = 30;

export type LaneId = "shots" | "text" | "graphics" | "sound";
export type TimelineItem = {
  id: string;
  lane: LaneId;
  // Seconds on the finished video.
  start: number;
  end: number;
  // What it is, for the person ("Title") and what it says ("27 layers").
  kind: L;
  text: string;
  // Stacked under the items it overlaps.
  row: number;
  // A sound effect: a moment more than a stretch.
  point?: boolean;
};
export type EditTimeline = { length: number; items: TimelineItem[]; rows: Record<LaneId, number> };

const n = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const s = (v: unknown) => (typeof v === "string" ? v : "");
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown) => (Array.isArray(v) ? v.map(rec) : []);

const TEXT: Record<string, L> = { caption: l("Subtitle", "Sous-titre"), label: l("Small text", "Petit texte"), boxed: l("Banner", "Bandeau") };
const GRAPHIC: Record<string, L> = {
  comment_cta: l("Comment bubble", "Bulle de commentaire"),
  follow_pill: l("Follow button", "Bouton Suivre"),
  progress_bar: l("Progress bar", "Barre de progression"),
  counter: l("Counter", "Compteur"),
  emoji: l("Emoji", "Emoji"),
  circle: l("Circle", "Cercle"),
};
const MOTION: Record<string, L> = {
  character_intro: l("3D intro", "Présentation 3D"),
  cast_lineup: l("3D line-up", "Équipe en 3D"),
  title_3d: l("3D title", "Titre 3D"),
  stat_card: l("3D number", "Chiffre 3D"),
  lower_third_3d: l("3D name", "Nom 3D"),
  phone_3d: l("3D phone", "Téléphone 3D"),
  browser_3d: l("3D browser", "Navigateur 3D"),
  pill_flow: l("Steps", "Étapes"),
  kinetic_type: l("Moving words", "Mots animés"),
  logo_reveal: l("Logo", "Logo"),
};
const SOUND: Record<string, L> = {
  whoosh: l("Whoosh", "Souffle"),
  pop: l("Pop", "Pop"),
  hit: l("Hit", "Impact"),
  riser: l("Riser", "Montée"),
  click: l("Click", "Clic"),
  ding: l("Ding", "Ding"),
};

const overlap = (t: unknown) => (s(rec(t).type) && rec(t).type !== "cut" ? n(rec(t).seconds) : 0);

export function editTimeline(plan: unknown): EditTimeline | null {
  const p = rec(plan);
  const segments = list(p.segments);
  if (!segments.length) return null;
  const items: Omit<TimelineItem, "row">[] = [];

  let t = 0;
  segments.forEach((seg, i) => {
    const hold = n(seg.hold);
    const length = Math.max(1, Math.round((hold > 0 ? hold : (n(seg.end) - n(seg.start)) / (n(seg.speed, 1) || 1)) * EDIT_FPS)) / EDIT_FPS;
    const start = i === 0 ? 0 : t - overlap(seg.transition_in);
    t = start + length;
    items.push({ id: `shot-${i}`, lane: "shots", start, end: t, kind: l(`Shot ${i + 1}`, `Plan ${i + 1}`), text: s(seg.say) });
  });
  const card = rec(p.end_card);
  if (card.include) {
    const start = t - overlap(card.transition);
    t = start + n(card.seconds, 1.5);
    items.push({ id: "end-card", lane: "shots", start, end: t, kind: l("End card", "Carton de fin"), text: s(card.headline) });
  }
  const length = t;

  list(p.on_screen_text).forEach((x, i) => items.push({ id: `text-${i}`, lane: "text", start: n(x.start), end: n(x.end), kind: TEXT[s(x.style)] ?? l("Title", "Titre"), text: s(x.text).replace(/\s+/g, " ") }));
  if (rec(p.captions).mode === "auto") items.push({ id: "captions", lane: "text", start: 0, end: length - (card.include ? n(card.seconds, 1.5) : 0), kind: l("Captions", "Sous-titres"), text: "" });

  list(p.overlays).forEach((x, i) => {
    const long = Math.max(0.2, n(x.end) - n(x.start));
    items.push({ id: `overlay-${i}`, lane: "graphics", start: n(x.at), end: n(x.at) + long, kind: x.kind === "card" ? l("Floating image", "Image flottante") : l("B-roll", "Plan de coupe"), text: "" });
  });
  list(p.motion).forEach((x, i) => items.push({ id: `motion-${i}`, lane: "graphics", start: n(x.start), end: n(x.end), kind: MOTION[s(x.template)] ?? l("Animation", "Animation"), text: s(x.title) || list(x.lines).join(" ") }));
  list(p.graphics).forEach((x, i) => items.push({ id: `graphic-${i}`, lane: "graphics", start: n(x.start), end: n(x.end), kind: GRAPHIC[s(x.kind)] ?? l("Graphic", "Graphique"), text: s(x.text).replace("|", " → ") }));

  const music = rec(p.music);
  if (s(music.track)) {
    const sections = list(music.sections);
    const at = n(music.at);
    (sections.length ? sections : [{ start: Math.max(0, at), end: length }]).forEach((x, i) => items.push({ id: `music-${i}`, lane: "sound", start: n(x.start), end: Math.min(length, n(x.end, length)), kind: l("Music", "Musique"), text: "" }));
  }
  list(p.sfx).forEach((x, i) => items.push({ id: `sfx-${i}`, lane: "sound", start: n(x.at), end: n(x.at) + 0.35, kind: SOUND[s(x.kind)] ?? l("Sound effect", "Effet sonore"), text: "", point: true }));

  // Each lane packs its items into as few rows as they need.
  const rows: Record<LaneId, number> = { shots: 1, text: 0, graphics: 0, sound: 0 };
  const packed: TimelineItem[] = [];
  for (const lane of ["shots", "text", "graphics", "sound"] as const) {
    const ends: number[] = [];
    for (const x of items.filter((i) => i.lane === lane && i.start < length && i.end > i.start).sort((a, b) => a.start - b.start || b.end - a.end)) {
      const end = Math.min(x.end, length);
      // Shots only overlap by their transition: one row, always.
      let row = lane === "shots" ? 0 : ends.findIndex((e) => e <= x.start + 0.001);
      if (row < 0) row = ends.length;
      ends[row] = end;
      packed.push({ ...x, start: Math.max(0, x.start), end, row });
    }
    if (lane !== "shots") rows[lane] = ends.length;
  }
  return { length, items: packed, rows };
}

// What the engine saves with a version for the editor (versions.preview): a sheet of small
// frames, the sound's peaks (0 to 100), and a copy of the picture without text for covers.
export type Preview = {
  fps: number;
  duration: number;
  strip: { path: string; cols: number; count: number; every: number; w: number; h: number } | null;
  peaks: number[];
  clean: string | null;
};
export function parsePreview(v: unknown): Preview | null {
  const p = rec(v);
  if (!n(p.duration)) return null;
  const strip = rec(p.strip);
  return {
    fps: n(p.fps, EDIT_FPS),
    duration: n(p.duration),
    strip: s(strip.path) && n(strip.count) > 0 && n(strip.cols) > 0 && n(strip.every) > 0 ? { path: s(strip.path), cols: n(strip.cols), count: n(strip.count), every: n(strip.every), w: n(strip.w, 90), h: n(strip.h, 160) } : null,
    peaks: Array.isArray(p.peaks) ? p.peaks.map((x) => Math.max(0, Math.min(100, n(x)))).slice(0, 4000) : [],
    clean: s(p.clean) || null,
  };
}

// 00:12:08: minutes, seconds, frames.
export function frameCode(frame: number, fps = EDIT_FPS) {
  const f = Math.max(0, Math.round(frame));
  const total = Math.floor(f / fps);
  const two = (x: number) => String(x).padStart(2, "0");
  return `${two(Math.floor(total / 60))}:${two(total % 60)}:${two(Math.floor(f % fps))}`;
}
