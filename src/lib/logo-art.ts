// The mark of a client's logo: a few vector shapes in a 100 x 100 box, drawn by the logo agent
// (designLogo in @/lib/agents) from the client's idea. What comes in is path data written by a
// model, so it is read here, letter by letter, before anything draws it: unknown commands, wild
// numbers and shapes off the page are refused.

export type LogoPart = {
  // SVG path data.
  d: string;
  // Line thickness, for a line; a filled shape has none.
  stroke?: number;
  // Shapes inside shapes are holes.
  rule?: "evenodd";
  // "main" takes the logo's accent color, "second" the color of the name.
  tone: "main" | "second";
};
export type LogoArt = { parts: LogoPart[]; box: Box4 };
type Box4 = [number, number, number, number];

const MAX_PARTS = 16;
const MAX_PATH = 3000;
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

type Seg = { cmd: string; args: number[] };

// The path's commands, or null when it isn't clean path data.
export function readPath(d: string): Seg[] | null {
  const segs: Seg[] = [];
  let i = 0;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  const number = (flag: boolean) => {
    skip();
    if (flag) {
      // The two flags of an arc may touch what follows ("a5 5 0 01 9 9").
      const c = d[i];
      if (c !== "0" && c !== "1") return null;
      i++;
      return Number(c);
    }
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(d.slice(i, i + 32));
    if (!m) return null;
    i += m[0].length;
    const n = Number(m[0]);
    return Number.isFinite(n) && Math.abs(n) <= 1000 ? n : null;
  };
  while (true) {
    skip();
    if (i >= d.length) break;
    let cmd = d[i++];
    const count = ARGS[cmd.toUpperCase()];
    if (count === undefined || (!segs.length && cmd.toUpperCase() !== "M")) return null;
    if (!count) {
      segs.push({ cmd, args: [] });
      continue;
    }
    let first = true;
    // Numbers can go on for several of the same command.
    while (first || /[-+.\d]/.test(d[i] ?? "")) {
      const args: number[] = [];
      for (let k = 0; k < count; k++) {
        const n = number(cmd.toUpperCase() === "A" && (k === 3 || k === 4));
        if (n === null) return null;
        args.push(n);
      }
      segs.push({ cmd, args });
      if (cmd === "M") cmd = "L";
      if (cmd === "m") cmd = "l";
      first = false;
      skip();
    }
  }
  return segs.length ? segs : null;
}

// Points along the path, close enough together to measure it.
export function pathPoints(segs: Seg[]): [number, number][] {
  const out: [number, number][] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  // The last control point, for the smooth curves (S and T).
  let ctrl = null as { kind: "C" | "Q"; x: number; y: number } | null;
  const STEPS = 24;
  for (const { cmd, args } of segs) {
    const rel = cmd !== cmd.toUpperCase();
    const at = (k: number, axis: 0 | 1) => args[k] + (rel ? (axis ? y : x) : 0);
    let next = null as typeof ctrl;
    switch (cmd.toUpperCase()) {
      case "M":
        [x, y] = [at(0, 0), at(1, 1)];
        [sx, sy] = [x, y];
        out.push([x, y]);
        break;
      case "L":
        [x, y] = [at(0, 0), at(1, 1)];
        out.push([x, y]);
        break;
      case "H":
        x = at(0, 0);
        out.push([x, y]);
        break;
      case "V":
        y = at(0, 1);
        out.push([x, y]);
        break;
      case "Z":
        [x, y] = [sx, sy];
        break;
      case "C":
      case "S": {
        const smooth = cmd.toUpperCase() === "S";
        const c1: [number, number] = smooth ? (ctrl?.kind === "C" ? [2 * x - ctrl.x, 2 * y - ctrl.y] : [x, y]) : [at(0, 0), at(1, 1)];
        const o = smooth ? 0 : 2;
        const c2: [number, number] = [at(o, 0), at(o + 1, 1)];
        const end: [number, number] = [at(o + 2, 0), at(o + 3, 1)];
        for (let s = 1; s <= STEPS; s++) {
          const t = s / STEPS;
          const u = 1 - t;
          out.push([0, 1].map((a) => u ** 3 * [x, y][a] + 3 * u * u * t * c1[a] + 3 * u * t * t * c2[a] + t ** 3 * end[a]) as [number, number]);
        }
        next = { kind: "C", x: c2[0], y: c2[1] };
        [x, y] = end;
        break;
      }
      case "Q":
      case "T": {
        const smooth = cmd.toUpperCase() === "T";
        const c: [number, number] = smooth ? (ctrl?.kind === "Q" ? [2 * x - ctrl.x, 2 * y - ctrl.y] : [x, y]) : [at(0, 0), at(1, 1)];
        const o = smooth ? 0 : 2;
        const end: [number, number] = [at(o, 0), at(o + 1, 1)];
        for (let s = 1; s <= STEPS; s++) {
          const t = s / STEPS;
          const u = 1 - t;
          out.push([0, 1].map((a) => u * u * [x, y][a] + 2 * u * t * c[a] + t * t * end[a]) as [number, number]);
        }
        next = { kind: "Q", x: c[0], y: c[1] };
        [x, y] = end;
        break;
      }
      case "A": {
        const end: [number, number] = [at(5, 0), at(6, 1)];
        out.push(...arcPoints([x, y], end, args));
        [x, y] = end;
        break;
      }
    }
    ctrl = next;
  }
  return out;
}

