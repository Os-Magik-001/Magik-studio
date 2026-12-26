// The engine's small Swift tools (Apple's Vision framework): compiled on first use, so they only
// work on macOS with the Command Line Tools.

import { createHash } from "node:crypto";
import { access, mkdir, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { run } from "./exec.ts";

const isFile = (file: string) => access(file).then(() => true, () => false);

export function swiftTool(name: string, source: string) {
  let binaryPath: Promise<string> | undefined;
  let compiled: Promise<string> | undefined;
  let ready: Promise<boolean> | undefined;

  // Named after the source's hash, so editing it builds a fresh binary.
  const binary = () =>
    (binaryPath ??= readFile(source).then((src) => path.join(os.tmpdir(), "magik-engine-bin", `${name}-${createHash("sha256").update(src).digest("hex").slice(0, 16)}`)));

  const compile = () => {
    compiled ??= (async () => {
      const bin = await binary();
      if (await isFile(bin)) return bin;
      await mkdir(path.dirname(bin), { recursive: true });
      // Build beside the target and rename, so another process never runs a half-written binary.
      const tmp = `${bin}.${process.pid}.${Date.now()}.tmp`;
      try {
        await run("swiftc", ["-O", source, "-o", tmp]);
        await rename(tmp, bin);
      } finally {
        await rm(tmp, { force: true });
      }
      return bin;
    })();
    compiled.catch(() => (compiled = undefined));
    return compiled;
  };

  const available = () =>
    (ready ??= (async () => {
      if (process.platform !== "darwin") return false;
      if (await isFile(await binary())) return true;
      // Without the Command Line Tools, /usr/bin/swiftc is a stub that fails, so actually run it.
      return run("swiftc", ["--version"]).then(() => true, () => false);
    })());

  // `binary`: the compiled tool, for one that reads its picture from a pipe.
  return { available, binary: compile, run: async (args: string[]) => run(await compile(), args) };
}
