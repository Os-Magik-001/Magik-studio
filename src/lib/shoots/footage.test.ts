// Footage, video by video:  node --test "src/lib/shoots/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { dropState, folderName, folderNumber, matchFolders, nextWaiting } from "./footage.ts";

const VIDEOS = [
  { id: "a", title: "Le café qui réveille le quartier" },
  { id: "b", title: "5 erreurs avec votre espresso" },
  { id: "c", title: "Visite de la torréfaction" },
];

test("a folder's number is read, a date or a title's number is not", () => {
  assert.equal(folderNumber("2"), 2);
  assert.equal(folderNumber("02 - Titre"), 2);
  assert.equal(folderNumber("Vidéo 3"), 3);
  assert.equal(folderNumber("video_04"), 4);
  assert.equal(folderNumber("Reel #5 café"), 5);
  assert.equal(folderNumber("2026-01-05"), null);
  assert.equal(folderNumber("05-01-2026"), null);
  assert.equal(folderNumber("Les 5 erreurs"), null);
  assert.equal(folderNumber("100CANON"), null);
  assert.equal(folderNumber("0"), null);
});

test("folders named with numbers go to the videos in order", () => {
  assert.deepEqual(matchFolders(["Vidéo 3", "Vidéo 1", "Vidéo 2"], VIDEOS), ["c", "a", "b"]);
});

test("a title wins over a number", () => {
  // "5 erreurs" is the second video's title, not the fifth video.
  assert.deepEqual(matchFolders(["5 erreurs espresso", "cafe quartier", "torrefaction"], VIDEOS), ["b", "a", "c"]);
});

test("the names the page suggests always find their video", () => {
  const long = [...VIDEOS, { id: "d", title: "Pourquoi tout le monde parle de cette boulangerie cachée au fond de la ruelle" }, { id: "e", title: "Pourquoi tout le monde parle de cette boulangerie: la suite" }];
  assert.deepEqual(matchFolders(long.map((v, i) => folderName(i, v.title)), long), ["a", "b", "c", "d", "e"]);
});

test("what isn't clear is left to choose, and a video is never given twice", () => {
  assert.deepEqual(matchFolders(["B-roll", "Audio"], VIDEOS), [null, null]);
  assert.deepEqual(matchFolders(["Vidéo 1", "1 - encore"], VIDEOS), ["a", null]);
  assert.deepEqual(matchFolders(["Vidéo 9"], VIDEOS), [null]);
  // The same title twice: the number decides.
  const same = [{ id: "x", title: "Témoignage client" }, { id: "y", title: "Témoignage client" }];
  assert.deepEqual(matchFolders(["2 - Témoignage client", "1 - Témoignage client"], same), ["y", "x"]);
  assert.deepEqual(matchFolders(["Témoignage client"], same), [null]);
});

test("a folder's suggested name is short and safe", () => {
  assert.equal(folderName(0, "Le café: avant/après"), "1 - Le café avant après");
  assert.ok(folderName(11, "x".repeat(200)).length < 50);
});

test("the next video is the first one still waiting, back to the start after the last", () => {
  const v = [{ id: "a", done: false }, { id: "b", done: true }, { id: "c", done: false }];
  assert.equal(nextWaiting(v, "a")?.id, "c");
  assert.equal(nextWaiting(v, "c")?.id, "a");
  assert.equal(nextWaiting([{ id: "a", done: false }, { id: "b", done: true }], "a"), null);
  assert.equal(dropState({ files: 0, done: false }), "empty");
  assert.equal(dropState({ files: 2, done: false }), "some");
  assert.equal(dropState({ files: 2, done: true }), "done");
});
