// The words on a clip: its title, its captions and the mention of a paid partnership, drawn frame
// by frame on the front layer (graphics.ts). Five looks measured on the clips of the big podcasts
// (see engine/skills/clip-titles-and-posts), and the client's own with their fonts and colours.
//
// What they share: the title is there on the first frame and leaves on a cut; captions are whole
// phrases that come and go with the voice, without bounces; one word in colour at most.

import type { SKRSContext2D } from "@napi-rs/canvas";
import type { Painter } from "../graphics.ts";
import { canvasFont, readableOn, TYPEFACES, type FontRole, type Typography } from "../typefaces.ts";
import { isSmall, linesOf, phrasesOf, plain, type Phrase, type Word } from "./phrases.ts";

type Ctx = SKRSContext2D;

export const LOOKS = ["clean", "headline", "quiet", "magazine", "poster"] as const;
export type LookId = (typeof LOOKS)[number] | "auto";

const face = <R extends FontRole>(role: R, id: keyof (typeof TYPEFACES)[R] & string, heavy = false) => {
  const f = (TYPEFACES[role] as unknown as Record<string, { heavy?: string }>)[id];
  return (size: number) => `${Math.round(size)}px "Magik ${role} ${id}${heavy && f.heavy ? " heavy" : ""}", "Apple Color Emoji", sans-serif`;
};
type Font = (size: number) => string;

type Look = {
  caption: {
    font: Font;
    size: number;
    // Room between letters, in shares of the size.
    tracking: number;
    leading: number;
    upper: boolean;
    // Characters a screen aims for, and never passes.
    chars: number;
    most: number;
    words: number;
    y: number;
    color: string;
    // The word that matters: its colour, and its own face.
    key: { color: string; font?: Font; grow?: number } | null;
    // `chunks`: two lines, the one being said in the key colour. `build`: words come as they are said.
    way: "phrase" | "chunks" | "build";
    stops: boolean;
  };
  title: {
    font: Font;
    size: number;
    tracking: number;
    upper: boolean;
    ink: string;
    // `lines`: a box hugging each line. `block`: one rounded box.
    box: { kind: "lines" | "block"; color: string; radius: number };
    accent: { color: string; font?: Font } | null;
  };
};


const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const colourful = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c) > 60;
};
const HEX = /^#[0-9a-f]{6}$/i;

// The brand's colour that reads on a picture, or the look's own. Never plain yellow: it is what
// every automatic tool writes with.
const bright = (colors: string[], own: string) => colors.find((c) => HEX.test(c) && colourful(c) && luminance(c) > 0.3) ?? own;
const OWN: Record<string, string> = { headline: "#F3C15F", magazine: "#F4D9A6", poster: "#FF7A45" };

