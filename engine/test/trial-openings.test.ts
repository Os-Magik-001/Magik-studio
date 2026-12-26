import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { config } from "../src/config.ts";
import { run } from "../src/exec.ts";
import { probe } from "../src/media.ts";
import { makeOpening, quietest } from "../src/trial-openings.ts";

const RATE = 16_000;

test("a cut moves to the gap between two words, never further than its reach", () => {
  // A tone with a silence from 0.42 s to 0.50 s.
  const s = Int16Array.from({ length: RATE }, (_, i) => (i > 0.42 * RATE && i < 0.5 * RATE ? 0 : Math.round(9000 * Math.sin(i / 9))));
  const at = quietest(s, RATE, 10, 10.6);
  assert.ok(at > 10.43 && at < 10.49, String(at));
  // The gap is out of reach: it stays about where it was asked.
  const far = quietest(s, RATE, 10, 10.88);
  assert.ok(Math.abs(far - 10.88) < 0.03, String(far));
});

test("all quiet: the cut stays where the person put it", () => {
  assert.ok(Math.abs(quietest(new Int16Array(RATE), RATE, 0, 0.5) - 0.5) < 0.01);
});

test("a later start, and a moment shown first, come out at the right length and stay in sync", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "opening-"));
  try {
    const file = path.join(dir, "in.mp4");
    // Ten seconds; a white flash with a beep at 6 s.
    await run(config.ffmpeg, [
      "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=270x480:r=30:d=10,drawbox=c=white:t=fill:enable='between(t,6,6.2)'",
      "-f", "lavfi", "-i", "sine=f=1000:r=48000:d=10,volume='if(between(t,6,6.2),1,0)':eval=frame", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
    ]);
    const start = path.join(dir, "start.mp4");
    const a = await makeOpening(file, start, { kind: "start", from: 4, to: null }, dir);
    assert.ok(Math.abs(a.seconds - 6) < 0.4, String(a.seconds));
    const moment = path.join(dir, "moment.mp4");
    const b = await makeOpening(file, moment, { kind: "moment", from: 5.5, to: 8 }, dir);
    assert.ok(Math.abs(b.seconds - 12.5) < 0.5, String(b.seconds));
    for (const [out, flash] of [[start, 6 - a.from], [moment, 6 - b.from], [moment, b.to! - b.from + 6]] as const) {
      const light = async (t: number) => Number((await run(config.ffmpeg, ["-v", "info", "-ss", String(t), "-i", out, "-frames:v", "1", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"])).stderr.match(/YAVG=([\d.]+)/)?.[1]);
      const loud = async (t: number) => Number((await run(config.ffmpeg, ["-v", "info", "-ss", String(t), "-t", "0.1", "-i", out, "-af", "volumedetect", "-vn", "-f", "null", "-"])).stderr.match(/max_volume: (-?[\d.]+)/)?.[1]);
      assert.ok((await light(flash + 0.1)) > 200, `no flash at ${flash}`);
      assert.ok((await light(flash - 0.15)) < 40, `a flash before ${flash}`);
      assert.ok((await loud(flash + 0.05)) > -30, `no beep at ${flash}`);
      assert.ok((await loud(flash - 0.2)) < -45, `a beep before ${flash}`);
    }
    assert.equal((await probe(moment)).height, 480);
    await assert.rejects(makeOpening(file, start, { kind: "start", from: 8.5, to: null }, dir), /Too close/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
