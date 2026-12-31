// Mass clipping: what is asked for (clip_projects.settings) and what a clip keeps (clips.cut).
// The engine reads the same shapes (engine/src/clips/settings.ts).

export const LENGTHS = ["auto", "short", "medium", "long"] as const;
export type Length = (typeof LENGTHS)[number];
export type ClipSettings = {
  // null: every good one.
  count: number | null;
  length: Length;
  look: string;
  titles: boolean;
  versions: number;
  pace: "natural" | "tight";
  framing: "auto" | "speaker" | "split" | "window";
  language: string;
  notes: string;
  label: string | null;
};
export const FRAMINGS = ["auto", "speaker", "split", "window"] as const;
export const PACES = ["natural", "tight"] as const;

export const COUNT_MAX = 60;

const oneOf = <T extends string>(all: readonly T[], v: unknown, otherwise: T): T => (all.includes(v as T) ? (v as T) : otherwise);

export function readSettings(stored: unknown): ClipSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const count = Math.round(Number(s.count));
  return {
    count: s.count !== null && s.count !== undefined && count >= 1 && count <= COUNT_MAX ? count : null,
    length: oneOf(LENGTHS, s.length, "auto"),
    look: typeof s.look === "string" ? s.look : "auto",
    titles: s.titles !== false,
    versions: Math.min(3, Math.max(1, Math.round(Number(s.versions)) || 1)),
    pace: oneOf(PACES, s.pace, "natural"),
    framing: oneOf(FRAMINGS, s.framing, "auto"),
    language: typeof s.language === "string" && /^(auto|[a-z]{2})$/.test(s.language) ? s.language : "auto",
    notes: typeof s.notes === "string" ? s.notes.slice(0, 2000) : "",
    label: typeof s.label === "string" && s.label.trim() ? s.label.trim().slice(0, 40) : null,
  };
}

// The words a clip keeps: runs of the talk's words, in the order they play. The first `opening` of
// them are the line shown before the clip starts.
export type Range = [number, number];
export type ClipCut = {
  ranges: Range[];
  opening: number;
  highlight: string[];
  tone: string;
  picture: "people" | "screen";
  // Who says which words, for the camera: written by the engine, kept as it is.
  voices?: [number, number, string][];
  // What to verify before posting (an accusation, a figure, a name).
  check?: string;
  look?: string;
  // "filmed": the colours stay as they were filmed; otherwise a dull picture is put right.
  colour?: "filmed";
  pace?: ClipSettings["pace"];
  framing?: ClipSettings["framing"];
};

export function readCut(stored: unknown): ClipCut {
  const c = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const ranges = (Array.isArray(c.ranges) ? c.ranges : []).filter((r): r is Range => Array.isArray(r) && r.length === 2 && r.every(Number.isInteger) && r[0] >= 0 && r[1] >= r[0]);
  return {
    ranges,
    opening: Math.min(Math.max(0, Math.round(Number(c.opening)) || 0), Math.max(0, ranges.length - 1)),
    highlight: (Array.isArray(c.highlight) ? c.highlight : []).filter((w): w is string => typeof w === "string"),
    tone: typeof c.tone === "string" ? c.tone : "informative",
    picture: c.picture === "screen" ? "screen" : "people",
    ...(Array.isArray(c.voices) && c.voices.length ? { voices: c.voices as [number, number, string][] } : {}),
    ...(typeof c.check === "string" && c.check.trim() ? { check: c.check.trim().slice(0, 300) } : {}),
    ...(typeof c.look === "string" ? { look: c.look } : {}),
    ...(c.colour === "filmed" ? { colour: "filmed" as const } : {}),
    ...(PACES.includes(c.pace as never) ? { pace: c.pace as ClipSettings["pace"] } : {}),
    ...(FRAMINGS.includes(c.framing as never) ? { framing: c.framing as ClipSettings["framing"] } : {}),
  };
}

// The sites a video can be taken from by its link. The engine checks the same list before it
// opens anything (engine/src/clips/source.ts).
const SITES = ["youtube.com", "youtu.be", "vimeo.com", "twitch.tv", "kick.com", "loom.com"];
export function onlineVideo(link: string): string | null {
  try {
    const url = new URL(link.trim());
    const host = url.hostname.toLowerCase().replace(/^(www|m|music|player)\./, "");
    return url.protocol === "https:" && !url.username && !url.port && SITES.includes(host) ? url.href : null;
  } catch {
    return null;
  }
}