export function lookFor(id: string, brand: { colors: string[]; typography?: Typography | null }): Look {
  const type = brand.typography;
  const key = type && luminance(type.colors.highlight) > 0.3 ? type.colors.highlight : bright(brand.colors, OWN[id] ?? "#F4D9A6");
  const clean: Look = {
    caption: { font: face("text", "inter", true), size: 66, tracking: -0.028, leading: 1.16, upper: false, chars: 19, most: 34, words: 6, y: 0.665, color: "#FFFFFF", key: null, way: "phrase", stops: false },
    title: { font: face("text", "inter", true), size: 66, tracking: -0.032, upper: false, ink: "#0B0B0C", box: { kind: "lines", color: "#FFFFFF", radius: 12 }, accent: null },
  };
  if (id === "headline")
    return {
      caption: { ...clean.caption, font: face("text", "montserrat", true), size: 62, tracking: -0.012, leading: 1.14, upper: true, chars: 24, most: 36, words: 7, key: { color: key }, way: "chunks" },
      title: { font: face("title", "barlow"), size: 98, tracking: 0, upper: true, ink: "#FFFFFF", box: { kind: "block", color: "#0C0C0E", radius: 26 }, accent: { color: key } },
    };
  if (id === "quiet")
    return {
      caption: { ...clean.caption, font: face("text", "inter"), size: 48, tracking: -0.014, leading: 1.26, chars: 30, most: 54, words: 9, y: 0.7, key: null, way: "phrase", stops: true },
      title: { font: face("text", "lora"), size: 58, tracking: -0.01, upper: false, ink: "#121214", box: { kind: "block", color: "#FAF7F0", radius: 6 }, accent: null },
    };
  if (id === "magazine")
    return {
      caption: { ...clean.caption, font: face("text", "dmsans"), size: 62, tracking: -0.03, leading: 1.02, chars: 18, most: 34, words: 6, y: 0.655, key: { color: key, font: face("accent", "playfair"), grow: 1.72 }, way: "build", stops: false },
      title: { font: face("text", "dmsans", true), size: 66, tracking: -0.03, upper: false, ink: "#FFFFFF", box: { kind: "lines", color: "#0C0C0E", radius: 4 }, accent: { color: key, font: face("accent", "playfair") } },
    };
  if (id === "poster")
    return {
      caption: { ...clean.caption, font: face("title", "anton"), size: 72, tracking: 0.008, leading: 1.16, upper: true, chars: 20, most: 34, words: 6, y: 0.655, key: { color: key }, way: "phrase", stops: false },
      title: { font: face("title", "anton"), size: 92, tracking: 0.002, upper: true, ink: "#0B0B0C", box: { kind: "lines", color: key, radius: 0 }, accent: null },
    };
  // The client's own fonts and colours, laid out like the clean look.
  if (id === "auto" && type) {
    const text = (heavy: boolean) => (size: number) => canvasFont(type, "text", size, heavy);
    const paper = type.colors.background;
    return {
      caption: { ...clean.caption, font: text(true), size: 62, tracking: -0.02, color: luminance(type.colors.text) > 0.45 ? type.colors.text : "#FFFFFF", key: { color: key } },
      title: { font: (size) => canvasFont(type, "title", size), size: 76, tracking: 0, upper: true, ink: readableOn(paper, type.colors.title), box: { kind: "lines", color: paper, radius: 10 }, accent: luminance(readableOn(paper, type.colors.accent)) === luminance(type.colors.accent) ? { color: type.colors.accent } : null },
    };
  }
  return id === "auto" && brand.colors.length ? { ...clean, caption: { ...clean.caption, key: { color: key } } } : clean;
}

// ---------------------------------------------------------------- where things go

export type Scene = {
  words: Word[];
  length: number;
  // The kinds of framing over time: under two people one above the other the captions go on the
  // line between them; around a whole picture they go under it.
  frames: { start: number; end: number; kind: "fill" | "split" | "window"; box?: { top: number; bottom: number } }[];
  // The camera changes a title can leave on.
  cuts: number[];
  title: string | null;
  accent: string | null;
  highlight: string[];
  // How light the picture is behind the captions, 0 to 1.
  behind?: number;
  // Written small at the top from the start: who paid.
  label: string | null;
};

const W = 1080;
const H = 1920;
// Nothing wider: the buttons of the apps are on the right.
const WIDE = 800;

// How long a title is read, then the first camera change after it.
export function titleUntil(title: string, scene: Pick<Scene, "cuts" | "length" | "frames">): number {
  if (scene.frames.length && scene.frames.every((f) => f.kind === "window")) return scene.length;
  const read = Math.min(4.6, Math.max(2.5, 1.1 + title.split(/\s+/).length * 0.3));
  const cut = scene.cuts.find((c) => c >= read - 0.2 && c <= read + 1.1);
  return Math.min(scene.length, cut ?? read);
}

type Piece = { text: string; key: boolean; word: Word; small: boolean };
type Row = { pieces: Piece[]; width: number; height: number };

