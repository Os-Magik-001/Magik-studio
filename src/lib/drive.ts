import "server-only";
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { providerUrl } from "@/lib/analytics/http";
import type { L } from "@/lib/i18n";

// Google Drive, read-only, through a service account. Footage folders are shared
// with the service account's email; nothing needs to be public. The edit engine
// keeps its own copy of this (engine/src/drive.ts) because it runs outside the app.

type ServiceAccount = { client_email: string; private_key: string };

// GOOGLE_SERVICE_ACCOUNT_KEY holds the key JSON (raw or base64); locally,
// GOOGLE_SERVICE_ACCOUNT_FILE can point at the downloaded key file instead.
function serviceAccount(): ServiceAccount | null {
  try {
    const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim();
    const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
    const json = raw ? (raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) : file ? readFileSync(file, "utf8") : null;
    if (!json) return null;
    const key = JSON.parse(json) as ServiceAccount;
    return key.client_email && key.private_key ? key : null;
  } catch {
    return null;
  }
}

export const driveConfigured = () => !!serviceAccount();
export const driveServiceEmail = () => serviceAccount()?.client_email ?? null;

let cached: { token: string; expires: number } | null = null;

async function accessToken() {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const sa = serviceAccount();
  if (!sa) throw new DriveError("Google Drive isn't connected yet.", "Google Drive n'est pas encore connecté.");
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const res = await fetch(providerUrl("oauth2.googleapis.com", "/token"), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!res.ok) throw new DriveError("Google rejected the Drive service account key.", "Google a refusé la clé du compte de service Drive.");
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: body.access_token, expires: Date.now() + body.expires_in * 1000 };
  return cached.token;
}

// What went wrong, in both languages: pass `said` to t().
export class DriveError extends Error {
  said: L;
  constructor(en: string, fr: string) {
    super(en);
    this.said = { en, fr };
  }
}

export type DriveFile = { id: string; name: string; mimeType: string; size: number | null; webViewLink: string | null };

const FIELDS = "id,name,mimeType,size,webViewLink,trashed,shortcutDetails";
const FOLDER = "application/vnd.google-apps.folder";
const SHORTCUT = "application/vnd.google-apps.shortcut";
// Drive labels some camera formats (MXF, MTS) as plain binary, so go by extension too.
const VIDEO_EXT = /\.(mp4|mov|m4v|mxf|mts|m2ts|avi|mkv|webm|braw|r3d|crm)$/i;

type RawFile = { id: string; name: string; mimeType: string; size?: string; webViewLink?: string; trashed?: boolean; shortcutDetails?: { targetId: string } };

async function api<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(providerUrl("www.googleapis.com", `/drive/v3/${path}`));
  for (const [k, v] of Object.entries({ supportsAllDrives: "true", ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { authorization: `Bearer ${await accessToken()}` } });
  if (res.status === 404 || res.status === 403) {
    throw new DriveError(
      `We can't see this in Google Drive. Share it with ${driveServiceEmail()} (Viewer is enough).`,
      `Impossible de voir ce dossier dans Google Drive. Partagez-le avec ${driveServiceEmail()} (Lecteur suffit).`,
    );
  }
  if (!res.ok) throw new DriveError(`Google Drive returned an error (${res.status}). Try again.`, `Google Drive a renvoyé une erreur (${res.status}). Réessayez.`);
  return res.json() as Promise<T>;
}

// Accepts the links Drive hands out for files and folders, or a bare id.
export function parseDriveLink(input: string): string | null {
  const s = input.trim();
  const m =
    s.match(/\/(?:file\/d|folders|document\/d)\/([\w-]{10,})/) ??
    s.match(/[?&]id=([\w-]{10,})/) ??
    s.match(/^([\w-]{20,})$/);
  return m?.[1] ?? null;
}

const toFile = (f: RawFile): DriveFile => ({
  id: f.id,
  name: f.name,
  mimeType: f.mimeType,
  size: f.size ? Number(f.size) : null,
  webViewLink: f.webViewLink ?? null,
});

const isVideo = (f: RawFile) => f.mimeType.startsWith("video/") || VIDEO_EXT.test(f.name);

// Folder names camera cards use, which split one shoot into several folders.
const CAMERA_FOLDER = /^(dcim|private|avchd|bdmv|stream|clip|clips|m4root|xdroot|sub|contents|video|\d{3}[a-z_]*|[a-z]*\d{3,})$/i;

