import "server-only";
import { headers } from "next/headers";

// Vercel's AI Gateway, for the voices: a natural speaking voice for the Director, and speech to
// text for checking a take against its script. On Vercel the project's own short-lived token
// (OIDC) signs the calls; an AI_GATEWAY_API_KEY works too (and locally).

const BASE = "https://ai-gateway.vercel.sh/v4/ai";

async function token() {
  const fromRequest = (await headers()).get("x-vercel-oidc-token");
  return process.env.AI_GATEWAY_API_KEY || fromRequest || process.env.VERCEL_OIDC_TOKEN || null;
}

async function call(kind: "speech" | "transcription", model: string, body: unknown): Promise<Record<string, unknown> | null> {
  const key = await token();
  if (!key) {
    console.error(`AI Gateway ${kind}: no token (no AI_GATEWAY_API_KEY, no OIDC token on the request)`);
    return null;
  }
  const response = await fetch(`${BASE}/${kind}-model`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "ai-gateway-protocol-version": "0.0.1",
      [`ai-${kind}-model-specification-version`]: "4",
      "ai-model-id": model,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  if (!response?.ok) {
    // What the gateway said, for the logs (never the token).
    const said = response ? (await response.text().catch(() => "")).slice(0, 300) : "no answer";
    console.error(`AI Gateway ${kind} ${model}: ${response?.status ?? "network"} ${said}`);
    return null;
  }
  return (await response.json().catch(() => null)) as Record<string, unknown> | null;
}

// The line, spoken (mp3), or null when the gateway can't answer.
export async function speech(text: string, voice: string, instructions: string, language: string): Promise<Buffer | null> {
  for (const model of ["openai/gpt-4o-mini-tts", "openai/tts-1"]) {
    const out = await call("speech", model, { text, voice, outputFormat: "mp3", instructions, language });
    if (typeof out?.audio === "string" && out.audio.length > 100) return Buffer.from(out.audio, "base64");
  }
  return null;
}

// What was said in a recording, with its timed segments when the model gives them.
export async function transcription(audio: Buffer, mediaType: string, language?: string): Promise<{ text: string; segments: { text: string; start: number; end: number }[] } | null> {
  for (const model of ["openai/gpt-transcribe", "openai/whisper-1"]) {
    const out = await call("transcription", model, { audio: audio.toString("base64"), mediaType, ...(language ? { providerOptions: { openai: { language } } } : {}) });
    if (typeof out?.text === "string") {
      const segments = Array.isArray(out.segments)
        ? (out.segments as { text?: unknown; startSecond?: unknown; endSecond?: unknown; start?: unknown; end?: unknown }[])
            .map((s) => ({ text: String(s.text ?? ""), start: Number(s.startSecond ?? s.start ?? 0), end: Number(s.endSecond ?? s.end ?? 0) }))
            .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end))
        : [];
      return { text: out.text, segments };
    }
  }
  return null;
}