function shade(ctx: Ctx, blur: number, alpha: number, down = 0) {
  ctx.shadowColor = `rgba(0,0,0,${alpha})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = down;
}
const unshade = (ctx: Ctx) => {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
};
const track = (ctx: Ctx, size: number, share: number) => {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(size * share).toFixed(2)}px`;
};

export function clipPainter(look: Look, scene: Scene): Painter {
  const c = look.caption;
  const phrases = phrasesOf(scene.words, { chars: c.chars, most: c.most, words: c.words });
  // "impôt" is the word to colour, whether the voice said "l'impôt" or "d'impôt".
  const bare = (w: string) => plain(w).replace(/^(?:l|d|j|m|t|s|c|n|qu|jusqu|lorsqu|puisqu)'(?=.)/, "");
  const wanted = new Set(scene.highlight.flatMap((w) => w.split(/\s+/)).map(bare).filter((w) => w && !isSmall(w)));
  const until = scene.title ? titleUntil(scene.title, scene) : 0;
  const frameAt = (t: number) => scene.frames.find((f) => t >= f.start - 0.001 && t < f.end) ?? scene.frames.at(-1) ?? { start: 0, end: scene.length, kind: "fill" as const };
  const laid = new Map<Phrase, { rows: Row[]; height: number; size: number }>();
  let title: { rows: { text: Run[]; width: number }[]; size: number; line: number; height: number } | null = null;

  // ---- the title

  type Run = { text: string; accent: boolean };
  const layTitle = (ctx: Ctx) => {
    if (title || !scene.title) return title;
    const t = look.title;
    const text = t.upper ? scene.title.toLocaleUpperCase() : scene.title;
    const marks = new Set((t.accent && scene.accent ? scene.accent.split(/\s+/) : []).map(plain));
    const words = text.split(/\s+/).filter(Boolean).map((w) => ({ text: w, accent: marks.size > 0 && marks.has(plain(w)) }));
    let size = t.size;
    const fontOf = (accent: boolean) => (accent && t.accent?.font ? t.accent.font(size * 1.08) : t.font(size));
    const width = (ws: Run[]) => {
      track(ctx, size, t.tracking);
      return ws.reduce((n, w, i) => {
        ctx.font = fontOf(w.accent);
        return n + ctx.measureText(w.text).width + (i ? ctx.measureText(" ").width : 0);
      }, 0);
    };
    let rows = linesOf(words, width, WIDE - 60);
    for (let i = 0; i < 12 && rows.some((r) => width(r) > WIDE - 60); i++) {
      size *= 0.95;
      rows = linesOf(words, width, WIDE - 60, i > 3 ? 3 : 2);
    }
    const line = size * (t.box.kind === "lines" ? 1.32 : t.upper ? 1.08 : 1.2);
    const pad = t.box.kind === "block" ? size * 0.62 : 0;
    title = { rows: rows.map((r) => ({ text: r, width: width(r) })), size, line, height: rows.length * line + pad };
    track(ctx, size, 0);
    return title;
  };

  const drawTitle = (ctx: Ctx, middle: number) => {
    const t = look.title;
    const { rows, size, line, height } = title!;
    const top = middle - height / 2;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.save();
    ctx.fillStyle = t.box.color;
    shade(ctx, 34, 0.3, 8);
    if (t.box.kind === "block") {
      const wide = Math.max(...rows.map((r) => r.width)) + size * 1.1;
      ctx.beginPath();
      ctx.roundRect(W / 2 - wide / 2, top, wide, height, t.box.radius);
      ctx.fill();
      unshade(ctx);
    } else {
      // The boxes touch: one shadow for all of them, then the boxes.
      const boxes = () =>
        rows.forEach((r, i) => {
          ctx.beginPath();
          const pad = size * 0.3;
          ctx.roundRect(W / 2 - r.width / 2 - pad, top + i * line - 0.5, r.width + pad * 2, line + 1, t.box.radius);
          ctx.fill();
        });
      boxes();
      unshade(ctx);
      boxes();
    }
    track(ctx, size, t.tracking);
    rows.forEach((r, i) => {
      let x = W / 2 - r.width / 2;
      ctx.font = t.font(size);
      const cap = ctx.measureText("H").actualBoundingBoxAscent;
      const y = top + (t.box.kind === "block" ? size * 0.31 : 0) + i * line + line / 2 + cap / 2;
      r.text.forEach((w, k) => {
        ctx.font = w.accent && t.accent?.font ? t.accent.font(size * 1.08) : t.font(size);
        if (k) x += ctx.measureText(" ").width;
        ctx.fillStyle = w.accent && t.accent ? t.accent.color : t.ink;
        ctx.fillText(w.text, x, y);
        x += ctx.measureText(w.text).width;
      });
    });
    track(ctx, size, 0);
    ctx.restore();
  };

  // ---- the captions

  const keyIn = (p: Phrase): Set<Word> => {
    if (!c.key) return new Set();
    const strong = p.words.filter((w) => wanted.has(bare(w.text)));
    return new Set(c.way === "build" ? strong.slice(0, 1) : strong.slice(0, 2));
  };

  const lay = (ctx: Ctx, p: Phrase) => {
    const known = laid.get(p);
    if (known) return known;
    const keys = keyIn(p);
    const pieces = p.words.map((w): Piece => {
      let text = w.text;
      if (!c.stops) text = text.replace(/[.,;:…]+(["»”)]*)$/, "$1");
      else text = text.replace(/\.$/, "");
      return { text: c.upper ? text.toLocaleUpperCase() : text, key: keys.has(w), word: w, small: isSmall(w.text) };
    });
    let size = c.size;
    const fontOf = (x: Piece) => (x.key && c.key?.font ? c.key.font(size * (c.key.grow ?? 1)) : c.font(size));
    const width = (ws: Piece[]) => {
      track(ctx, size, c.tracking);
      return ws.reduce((n, x, i) => {
        ctx.font = fontOf(x);
        const w = ctx.measureText(x.text).width;
        ctx.font = c.font(size);
        return n + w + (i ? ctx.measureText(" ").width : 0);
      }, 0);
    };
    let rows: Piece[][];
    const own = c.way === "build" ? pieces.findIndex((x) => x.key) : -1;
    for (let i = 0; ; i++) {
      // The key word has its line, what is said before it above, what comes after below.
      if (own >= 0) rows = [pieces.slice(0, own), [pieces[own]], pieces.slice(own + 1)].filter((r) => r.length);
      else rows = linesOf(pieces, width, WIDE, 2);
      if (i > 11 || rows.every((r) => width(r) <= WIDE)) break;
      size *= 0.95;
    }
    const done = {
      size,
      rows: rows.map((r) => ({ pieces: r, width: width(r), height: size * c.leading * (r.some((x) => x.key && c.key?.grow) ? (c.key!.grow! * 0.93) : 1) })),
      height: 0,
    };
    done.height = done.rows.reduce((n, r) => n + r.height, 0);
    track(ctx, size, 0);
    laid.set(p, done);
    return done;
  };

  const drawPhrase = (ctx: Ctx, p: Phrase, t: number, middle: number) => {
    const { rows, size, height } = lay(ctx, p);
    const said = p.words.findLastIndex((w) => w.start <= t + 0.04);
    const now = rows.findIndex((r) => r.pieces.some((x) => x.word === p.words[Math.max(0, said)]));
    ctx.save();
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    // Two shadows: a wide soft one that darkens the picture around, a tight one that draws the edge.
    // Over a white shirt or a pale wall, more of both.
    const behind = scene.behind ?? 0;
    for (const pass of behind > 0.62 ? [0, 0, 0, 1, 1] : behind > 0.45 ? [0, 0, 1, 1] : [0, 1]) {
      let y = middle - height / 2;
      rows.forEach((r, i) => {
        track(ctx, size, c.tracking);
        ctx.font = c.font(size);
        const space = ctx.measureText(" ").width;
        const key = r.pieces.some((x) => x.key && c.key?.grow);
        const big = key ? size * c.key!.grow! : size;
        ctx.font = key ? c.key!.font!(big) : c.font(size);
        const cap = ctx.measureText("H").actualBoundingBoxAscent;
        const base = y + r.height / 2 + cap / 2;
        let x = W / 2 - r.width / 2;
        for (const [k, piece] of r.pieces.entries()) {
          if (k) x += space;
          ctx.font = piece.key && c.key?.font ? c.key.font(big) : c.font(size);
          const wide = ctx.measureText(piece.text).width;
          const heard = c.way !== "build" || p.words.indexOf(piece.word) <= Math.max(0, said);
          if (heard) {
            shade(ctx, pass ? size * 0.09 : size * 0.62, pass ? 0.5 : 0.62, pass ? size * 0.03 : size * 0.04);
            ctx.fillStyle = c.way === "chunks" ? (i === now && rows.length > 1 ? c.key!.color : c.color) : piece.key && c.key ? c.key.color : c.color;
            ctx.fillText(piece.text, x, base);
          }
          x += wide;
        }
        y += r.height;
      });
    }
    unshade(ctx);
    track(ctx, size, 0);
    ctx.restore();
    return c.way === "build" ? said : c.way === "chunks" ? now : 0;
  };

  // ---- the mention

  const drawLabel = (ctx: Ctx, top: number) => {
    const size = 34;
    ctx.save();
    ctx.font = face("text", "inter")(size);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const wide = ctx.measureText(scene.label!).width;
    ctx.fillStyle = "rgba(10,10,12,0.72)";
    ctx.beginPath();
    ctx.roundRect(W / 2 - wide / 2 - 26, top, wide + 52, 66, 33);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(scene.label!, W / 2 - wide / 2, top + 33 + ctx.measureText("H").actualBoundingBoxAscent / 2);
    ctx.restore();
  };

  return {
    paint(ctx, t) {
      const keys: string[] = [];
      const frame = frameAt(t);
      const titled = !!scene.title && t < until;
      const box = titled ? layTitle(ctx) : null;
      const phrase = phrases.findIndex((p) => t >= p.start && t < p.end);
      const p = phrases[phrase];
      const block = p ? lay(ctx, p) : null;
      // Both on screen: the title keeps the captions' place, and the captions sit above it.
      const gap = 30;
      let [titleY, textY] = [c.y * H, c.y * H];
      if (frame.kind === "split") {
        const all = (box?.height ?? 0) + (box ? gap + 2 * c.size * c.leading : 0);
        titleY = H / 2 + (box ? all / 2 - box.height / 2 : 0);
        textY = box ? titleY - box.height / 2 - gap - (block?.height ?? 0) / 2 : H / 2;
      } else if (frame.kind === "window" && frame.box) {
        titleY = Math.max(232 + (box?.height ?? 0) / 2, frame.box.top - gap - 16 - (box?.height ?? 0) / 2);
        textY = Math.min(H * 0.74, frame.box.bottom + gap + 24 + Math.max(c.size * c.leading, (block?.height ?? 0) / 2));
      } else if (box) {
        titleY = 0.672 * H;
        textY = titleY - box.height / 2 - gap - (block?.height ?? 0) / 2;
      }
      if (box) {
        drawTitle(ctx, titleY);
        keys.push(`t${Math.round(titleY)}`);
      }
      if (p) keys.push(`c${phrase}:${Math.round(textY)}:${drawPhrase(ctx, p, t, textY)}`);
      if (scene.label && t < Math.min(6, scene.length)) {
        const top = box && frame.kind === "window" && frame.box ? frame.box.top + 30 : 252;
        drawLabel(ctx, top);
        keys.push(`l${Math.round(top)}`);
      }
      return keys.join("|");
    },
  };
}
