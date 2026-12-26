import assert from "node:assert/strict";
import { test } from "node:test";
import { problemOf } from "./problems.ts";
import { onlineVideo, readCut, readSettings, type Range } from "./settings.ts";
import { endAt, keeps, reach, readTalk, sayOf, startAt, stretchesOf, withWords, without } from "./talk.ts";

// Ten words a sentence, a word a second.
const talk = readTalk({ v: 1, words: Array.from({ length: 600 }, (_, i) => [i, i + 0.8, `w${i}`]), sentences: Array.from({ length: 60 }, (_, i) => [i * 10, i * 10 + 9, 0, 0]) })!;

test("sentences around a clip, in one stretch or two", () => {
  const one = stretchesOf(talk, [[200, 239]], 2);
  assert.equal(one.length, 1);
  assert.deepEqual(one[0].sentences.map((s) => s.first), [180, 190, 200, 210, 220, 230, 240, 250]);
  assert.equal(stretchesOf(talk, [[0, 9], [500, 509]], 2).length, 2);
  assert.equal(readTalk({ words: [] }), null);
});

test("words go out and come back", () => {
  let r: Range[] = [[200, 239]];
  r = without(r, 210, 219);
  assert.deepEqual(r, [[200, 209], [220, 239]]);
  assert.ok(!keeps(r, 215));
  r = withWords(r, 210, 219);
  assert.deepEqual(r, [[200, 239]]);
  assert.deepEqual(withWords(r, 190, 199), [[190, 239]]);
  assert.deepEqual(withWords(r, 250, 259), [[200, 239], [250, 259]]);
  assert.deepEqual(withWords([], 5, 9), [[5, 9]]);
});

test("a clip that doesn't play in the order it was said keeps its order", () => {
  const r: Range[] = [[300, 319], [100, 119]];
  assert.deepEqual(withWords(r, 120, 129), [[300, 319], [100, 129]]);
  assert.deepEqual(withWords(r, 290, 299), [[290, 319], [100, 119]]);
  assert.equal(sayOf(talk, [[300, 301], [100, 100]]), "w300 w301 w100");
});

test("a clip starts and stops on a word", () => {
  const r: Range[] = [[200, 209], [220, 239]];
  assert.deepEqual(startAt(r, 205), [[205, 209], [220, 239]]);
  assert.deepEqual(startAt(r, 225), [[225, 239]]);
  assert.deepEqual(endAt(r, 230), [[200, 209], [220, 230]]);
  assert.deepEqual(endAt(r, 204), [[200, 204]]);
  assert.deepEqual(reach(r, 195), [[195, 209], [220, 239]]);
  assert.deepEqual(reach(r, 245), [[200, 209], [220, 245]]);
  assert.deepEqual(reach(r, 215), r);
});

test("settings and cuts are read whatever was saved", () => {
  const s = readSettings({ count: 999, length: "huge", versions: 7, label: "  #pub " });
  assert.equal(s.count, null);
  assert.equal(s.length, "auto");
  assert.equal(s.versions, 3);
  assert.equal(s.label, "#pub");
  assert.equal(s.titles, true);
  assert.deepEqual(readCut({ ranges: [[3, 1], [4, 9], "x"], opening: 5 }).ranges, [[4, 9]]);
  assert.equal(readCut({ ranges: [[4, 9]], opening: 5 }).opening, 0);
});

test("only the sites people publish videos on", () => {
  assert.ok(onlineVideo("https://www.youtube.com/watch?v=abc"));
  assert.ok(onlineVideo("https://youtu.be/abc"));
  for (const bad of ["http://youtube.com/x", "https://youtube.com.evil.io/x", "https://192.168.0.10/x", "file:///etc/passwd", "https://user@youtube.com/x", "https://youtube.com:8080/x", "nope"]) assert.equal(onlineVideo(bad), null, bad);
});

test("what stopped is said in one clear sentence, never the engine's own words", () => {
  assert.match(problemOf("The engine can't open a file in Google Drive. Check it's shared with x@y.").fr, /partagée/);
  assert.match(problemOf("This video is private. Put it in Google Drive and paste its link.").en, /private/);
  assert.match(problemOf("Nobody speaks in rushes.mov: clips are cut on what people say.").fr, /Personne ne parle/);
  for (const raw of [null, "ffmpeg exited with 254: [in#1 @ 0x755]", "The model isn't connected: no KEY."]) assert.match(problemOf(raw).en, /on our side/);
});
