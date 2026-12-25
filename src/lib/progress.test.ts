import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { progressText } from "./progress.ts";

test("a progress line is said in French, with its numbers", () => {
  assert.equal(progressText("Fetching a b.mov from Google Drive (2 of 3): 45%", "fr"), "Récupère a b.mov dans Google Drive (2 sur 3) : 45 %");
  assert.equal(progressText("Rendering 34.2s", "fr"), "Calcule la vidéo, 34,2 s");
  assert.equal(progressText("The AI is planning the cut", "fr"), "Prépare le montage");
  assert.equal(progressText("Planning 1 video", "fr"), "Planifie 1 vidéo");
  assert.equal(progressText("Claude is planning the cut", "en"), "Claude is planning the cut");
  assert.equal(progressText("Something new", "fr"), "Something new");
  assert.equal(progressText(null, "fr"), null);
});

// The engine's own lines, read from its code: a new one has to be added to progress.ts.
test("every line the engine and the agents write is known", () => {
  const engine = new URL("../../engine/src/", import.meta.url);
  const sources = [...readdirSync(engine).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(new URL(f, engine), "utf8")), readFileSync(new URL("./production.ts", import.meta.url), "utf8")];
  const lines = sources.flatMap((s) => [...s.matchAll(/(?:\bstep\(|onProgress\??\.?\(|progress\((?:db, run\.id, )?|const label = (?=`Fetching))(?:"([^"]+)"|`((?:[^`$]|\$\{(?:[^{}`]|`[^`]*`)*\})*)`)/g)].map((m) => m[1] ?? m[2]));
  assert.ok(lines.length > 25, `only ${lines.length} lines found`);
  for (const line of lines) {
    if (line.startsWith("${label}")) continue;
    const said = line.replace(/\$\{revised[^}]*\}/, "reviewed").replace(/\$\{count > 1[^}]*\}/, "s").replace(/\$\{\[[^`]*\}$/, "#cafe").replace(/\$\{[^}]*\}/g, "3");
    assert.notEqual(progressText(said, "fr"), said, said);
  }
});
