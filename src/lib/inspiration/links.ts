import { l, type L } from "../i18n.ts";

// A client's inspiration, as typed or pasted: a creator (a name, an @handle or a profile link)
// or a reference video (an Instagram or TikTok link). Pure, shared by the server and the
// browser: only instagram.com and tiktok.com addresses are ever accepted.

export type InspirationPlatform = "instagram" | "tiktok";
export type InspirationKind = "creator" | "video";

// What the screens get for each saved item.
export type InspirationItem = {
  id: string;
  kind: InspirationKind;
  platform: InspirationPlatform;
  url: string;
  handle: string | null;
  name: string | null;
  picture: string | null;
  thumbnail: string | null;
  title: string | null;
  note: string | null;
};

// A creator as a search finds them. `found`: the platform confirmed the account exists.
export type CreatorHit = { platform: InspirationPlatform; handle: string; name: string | null; picture: string | null; followers: number | null; found: boolean };

const IG_HANDLE = /^(?!\.)(?!.*\.\.)[a-z0-9._]{1,30}(?<!\.)$/;
const TT_HANDLE = /^[a-z0-9._]{2,24}$/;
// Instagram paths that aren't profiles.
const IG_RESERVED = new Set(["p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "about", "developer", "legal", "web", "api", "s", "challenge"]);

export const validHandle = (platform: InspirationPlatform, h: string) => (platform === "instagram" ? IG_HANDLE : TT_HANDLE).test(h);

export const profileUrl = (platform: InspirationPlatform, handle: string) => (platform === "instagram" ? `https://www.instagram.com/${handle}/` : `https://www.tiktok.com/@${handle}`);

// A typed address without its scheme ("instagram.com/x") still counts as a link.
function asUrl(input: string): URL | null {
  const s = input.trim();
  const withScheme = /^https?:\/\//i.test(s) ? s : /^(www\.|m\.|vm\.|vt\.)?(instagram|tiktok)\.com\//i.test(s) || /^instagr\.am\//i.test(s) ? `https://${s}` : null;
  if (!withScheme) return null;
  try {
    const u = new URL(withScheme);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}

const hostOf = (u: URL) => u.hostname.toLowerCase().replace(/^(www|m)\./, "");
const isInstagram = (host: string) => host === "instagram.com" || host === "instagr.am";
const isTikTok = (host: string) => host === "tiktok.com" || host.endsWith(".tiktok.com");

export type CreatorQuery =
  | { kind: "handle"; platform: InspirationPlatform; handle: string }
  // A name: the handles it could be, to look up.
  | { kind: "name"; name: string; candidates: string[] }
  | { kind: "empty" }
  | { kind: "error"; error: L };

export function parseCreatorQuery(input: string): CreatorQuery {
  const s = input.trim().slice(0, 200);
  if (!s) return { kind: "empty" };
  const u = asUrl(s);
  if (u || /^https?:/i.test(s)) {
    if (!u) return { kind: "error", error: l("That link doesn't open. Paste the profile's address.", "Ce lien ne s'ouvre pas. Collez l'adresse du profil.") };
    const host = hostOf(u);
    const parts = u.pathname.split("/").filter(Boolean).map((p) => decodeURIComponent(p));
    if (isInstagram(host)) {
      const handle = (parts[0] === "stories" ? parts[1] : parts[0])?.toLowerCase();
      if (!handle || IG_RESERVED.has(handle) || !validHandle("instagram", handle)) return { kind: "error", error: l("Paste a profile link (instagram.com/name).", "Collez le lien d'un profil (instagram.com/nom).") };
      return { kind: "handle", platform: "instagram", handle };
    }
    if (isTikTok(host)) {
      const handle = parts[0]?.startsWith("@") ? parts[0].slice(1).toLowerCase() : null;
      if (!handle || !validHandle("tiktok", handle)) return { kind: "error", error: l("Paste a profile link (tiktok.com/@name).", "Collez le lien d'un profil (tiktok.com/@nom).") };
      return { kind: "handle", platform: "tiktok", handle };
    }
    return { kind: "error", error: l("Only Instagram and TikTok profiles.", "Seulement des profils Instagram et TikTok.") };
  }
  const bare = s.replace(/^@/, "").toLowerCase();
  if (!/\s/.test(bare) && validHandle("instagram", bare)) return { kind: "handle", platform: "instagram", handle: bare };
  // A name: "Sara Naturopathe" could be saranaturopathe, sara.naturopathe or sara_naturopathe.
  const words = s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^@/, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!words.length) return { kind: "error", error: l("Type a name, an @handle or a link.", "Tapez un nom, un @compte ou un lien.") };
  const candidates = [...new Set([words.join(""), words.join("."), words.join("_")])].filter((h) => validHandle("instagram", h)).slice(0, 3);
  return { kind: "name", name: s, candidates };
}

// One Instagram account, typed as a handle, an @handle or a profile link. Null: not one.
export function instagramHandle(input: string): string | null {
  const q = parseCreatorQuery(input);
  return q.kind === "handle" && q.platform === "instagram" ? q.handle : null;
}

export type VideoLink =
  | { platform: "instagram"; url: string; code: string; type: "p" | "reel"; handle: string | null }
  | { platform: "tiktok"; url: string; id: string; handle: string }
  // A short TikTok link (vm.tiktok.com/…, tiktok.com/t/…): the server follows it first.
  | { platform: "tiktok"; short: string }
  | { error: L };

export function parseVideoLink(input: string): VideoLink {
  const u = asUrl(input);
  if (!u) return { error: l("Paste the video's link (https://…).", "Collez le lien de la vidéo (https://…).") };
  const host = hostOf(u);
  const parts = u.pathname.split("/").filter(Boolean);
  if (isInstagram(host)) {
    const at = parts.findIndex((p) => ["p", "reel", "reels", "tv"].includes(p));
    const code = at >= 0 ? parts[at + 1] : undefined;
    if (!code || !/^[\w-]{5,64}$/.test(code)) return { error: l("Paste one reel or post (instagram.com/reel/…).", "Collez un reel ou une publication (instagram.com/reel/…).") };
    const type = parts[at] === "p" ? "p" : "reel";
    // Newer links name the account first: instagram.com/name/reel/…
    const owner = at === 1 ? parts[0].toLowerCase() : null;
    return { platform: "instagram", url: `https://www.instagram.com/${type}/${code}/`, code, type, handle: owner && !IG_RESERVED.has(owner) && validHandle("instagram", owner) ? owner : null };
  }
  if (isTikTok(host)) {
    const video = parts.indexOf("video");
    const handle = video > 0 && parts[video - 1].startsWith("@") ? parts[video - 1].slice(1).toLowerCase() : null;
    const id = video >= 0 ? parts[video + 1] : undefined;
    if (handle && id && /^\d{6,25}$/.test(id) && validHandle("tiktok", handle)) return { platform: "tiktok", url: `https://www.tiktok.com/@${handle}/video/${id}`, id, handle };
    if ((host === "vm.tiktok.com" || host === "vt.tiktok.com") && /^[\w-]{4,20}$/.test(parts[0] ?? "")) return { platform: "tiktok", short: `https://${host}/${parts[0]}/` };
    if (host === "tiktok.com" && parts[0] === "t" && /^[\w-]{4,20}$/.test(parts[1] ?? "")) return { platform: "tiktok", short: `https://www.tiktok.com/t/${parts[1]}/` };
    if (host === "tiktok.com" && parts[0] === "v" && /^\d{6,25}(\.html)?$/.test(parts[1] ?? "")) return { platform: "tiktok", short: `https://m.tiktok.com/v/${parts[1]}` };
    return { error: l("Paste one TikTok video (tiktok.com/@name/video/…).", "Collez une vidéo TikTok (tiktok.com/@nom/video/…).") };
  }
  return { error: l("Only Instagram and TikTok videos.", "Seulement des vidéos Instagram et TikTok.") };
}

// Where a saved video plays inside the app: the platforms' own embed players.
export function embedUrl(item: { platform: InspirationPlatform; url: string }): string | null {
  const v = parseVideoLink(item.url);
  if ("error" in v || "short" in v) return null;
  return v.platform === "instagram" ? `https://www.instagram.com/${v.type}/${v.code}/embed/` : `https://www.tiktok.com/player/v1/${v.id}?autoplay=1&description=1&music_info=1&rel=0`;
}

export const initials = (text: string) =>
  text
    .replace(/^@/, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";
