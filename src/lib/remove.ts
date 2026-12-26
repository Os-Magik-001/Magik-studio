import "server-only";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { removePictures } from "@/lib/analytics/pictures";
import { removeClientPicture } from "@/lib/client-pictures";
import { recordingsOf, removeRecordings } from "@/lib/phone/copies";
import type { ClientHolds } from "@/lib/delete-words";

// Deleting a client or a video for good. The database drops everything that hangs off the row
// (scripts, shoots, versions, invoices, connected pages…); what it can't reach is done here:
// the files in storage, and the sign-ins of a client's people.
//
// The row goes first, its files after: a delete that is refused loses nothing, and the engine
// stops an edit whose video is gone. Every function takes the agency's own client (agencyDb())
// and expects the caller to have checked that the viewer is a studio manager.

type Bucket = "footage" | "versions" | "references" | "brand" | "contracts" | "clips";
type Folder = [bucket: Bucket, path: string];

const PAGE = 1000;

// Every file under a folder, the ones in its subfolders too. The folders are asked rather than
// the tables, so an upload that never got written down goes as well.
async function filesIn(db: Db, bucket: Bucket, folder: string): Promise<string[]> {
  const found: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: PAGE, offset });
    if (error) throw error;
    for (const o of data ?? []) {
      // A folder has no id of its own.
      if (o.id) found.push(`${folder}/${o.name}`);
      else found.push(...(await filesIn(db, bucket, `${folder}/${o.name}`)));
    }
    if ((data?.length ?? 0) < PAGE) return found;
  }
}

async function removeFolder(db: Db, [bucket, folder]: Folder) {
  const files = await filesIn(db, bucket, folder);
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await db.storage.from(bucket).remove(files.slice(i, i + PAGE));
    if (error) throw error;
  }
}

// Tried twice. What still won't go is written to the server's log: the row is gone, so nobody
// can open these files any more, but they still take up space.
async function removeFolders(db: Db, folders: Folder[]) {
  for (let i = 0; i < folders.length; i += 20) {
    await Promise.all(
      folders.slice(i, i + 20).map((f) =>
        removeFolder(db, f)
          .catch(() => removeFolder(db, f))
          .catch((e) => console.error(`[remove] files left in ${f.join("/")}`, e)),
      ),
    );
  }
}

const videoFolders = (id: string): Folder[] => [
  ["footage", id],
  ["versions", id],
];

const groups = <T>(all: T[], size = 50) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

// Clips filmed with the Director that joined these videos' footage: they live in their film's
// folder, not the video's.
async function directorClips(db: Db, videoIds: string[]): Promise<string[]> {
  const paths: string[] = [];
  for (const ids of groups(videoIds)) {
    const { data } = await db.from("footage").select("storage_path").in("video_id", ids).like("storage_path", "director/%");
    for (const f of data ?? []) if (f.storage_path) paths.push(f.storage_path);
  }
  return paths;
}

// Once the videos are gone: the clips no film holds any more (their film was deleted before).
async function removeLooseClips(db: Db, paths: string[]) {
  for (const some of groups(paths)) {
    const { data: held, error } = await db.from("film_takes").select("storage_path").in("storage_path", some);
    const loose = error ? [] : some.filter((p) => !held?.some((h) => h.storage_path === p));
    if (!loose.length) continue;
    const { error: left } = await db.storage.from("footage").remove(loose);
    if (left) console.error("[remove] clips left", left);
  }
}

// A video, with its footage and versions. Footage in Google Drive stays in Drive, and a film
// made with the Director keeps its clips: it stays in the Director, where it is deleted.
export async function removeVideo(db: Db, videoId: string): Promise<boolean> {
  const [{ data: references }, clips] = await Promise.all([db.from("reference_videos").select("id, client_id").eq("video_id", videoId), directorClips(db, [videoId])]);
  const { error, count } = await db.from("videos").delete({ count: "exact" }).eq("id", videoId);
  if (error) console.error("[remove] video", error);
  if (error || !count) return false;
  await removeFolders(db, [...videoFolders(videoId), ...(references ?? []).map((r): Folder => ["references", `${r.client_id}/${r.id}`])]);
  await removeLooseClips(db, clips);
  return true;
}

