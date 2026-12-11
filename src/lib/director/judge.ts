// The director's eye: what a take's measurements mean for the shot that was asked for. Pure,
// so the same take always gets the same answer, and the rules can be tested on their own.

import type { Finding, Measures, Shot, Verdict } from "./types.ts";

// Text cards sit above the head: they need this much of the frame's height.
export const TEXT_ROOM = 0.12;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const secs = (v: number) => `${v.toFixed(1)}s`;

// How a face's size in the frame reads.
export function framingOf(faceHeight: number): "tight" | "medium" | "wide" {
  if (faceHeight >= 0.34) return "tight";
  return faceHeight >= 0.13 ? "medium" : "wide";
}

const KEEPERS = ["That's the one.", "That's a keeper.", "Good. That one works.", "Yes. Keep that one."];

export function judge(m: Measures, shot: Shot, takeNumber = 1): Verdict {
  const findings: Finding[] = [];
  // The first thing wrong is the one to fix: one instruction at a time.
  let fault: { badge: string; say: string } | null = null;
  const fail = (badge: string, say: string) => {
    fault ??= { badge, say };
  };
  let note: string | null = null;

  const upright = m.height >= m.width;
  if (!upright) fail("sideways", "The phone is on its side. Turn it upright and film it again.");

  const short = m.seconds < Math.max(2, shot.hold - 1);
  findings.push({ key: "length", label: "Length", value: secs(m.seconds), ok: !short, note: short ? `hold it for ${shot.hold} seconds` : undefined });
  if (short) fail("too short", `That was ${Math.max(1, Math.round(m.seconds))} second${Math.round(m.seconds) === 1 ? "" : "s"}. Hold it for ${shot.hold}, then stop.`);

  const dark = m.light < 52;
  const blown = m.blown > 0.14;
  const lightWord = `${m.contrast > 62 ? "hard" : "soft"}, ${Math.abs(m.side) > 0.12 ? "from the side" : "from the front"}`;
  findings.push({ key: "light", label: "Light", value: dark ? "too dark" : blown ? "blown out" : lightWord, ok: !dark && !blown });
  if (dark) fail("too dark", "It's too dark. Face a window or turn on a lamp, and do it again.");
  else if (blown) fail("too bright", "The light is blown out. Step out of the direct light and do it again.");

  if (shot.subject === "face" && !m.noFaceCheck) {
    if (m.faceHeight === null) {
      // Many shots hide the face on purpose (head down, hands over the eyes): no face in any
      // frame isn't a fault, the framing just can't be measured.
      findings.push({ key: "framing", label: "Framing", value: "not checked", ok: true, note: "no face in view to measure" });
    } else {
      const read = framingOf(m.faceHeight);
      // A close shot is meant to be tight; a medium one is too tight when the face fills it.
      const tooTight = (shot.framing === "medium" && read === "tight") || (shot.framing === "wide" && read !== "wide" && m.faceHeight > 0.2);
      const tooFar = (shot.framing === "close" && m.faceHeight < 0.2) || (shot.framing === "medium" && read === "wide" && m.faceHeight < 0.09);
      findings.push({ key: "framing", label: "Framing", value: read, ok: !tooTight && !tooFar });
      const room = m.headroom ?? 0;
      const cramped = shot.textRoom && room < TEXT_ROOM;
      findings.push({ key: "headroom", label: "Headroom", value: pct(Math.max(0, room)), ok: !cramped, note: shot.textRoom ? (cramped ? `needs ${pct(TEXT_ROOM)} or more for text` : "room for text") : undefined });
      if (tooTight) fail("too tight", cramped ? "The shot is too tight, and there's no room above your head for text. Step back and do it again." : "The shot is too tight. Step back and do it again.");
      else if (cramped) fail("no room for text", "There's no room above your head for text. Tilt the phone up a little, or step back, and do it again.");
      else if (tooFar) fail("too far", "You're too far away. Come closer to the camera and do it again.");
    }
  }

  // A face that fills the frame moves the whole picture when the person does: it takes more
  // before that counts as the phone shaking.
  const slack = m.faceHeight !== null && m.faceHeight > 0.3 ? 2.2 : 1;
  const shaky = m.shake > 0.011 * slack;
  const wobble = !shaky && m.shake > 0.0055 * slack;
  findings.push({ key: "steadiness", label: "Steadiness", value: shaky ? "shaky" : wobble ? "a little shaky" : "steady", ok: !shaky });
  if (shaky) fail("shaky", "It's shaky. Rest the phone against something and film it again.");
  else if (wobble) note = "a little shaky";

  if (!fault && m.seconds > Math.max(20, shot.hold * 4)) note = note ? `${note}, long` : "long: trim it";

  const found = fault as { badge: string; say: string } | null;
  const order = ["framing", "headroom", "light", "steadiness", "length"];
  findings.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  if (found) return { good: false, badge: found.badge, say: found.say, findings, note: null };
  return { good: true, badge: "good shot", say: KEEPERS[(takeNumber - 1) % KEEPERS.length], findings, note };
}
