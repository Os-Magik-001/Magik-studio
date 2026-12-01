import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { FIRST, fairOrder, forTeam } from "../src/agency.ts";
import { loadSkills } from "../src/skills.ts";
import { loadCatalog } from "../src/music.ts";
import { loadSfxCatalog } from "../src/sfx.ts";

const job = (id: string, agency_id: string, minute: number) => ({ id, agency_id, created_at: `2026-11-16T10:${String(minute).padStart(2, "0")}:00Z` });

test("one agency alone: oldest first", () => {
  const order = fairOrder([job("b", "A", 2), job("a", "A", 1), job("c", "A", 3)], new Map(), new Map());
  assert.deepEqual(order.map((j) => j.id), ["a", "b", "c"]);
});

test("a backlog from one agency doesn't make another wait", () => {
  const queued = [job("a1", "A", 1), job("a2", "A", 2), job("a3", "A", 3), job("a4", "A", 4), job("b1", "B", 5)];
  // A was served a moment ago; B never.
  const order = fairOrder(queued, new Map(), new Map([["A", "2026-11-16T10:04:30Z"]]));
  assert.equal(order[0].id, "b1");
  assert.deepEqual(order.map((j) => j.id), ["b1", "a1", "a2", "a3", "a4"]);
});

test("the agency with less running goes first, and turns alternate", () => {
  const queued = [job("a1", "A", 1), job("a2", "A", 2), job("b1", "B", 3), job("b2", "B", 4)];
  const order = fairOrder(queued, new Map([["A", 1]]), new Map());
  assert.deepEqual(order.map((j) => j.id), ["b1", "a1", "b2", "a2"]);
});

test("an agency at its limit waits", () => {
  const queued = [job("a1", "A", 1), job("b1", "B", 2)];
  const order = fairOrder(queued, new Map([["A", 2]]), new Map(), new Map([["A", 2], ["B", 1]]));
  assert.deepEqual(order.map((j) => j.id), ["b1"]);
});

test("a skill kept for one agency loads only for it", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "skills-"));
  for (const [name, extra] of [["shared", ""], ["mine", "agency: magik\n"], ["theirs", "agency: other-studio\n"]]) {
    await mkdir(path.join(dir, name));
    await writeFile(path.join(dir, name, "SKILL.md"), `---\nname: ${name}\ndescription: test\n${extra}---\nDo the thing.\n`);
  }
  // Outside a job the engine works as the first agency.
  const names = (await loadSkills("social_short", dir)).map((s) => s.name);
  assert.deepEqual(names, ["mine", "shared"]);
});

test("the built-in sound sets an agency may use", async () => {
  const all = await loadCatalog();
  const open = await loadCatalog([], ["freepd", "incompetech"]);
  assert.ok(open.length > 0 && open.length < all.length);
  assert.ok(open.every((t) => t.library === "freepd" || t.library === "incompetech"));
  const sfx = await loadSfxCatalog([], ["freepd"]);
  assert.ok(sfx.length > 0 && sfx.every((e) => e.library === "studio"), "only the engine's own synthesized effects");
});

// ---------------------------------------------------------------- what another studio's team reads

const other = { id: "b", slug: "north", studio: "North Studio", soundSets: ["freepd"] };

test("the first agency's team reads the engine's words as they are", () => {
  for (const line of ["Claude is planning the cut", "Claude's v2 is ready for your check: Launch", "Apify rejected the token (APIFY_TOKEN)."]) assert.equal(forTeam(line, FIRST), line);
});

test("another studio's team never reads the name of the AI", () => {
  assert.equal(forTeam("Claude is planning the cut", other), "The AI is planning the cut");
  assert.equal(forTeam("Claude's v2 is ready for your check: Launch", other), "The AI's v2 is ready for your check: Launch");
  assert.equal(forTeam("Claude couldn't finish the edit: Launch", other), "The AI couldn't finish the edit: Launch");
  assert.equal(forTeam("The engine couldn't reach Claude. Check its network connection, then retry.", other), "The engine couldn't reach the AI. Check its network connection, then retry.");
  assert.equal(forTeam("Claude returned an error (400): Claude is overloaded", other), "The AI returned an error (400): the AI is overloaded");
});

test("a setup problem is told without the name of a service or a key", () => {
  assert.equal(forTeam("Claude isn't connected: the edit engine has no ANTHROPIC_API_KEY.", other), "The AI isn't connected right now.");
  assert.equal(forTeam("Claude rejected the engine's API key. Check ANTHROPIC_API_KEY.", other), "The AI isn't connected right now.");
  assert.equal(forTeam("The trend researcher needs APIFY_TOKEN in the engine's environment.", other), "The trend research isn't connected right now.");
  assert.equal(forTeam("Apify rejected the token (APIFY_TOKEN).", other), "The trend research isn't connected right now.");
  assert.equal(forTeam("The Apify account is out of credit for this month.", other), "The trend research has used up this month's allowance.");
  assert.equal(forTeam("Apify returned 502 for apify~instagram-scraper.", other), "The search for reels failed (502). Try again later.");
  assert.equal(forTeam("Apify found no usable reels for these hashtags and accounts. Try broader hashtags.", other), "The search found no usable reels for these hashtags and accounts. Try broader hashtags.");
  assert.equal(forTeam("This footage is in Google Drive, but the engine has no Google service account key (GOOGLE_SERVICE_ACCOUNT_FILE).", other), "This footage is in Google Drive, but Google Drive isn't connected right now.");
  for (const line of ["Claude isn't connected: the edit engine has no ANTHROPIC_API_KEY.", "Apify returned 500 for x.", "Couldn't watch Instagram: The trend researcher needs APIFY_TOKEN in the engine's environment."]) {
    assert.doesNotMatch(forTeam(line, other), /Claude|Apify|ANTHROPIC|APIFY|[A-Z]{3,}_[A-Z]{3,}/);
  }
});

test("words that name nothing pass through", () => {
  for (const line of ["Rendering 12.4s", "Watching the footage", "Not enough credits.", "The AI is busy right now. Try again in a few minutes."]) assert.equal(forTeam(line, other), line);
});
