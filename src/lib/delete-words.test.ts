// What the delete buttons say and accept:  node --test src/lib/delete-words.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { clientAsk, sameName } from "./delete-words.ts";
import { translator } from "./i18n.ts";

test("the name typed to confirm: as a phone or a hurry writes it, but never another client's", () => {
  for (const typed of ["L'Atelier Démo", "l’atelier démo ", "L'ATELIER  DEMO", "L'Atelier Démo"]) assert.ok(sameName(typed, "L'Atelier Démo"), typed);
  for (const typed of ["", " ", "L'Atelier", "Atelier Démo", "L'Atelier Démo 2"]) assert.ok(!sameName(typed, "L'Atelier Démo"), typed);
});

test("a client's folder, said in a line", () => {
  const holds = { videos: 2, invoices: 1, contracts: 0, people: 1 };
  assert.equal(clientAsk(translator("en"), holds), "Everything in their folder goes for good: 2 videos with their files, 1 invoice, and 1 sign-in.");
  assert.equal(clientAsk(translator("fr"), holds), "Tout son dossier sera supprimé pour de bon : 2 vidéos et leurs fichiers, 1 facture et 1 accès.");
  assert.equal(clientAsk(translator("en"), undefined), "The client and their folder go for good.");
});
