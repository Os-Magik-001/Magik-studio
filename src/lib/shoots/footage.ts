// The footage of a shoot, video by video: which folder of a Drive link belongs to which video,
// and where each video stands. Pure, so it can be tested and used on both sides.

// The state of one video's footage: nothing yet, some files, or all of it handed over.
export type DropState = "empty" | "some" | "done";

export const dropState = (v: { files: number; done: boolean }): DropState => (v.done ? "done" : v.files ? "some" : "empty");

// Words that say nothing about which video a folder is for.
const NOISE = new Set(["video", "videos", "vid", "reel", "reels", "clip", "clips", "footage", "rush", "rushes", "raw", "brut", "bruts", "images", "tournage", "shoot", "dossier", "folder", "the", "a", "an", "and", "of", "for", "to", "le", "la", "les", "l", "un", "une", "des", "de", "du", "d", "et", "en", "au", "aux", "pour", "sur", "no", "num", "numero"]);

const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !NOISE.has(w));

// The video's number in a folder's name: "2", "02 - Titre", "Video 2", "Vidéo #2 titre". Not a
// date ("2026-01-05") nor a number in the middle of a title ("Les 5 erreurs").
export function folderNumber(name: string): number | null {
  const s = plain(name).trim();
  if (/^\d{1,4}[-_. /]\d{1,2}[-_. /]\d{1,4}\b/.test(s)) return null;
  const m = s.match(/^(?:(?:video|vid|reel|clip|v)[\s_.#-]*(?:no?\.?\s*|numero\s*)?)?#?0*(\d{1,2})(?=$|[^a-z0-9])/);
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}

// How close a folder's name is to a video's title, 0 to 1: the shared words, against the
// shorter of the two.
function likeness(folder: string, title: string): number {
  const a = new Set(words(folder));
  const b = new Set(words(title));
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.min(a.size, b.size);
}

// Which video each folder is for: by title first, then by number, each video once. A folder
// nothing points to clearly is left for the person to choose (null).
export function matchFolders(folders: string[], videos: { id: string; title: string }[]): (string | null)[] {
  const out: (string | null)[] = folders.map(() => null);
  const taken = new Set<string>();
  const pairs = folders
    .flatMap((f, i) => videos.map((v, j) => ({ i, id: v.id, score: likeness(f, v.title) + (folderNumber(f) === j + 1 ? 0.25 : 0) })))
    .filter((p) => p.score >= 0.6)
    .sort((a, b) => b.score - a.score);
  for (const p of pairs) {
    if (out[p.i] || taken.has(p.id)) continue;
    // Two videos as likely as each other: not clear, the number (or the person) decides.
    if (pairs.some((q) => q.i === p.i && q.id !== p.id && !taken.has(q.id) && q.score === p.score)) continue;
    out[p.i] = p.id;
    taken.add(p.id);
  }
  folders.forEach((f, i) => {
    const v = videos[(folderNumber(f) ?? 0) - 1];
    if (!out[i] && v && !taken.has(v.id)) {
      out[i] = v.id;
      taken.add(v.id);
    }
  });
  return out;
}

// The name to give a video's folder in Drive: its number, then the start of its title.
export function folderName(index: number, title: string): string {
  const clean = title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  if (clean.length <= 42) return `${index + 1} - ${clean}`;
  const cut = clean.slice(0, 42);
  return `${index + 1} - ${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : 42).replace(/[\s,;:.–—-]+$/, "")}`;
}

// The next video still waiting for its footage, starting after this one and coming back around.
export function nextWaiting<V extends { id: string; done: boolean }>(videos: V[], after: string): V | null {
  const at = videos.findIndex((v) => v.id === after);
  const around = [...videos.slice(at + 1), ...videos.slice(0, Math.max(0, at))];
  return around.find((v) => !v.done) ?? null;
}
