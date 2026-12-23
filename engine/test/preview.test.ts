import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { config } from "../src/config.ts";
import { run } from "../src/exec.ts";
import { makeStrip, soundPeaks } from "../src/preview.ts";

test("the timeline's strip shows each moment in its own slot, to the last one", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "strip-"));
  try {
    // Red for 3.3 s, then blue to the end: 4.7 s in all, a beep in the second half.
    const file = path.join(dir, "v.mp4");
    await run(config.ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "color=red:s=360x640:r=30:d=3.3", "-f", "lavfi", "-i", "color=blue:s=360x640:r=30:d=1.4", "-f", "lavfi", "-i", "aevalsrc='if(gt(t,2.4),0.5*sin(880*PI*t),0)':d=4.7", "-filter_complex", "[0][1]concat=n=2:v=1[v]", "-map", "[v]", "-map", "2:a", "-pix_fmt", "yuv420p", file]);
    const out = path.join(dir, "strip.jpg");
    const sheet = await makeStrip(file, out);
    const image = await loadImage(await readFile(out));
    const ctx = createCanvas(image.width, image.height).getContext("2d");
    ctx.drawImage(image, 0, 0);
    assert.equal(sheet.count, 10);
    // The page cuts the sheet up from these numbers: they have to be the picture's own.
    assert.equal(image.width, sheet.cols * sheet.w);
    for (let i = 0; i < sheet.count; i++) {
      const [r, , b] = ctx.getImageData((i % sheet.cols) * sheet.w + sheet.w / 2, Math.floor(i / sheet.cols) * sheet.h + sheet.h / 2, 1, 1).data;
      const at = (i + 0.5) * sheet.every;
      assert.ok(at < 3.3 ? r > 150 && b < 80 : b > 150 && r < 80, `slot ${i} (${at.toFixed(2)}s) is ${r},${b}`);
    }
    const peaks = await soundPeaks(file, 4.7);
    assert.ok(Math.abs(peaks.length - 94) <= 2, `${peaks.length} peaks`);
    assert.ok(peaks.slice(0, 40).every((p) => p === 0) && peaks[70] > 80);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
