import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { swiftTool } from "./swift.ts";

// Person mattes come from Apple's Vision framework through a small Swift tool,
// compiled on first use, so this only works on macOS.
const tool = swiftTool("segment", fileURLToPath(new URL("../tools/segment/main.swift", import.meta.url)));

export const segmentationAvailable = (): Promise<boolean> => tool.available();

// Writes a grayscale H.264 .mov of `duration` seconds at `fps`: white where a person is.
// Frame k shows the same source frame `ffmpeg -ss start -i file -vf fps=<fps>` gives at k/fps.
export async function personMatte(file: string, start: number, duration: number, fps: number, outFile: string): Promise<void> {
  if (!(start >= 0 && duration > 0 && fps > 0)) {
    throw new Error(`personMatte needs start >= 0, duration > 0 and fps > 0 (got ${start}, ${duration}, ${fps})`);
  }
  if (!(await segmentationAvailable())) throw new Error("Person segmentation needs macOS with swiftc (Xcode Command Line Tools)");
  await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
  await tool.run([file, String(start), String(duration), String(fps), outFile]);
}