// Whether another agency has invoices or contracts for this client (the database refuses their
// deletion then; asked first, before anything goes).
async function soldElsewhere(clientId: string): Promise<boolean> {
  const db = createPlatformClient();
  const { data: client } = await db.from("clients").select("agency_id").eq("id", clientId).maybeSingle();
  if (!client) return false;
  const counts = await Promise.all((["invoices", "contracts"] as const).map((table) => db.from(table).select("id", { count: "exact", head: true }).eq("client_id", clientId).neq("agency_id", client.agency_id)));
  return counts.some((c) => !!c.count);
}

// A client, with everything in their folder: videos, films, brand, invoices, contracts and their
// people's sign-ins. Leads, referrals and the usage counts stay, no longer tied to a client.
// Gives back what went, so the windows showing it can close.
export async function removeClient(db: Db, clientId: string): Promise<{ gone: string[] } | { stuck: "person" | "client" | "sold" }> {
  // A client Magik handed over: what it sold them hangs from them too, and stays its own.
  if (await soldElsewhere(clientId)) return { stuck: "sold" };
  const [{ data: people }, { data: videos }, { data: films }, { data: cut }, { data: pages }, { data: pictured }] = await Promise.all([
    db.from("profiles").select("id").eq("client_id", clientId),
    db.from("videos").select("id").eq("client_id", clientId),
    db.from("film_sessions").select("id").eq("client_id", clientId),
    db.from("clip_projects").select("id").eq("client_id", clientId),
    db.from("analytics_accounts").select("id, agency_id").eq("client_id", clientId),
    db.from("clients").select("agency_id").eq("id", clientId).not("picture_at", "is", null).maybeSingle(),
  ]);
  if (!people || !videos || !films || !cut) return { stuck: "client" };
  const [clips, calls] = await Promise.all([directorClips(db, videos.map((v) => v.id)), recordingsOf(db, { client: clientId })]);
  // The sign-ins first: their profiles would go with the client, but not the sign-ins, and their
  // emails could never be used again. If one is refused the client is still there to try again.
  for (const { id } of people) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error && error.code !== "user_not_found") {
      console.error("[remove] sign-in", error);
      return { stuck: "person" };
    }
  }
  const { error, count } = await db.from("clients").delete({ count: "exact" }).eq("id", clientId);
  if (error) console.error("[remove] client", error);
  if (error || !count) return { stuck: "client" };

  const gone = [...videos, ...films, ...cut].map((x) => x.id);
  await removeFolders(db, [
    ...videos.flatMap((v) => videoFolders(v.id)),
    ...films.map((f): Folder => ["footage", `director/${f.id}`]),
    ...cut.map((c): Folder => ["clips", c.id]),
    ["references", clientId],
    ["brand", clientId],
    ["contracts", clientId],
  ]);
  await removeLooseClips(db, clips);
  await removeRecordings(db, calls);
  if (pages?.length) await removePictures(db, pages[0].agency_id, pages.map((p) => p.id));
  if (pictured) await removeClientPicture(db, pictured.agency_id, clientId);
  return { gone };
}

// A contact of the CRM, with their calls and the recordings of them.
export async function removeLead(db: Db, leadId: string): Promise<boolean> {
  const calls = await recordingsOf(db, { lead: leadId });
  const { error, count } = await db.from("leads").delete({ count: "exact" }).eq("id", leadId);
  if (error) console.error("[remove] contact", error);
  if (error || !count) return false;
  await removeRecordings(db, calls);
  return true;
}

// How much each client's folder holds, said before it is deleted. Of a client who changed studio,
// only the invoices and contracts of this one.
export async function clientHolds(db: Db, agencyId: string, clientId?: string): Promise<Map<string, ClientHolds>> {
  const all = db.from("clients").select("id, videos(count), invoices(count), contracts(count), people:profiles!profiles_client_id_fkey(count)").eq("invoices.agency_id", agencyId).eq("contracts.agency_id", agencyId);
  const { data } = await (clientId ? all.eq("id", clientId) : all);
  const n = (rows: { count: number }[]) => rows[0]?.count ?? 0;
  return new Map((data ?? []).map((c) => [c.id, { videos: n(c.videos), invoices: n(c.invoices), contracts: n(c.contracts), people: n(c.people) }]));
}
