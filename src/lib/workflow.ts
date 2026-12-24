import type { Database } from "@/lib/database.types";
import { l, type L, type Lang } from "@/lib/i18n";

type Enums = Database["public"]["Enums"];
export type VideoStatus = Enums["video_status"];
export type ScriptStatus = Enums["script_status"];
export type RevisionKind = Enums["script_revision_kind"];
export type VersionStatus = Enums["version_status"];
export type VideoFormat = Enums["video_format"];

// Script → Shoot → Footage in → Editing → Editor check → Client review → Approved → Delivered
export const VIDEO_STATUSES: { value: VideoStatus; label: L }[] = [
  { value: "script", label: l("Script", "Script") },
  { value: "shoot", label: l("Shoot", "Tournage") },
  { value: "footage_in", label: l("Footage in", "Images reçues") },
  { value: "editing", label: l("Editing", "Montage") },
  { value: "editor_check", label: l("Editor check", "Vérification") },
  { value: "client_review", label: l("Client review", "Révision client") },
  { value: "approved", label: l("Approved", "Approuvée") },
  { value: "delivered", label: l("Delivered", "Livrée") },
];

export const videoStatusLabel = (s: VideoStatus, lang: Lang = "en") => VIDEO_STATUSES.find((x) => x.value === s)?.label[lang] ?? s;

export const videoStatusIndex = (s: VideoStatus) =>
  VIDEO_STATUSES.findIndex((x) => x.value === s);

export const SCRIPT_STATUS_LABEL: Record<ScriptStatus, L> = {
  draft: l("Draft", "Brouillon"),
  client_review: l("Waiting for client", "Chez le client"),
  changes_requested: l("Changes requested", "Changements demandés"),
  approved: l("Approved", "Approuvé"),
};

export const VERSION_STATUS_LABEL: Record<VersionStatus, L> = {
  draft: l("Editor check", "Vérification"),
  fixes_requested: l("Fixes requested", "Corrections demandées"),
  client_review: l("With client", "Chez le client"),
  changes_requested: l("Changes requested", "Changements demandés"),
  approved: l("Approved", "Approuvée"),
};

export const FORMAT_LABEL: Record<VideoFormat, L> = {
  social_short: l("Social short", "Vidéo courte"),
  ad: l("Ad", "Publicité"),
  podcast_clip: l("Podcast clip", "Extrait de balado"),
};

export const ASPECTS = ["9:16", "1:1", "16:9"] as const;

export const ROLE_LABEL = {
  admin: l("Studio manager", "Gestionnaire du studio"),
  editor: l("Editor", "Monteur"),
  videographer: l("Videographer", "Vidéaste"),
  client: l("Client", "Client"),
  seller: l("Seller", "Vendeur"),
  support: l("Client service", "Service client"),
} as const;

export function formatTimecode(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const f = Math.floor((ms % 1000) / 100);
  return `${m}:${String(s).padStart(2, "0")}.${f}`;
}

export function formatBytes(n: number | null | undefined, lang: "en" | "fr" = "en") {
  if (!n) return "";
  const units = lang === "fr" ? ["o", "Ko", "Mo", "Go", "To"] : ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  const size = v.toFixed(v >= 10 || i === 0 ? 0 : 1);
  return lang === "fr" ? `${size.replace(".", ",")}\u00a0${units[i]}` : `${size} ${units[i]}`;
}

// Script files the script fields can import (read on the server, see @/lib/script-files).
// Kept under Vercel's 4.5 MB request limit; next.config.ts lets server actions take it.
export const SCRIPT_FILE_ACCEPT =
  ".pdf,.docx,.doc,.txt,.md,.rtf,.fountain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/plain,text/markdown,application/rtf,text/rtf";
export const SCRIPT_FILE_MAX_BYTES = 4 * 1024 * 1024;

export type ShotItem = { text: string; done?: boolean };

export function parseShotList(value: unknown): ShotItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((x) => (typeof x === "string" ? { text: x } : x))
    .filter((x): x is ShotItem => !!x && typeof x.text === "string");
}
