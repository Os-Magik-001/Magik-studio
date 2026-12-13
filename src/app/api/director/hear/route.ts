import { createClient } from "@/lib/supabase/server";
import { transcription } from "@/lib/gateway";

// What was said in a take (its sound only, a few hundred kilobytes), as text with timed
// segments, so the Director can check it against the script. Only for someone signed in.

const MAX = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const { data } = await (await createClient()).auth.getClaims();
  if (!data?.claims?.sub) return Response.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(request.url);
  const language = url.searchParams.get("lang") === "fr" ? "fr" : url.searchParams.get("lang") === "en" ? "en" : undefined;
  const type = (request.headers.get("content-type") ?? "audio/webm").split(";")[0];
  if (!/^audio\//.test(type)) return Response.json({ error: "Send the take's sound." }, { status: 400 });
  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length || body.length > MAX) return Response.json({ error: "That recording is too long to check." }, { status: 413 });
  const heard = await transcription(body, type, language);
  if (!heard) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(heard, { headers: { "cache-control": "private, no-store" } });
}