// An SVG arc, from its two ends (the specification's own conversion, appendix B.2.4).
function arcPoints(from: [number, number], to: [number, number], args: number[]): [number, number][] {
  let rx = Math.abs(args[0]);
  let ry = Math.abs(args[1]);
  if (!rx || !ry) return [to];
  const phi = (args[2] * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (from[0] - to[0]) / 2;
  const dy = (from[1] - to[1]) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  const grow = (px * px) / (rx * rx) + (py * py) / (ry * ry);
  if (grow > 1) {
    rx *= Math.sqrt(grow);
    ry *= Math.sqrt(grow);
  }
  const den = rx * rx * py * py + ry * ry * px * px;
  if (!den) return [to];
  const k = (args[3] === args[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const cxp = (k * rx * py) / ry;
  const cyp = (-k * ry * px) / rx;
  const cx = cos * cxp - sin * cyp + (from[0] + to[0]) / 2;
  const cy = sin * cxp + cos * cyp + (from[1] + to[1]) / 2;
  const start = Math.atan2((py - cyp) / ry, (px - cxp) / rx);
  let sweep = Math.atan2((-py - cyp) / ry, (-px - cxp) / rx) - start;
  if (args[4] && sweep < 0) sweep += 2 * Math.PI;
  if (!args[4] && sweep > 0) sweep -= 2 * Math.PI;
  return Array.from({ length: 32 }, (_, i) => {
    const a = start + (sweep * (i + 1)) / 32;
    return [cx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin, cy + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos];
  });
}

const round = (n: number) => Math.round(n * 100) / 100;

// The mark, ready to draw, or null when what came in can't be one.
export function cleanArt(raw: unknown): LogoArt | null {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { parts?: unknown }).parts) ? (raw as { parts: unknown[] }).parts : [];
  const parts: LogoPart[] = [];
  const box: Box4 = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of list.slice(0, MAX_PARTS) as Record<string, unknown>[]) {
    if (!p || typeof p !== "object" || typeof p.d !== "string") continue;
    const d = p.d.trim();
    const segs = d.length <= MAX_PATH ? readPath(d) : null;
    if (!segs) continue;
    const stroke = typeof p.stroke === "number" && p.stroke > 0 ? Math.min(24, Math.max(3, p.stroke)) : 0;
    const points = pathPoints(segs);
    const xs = points.map((q) => q[0]);
    const ys = points.map((q) => q[1]);
    const b: Box4 = [Math.min(...xs) - stroke / 2, Math.min(...ys) - stroke / 2, Math.max(...xs) + stroke / 2, Math.max(...ys) + stroke / 2];
    // Off the page, or a speck.
    if (!b.every(Number.isFinite) || b[0] < -30 || b[1] < -30 || b[2] > 130 || b[3] > 130 || (b[2] - b[0] < 0.5 && b[3] - b[1] < 0.5)) continue;
    parts.push({ d, tone: p.tone === "second" ? "second" : "main", ...(stroke ? { stroke } : {}), ...(p.rule === "evenodd" ? { rule: "evenodd" as const } : {}) });
    [box[0], box[1], box[2], box[3]] = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])];
  }
  if (!parts.length || box[2] - box[0] < 15 || box[3] - box[1] < 15) return null;
  return { parts, box: box.map(round) as Box4 };
}

// The mark as an SVG file, on a ground or on none. The parts are already clean, so nothing in
// them needs escaping.
export function artSvg(art: LogoArt, color: { main: string; second: string }, ground?: string) {
  const [x0, y0, x1, y1] = art.box;
  const side = Math.max(x1 - x0, y1 - y0) * 1.2;
  const x = round((x0 + x1 - side) / 2);
  const y = round((y0 + y1 - side) / 2);
  const s = round(side);
  const shapes = art.parts
    .map((p) => {
      const c = p.tone === "second" ? color.second : color.main;
      return p.stroke ? `<path d="${p.d}" fill="none" stroke="${c}" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${p.d}" fill="${c}"${p.rule ? ` fill-rule="${p.rule}"` : ""}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${s} ${s}" width="512" height="512">${ground ? `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${ground}"/>` : ""}${shapes}</svg>`;
}

// ---------------------------------------------------------------- colors

export function luminance(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// The same color, darkened just enough to read on white.
export function readsOnWhite(hex: string, least: number) {
  let out = hex;
  for (let i = 0; i < 40 && contrast(out, "#FFFFFF") < least; i++) {
    const v = parseInt(out.slice(1), 16);
    out = `#${[(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => Math.round(c * 0.95).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }
  return out;
}