async function open(id: string): Promise<RawFile> {
  let root = await api<RawFile>(`files/${id}`, { fields: FIELDS });
  if (root.mimeType === SHORTCUT && root.shortcutDetails) root = await api<RawFile>(`files/${root.shortcutDetails.targetId}`, { fields: FIELDS });
  if (root.trashed) throw new DriveError("That item is in the Drive trash.", "Cet élément est dans la corbeille de Drive.");
  if (root.mimeType !== FOLDER && !isVideo(root)) throw new DriveError(`"${root.name}" isn't a video file.`, `«\u00a0${root.name}\u00a0» n'est pas un fichier vidéo.`);
  return root;
}

async function children(id: string): Promise<RawFile[]> {
  const all: RawFile[] = [];
  let pageToken: string | undefined;
  do {
    const page = await api<{ files: RawFile[]; nextPageToken?: string }>("files", {
      q: `'${id}' in parents and trashed = false`,
      fields: `nextPageToken,files(${FIELDS})`,
      pageSize: "1000",
      orderBy: "name",
      includeItemsFromAllDrives: "true",
      ...(pageToken ? { pageToken } : {}),
    });
    all.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken && all.length < 5000);
  return all;
}

// The videos of a folder and its subfolders (camera cards nest clips several folders deep), and
// the names of the subfolders they came from.
async function clipsIn(folderId: string, limit: number) {
  const found: DriveFile[] = [];
  const tops = new Set<string>();
  const queue: { id: string; depth: number; top: string | null }[] = [{ id: folderId, depth: 0, top: null }];
  while (queue.length && found.length < limit) {
    const folder = queue.shift()!;
    for (const f of await children(folder.id)) {
      if (f.mimeType === FOLDER) {
        if (folder.depth < 5) queue.push({ id: f.id, depth: folder.depth + 1, top: folder.top ?? f.name });
      } else if (isVideo(f)) {
        found.push(toFile(f));
        if (folder.top) tops.add(folder.top);
      }
    }
  }
  return { files: found.slice(0, limit), tops: [...tops] };
}

// A folder that holds one folder per video (Episode 1, Episode 2…), given for one video.
export class SeveralFolders extends DriveError {}

// The video files behind a link: the file itself, or every video in the folder and its
// subfolders. A folder that holds several projects is refused, so one video never receives
// another video's footage.
export async function resolveDriveVideos(id: string, limit = 200): Promise<DriveFile[]> {
  const root = await open(id);
  if (root.mimeType !== FOLDER) return [toFile(root)];
  const { files, tops } = await clipsIn(root.id, limit);
  const projects = tops.filter((name) => !CAMERA_FOLDER.test(name.trim()));
  if (projects.length >= 2) {
    const names = projects.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const some = `${names.slice(0, 4).join(", ")}${names.length > 4 ? "…" : ""}`;
    throw new SeveralFolders(
      `This folder holds ${names.length} folders of clips (${some}). Paste the link of the one for this video.`,
      `Ce dossier contient ${names.length} dossiers de clips (${some}). Collez le lien de celui de cette vidéo.`,
    );
  }
  return files;
}

export type DayFolder = { id: string; name: string; files: number; bytes: number };

// A shoot day's folder, one subfolder per video: each subfolder with what it holds, and how many
// clips lie beside them (loose, or in a camera's own folder). A folder around the whole day is
// opened by itself.
export async function readDayFolder(id: string): Promise<{ folders: DayFolder[]; loose: number }> {
  const camera = (f: RawFile) => CAMERA_FOLDER.test(f.name.trim());
  const root = await open(id);
  if (root.mimeType !== FOLDER) return { folders: [], loose: 1 };
  let inside = await children(root.id);
  for (let depth = 0; depth < 3; depth++) {
    const only = inside.filter((f) => f.mimeType === FOLDER || isVideo(f));
    if (only.length !== 1 || only[0].mimeType !== FOLDER || camera(only[0])) break;
    const within = await children(only[0].id);
    // Several folders in it: it is the day's own. Otherwise it is the one video that was filmed.
    if (within.filter((f) => f.mimeType === FOLDER && !camera(f)).length < 2) break;
    inside = within;
  }
  const read = async (f: RawFile) => {
    const { files } = await clipsIn(f.id, 200);
    return { id: f.id, name: f.name, files: files.length, bytes: files.reduce((n, x) => n + (x.size ?? 0), 0) };
  };
  const all = inside.filter((f) => f.mimeType === FOLDER).slice(0, 60);
  const [folders, cards] = await Promise.all([Promise.all(all.filter((f) => !camera(f)).map(read)), Promise.all(all.filter(camera).map(read))]);
  return {
    folders: folders.filter((f) => f.files > 0).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    loose: inside.filter((f) => f.mimeType !== FOLDER && isVideo(f)).length + cards.reduce((n, c) => n + c.files, 0),
  };
}
