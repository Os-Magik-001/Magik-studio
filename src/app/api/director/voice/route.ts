import { createClient } from "@/lib/supabase/server";
import { speech } from "@/lib/gateway";

// The Director's voice: a line, spoken by a natural voice (mp3). Only for someone signed in. The
// same line in the same voice is the same file, so the browser keeps it and asks only once.

// The voices to choose from (the Director's settings), and how a director on set speaks.
const VOICES = new Set(["ash", "coral", "sage", "onyx", "nova", "ballad", "verse"]);
const HOW = {
  en: "You are a professional film director on set, talking to the person in front of the camera. Calm, warm, confident and precise; short and encouraging, like a coach. Natural pace, never robotic.",
  fr: "Tu es un réalisateur professionnel sur un plateau, qui parle à la personne devant la caméra. Calme, chaleureux, sûr de lui et précis; bref et encourageant, comme un coach. Accent québécois naturel, rythme naturel, jamais robotique.",
};

export async function GET(request: Request) {
  const { data } = await (await createClient()).auth.getClaims();
  if (!data?.claims?.sub) return new Response(null, { status: 401 });
  const url = new URL(request.url);
  const text = (url.searchParams.get("text") ?? "").trim().slice(0, 400);
  const lang = url.searchParams.get("lang") === "fr" ? "fr" : "en";
  const voice = VOICES.has(url.searchParams.get("voice") ?? "") ? url.searchParams.get("voice")! : "ash";
  if (!text) return new Response(null, { status: 400 });
  const audio = await speech(text, voice, HOW[lang], lang);
  if (!audio) return new Response(null, { status: 503 });
  return new Response(new Uint8Array(audio), { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=2592000, immutable" } });
}
