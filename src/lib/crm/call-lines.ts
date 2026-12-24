// What was said on a recorded call: the lines the phone company sends as it hears them, put in
// order, written out for the summary, and the summary kept as plain lines. Plain functions
// (call-lines.test.ts).

export type Track = "seller" | "contact";
export type HeardLine = { track: Track; seq: number; said: string; at: string };
export type SaidLine = { track: string; seq: number; said: string; said_at: string };

// On the browser's own leg of the call, what comes in is the caller's voice and what goes out to
// the browser is the contact's. When the contact called the studio (incoming), it is their leg.
export const trackOf = (track: string | null, incoming = false): Track | null => (track === "inbound_track" ? (incoming ? "contact" : "seller") : track === "outbound_track" ? (incoming ? "seller" : "contact") : null);

// One final line of a transcription event, or null for anything else (a start, a stop, a
// half-heard line).
export function heardLine(fields: URLSearchParams, now = new Date(), incoming = false): HeardLine | null {
  if (fields.get("TranscriptionEvent") !== "transcription-content" || fields.get("Final") === "false") return null;
  const track = trackOf(fields.get("Track"), incoming);
  const seq = Number(fields.get("SequenceId"));
  if (!track || !Number.isInteger(seq) || seq < 0) return null;
  let said = "";
  try {
    const data = JSON.parse(fields.get("TranscriptionData") ?? "{}") as { transcript?: unknown };
    said = typeof data.transcript === "string" ? data.transcript.replace(/\s+/g, " ").trim().slice(0, 4000) : "";
  } catch {
    return null;
  }
  if (!said) return null;
  const stamp = Date.parse(fields.get("Timestamp") ?? "");
  return { track, seq, said, at: new Date(Number.isFinite(stamp) ? stamp : now.getTime()).toISOString() };
}

// In the order they were said: the provider numbers each side's lines, not both together.
export const inOrder = <T extends SaidLine>(lines: T[]) => [...lines].sort((a, b) => a.said_at.localeCompare(b.said_at) || a.seq - b.seq);

const words = (lines: SaidLine[]) => lines.reduce((n, l) => n + l.said.split(/\s+/).filter(Boolean).length, 0);

// Enough was said to be worth summing up: both people spoke, a dozen words at least.
export const worthSumming = (lines: SaidLine[]) => lines.some((l) => l.track === "contact") && lines.some((l) => l.track === "seller") && words(lines) >= 12;

// The conversation written out, one line per turn, each named.
export function transcriptText(lines: SaidLine[], names: { seller: string; contact: string }) {
  return inOrder(lines)
    .map((l) => `${l.track === "seller" ? names.seller : names.contact}: ${l.said}`)
    .join("\n");
}

// The summary as it is kept: one point per line, the next step last.
export function summaryText(points: string[], next: string | null, lang: "en" | "fr") {
  const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[-•*\d.)\s]+/, "").trim();
  const kept = points.map(clean).filter(Boolean).slice(0, 6);
  const step = next ? clean(next) : "";
  if (step) kept.push(`${lang === "fr" ? "Prochaine étape :" : "Next step:"} ${step}`);
  return kept.join("\n").slice(0, 3000);
}
