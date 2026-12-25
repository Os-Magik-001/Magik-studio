import assert from "node:assert/strict";
import { test } from "node:test";
import { friendlyError } from "./errors.ts";

test("what stops the engine is said plainly, without a key or a service's name", () => {
  const missing = "The trend researcher needs APIFY_TOKEN in the engine's environment.";
  assert.equal(friendlyError(missing, "fr"), "La recherche de tendances n'est pas connectée pour le moment.");
  assert.equal(friendlyError(missing, "en"), "The trend research isn't connected right now.");
  assert.equal(friendlyError("Claude's edit plan came back incomplete.", "fr"), "La réponse est incomplète. Réessayez.");
  assert.equal(friendlyError("There's no footage on this video.", "fr"), "Cette vidéo n'a pas encore d'images.");
});

test("footage nobody shared names the address to share it with", () => {
  assert.equal(friendlyError("The engine can't open a file in Google Drive. Check it's shared with robot@drive.example.", "fr"), "Google Drive refuse d'ouvrir les images. Partagez-les avec robot@drive.example.");
});

test("what someone wrote is left as it is", () => {
  for (const said of ["Claude est passé au studio", "Le client veut un plan plus court", "Shared with the team"]) assert.equal(friendlyError(said, "fr"), said);
});
