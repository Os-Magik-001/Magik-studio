import assert from "node:assert/strict";
import { test } from "node:test";
import { pictureUrl } from "../src/client-pictures.ts";

const big = "https://scontent-iad6-1.cdninstagram.com/v/big.jpg?x=1";
const small = "https://scontent.xx.fbcdn.net/v/small.jpg";

test("a client's picture is the account's own, the largest first", () => {
  assert.equal(pictureUrl([{ username: "Corner.Bakery", profilePicUrl: small, profilePicUrlHD: big }], "corner.bakery"), big);
  assert.equal(pictureUrl([{ username: "corner.bakery", profilePicUrl: small }], "corner.bakery"), small);
  assert.equal(pictureUrl([{ username: "someone.else", profilePicUrlHD: big }], "corner.bakery"), null);
  assert.equal(pictureUrl([{}], "corner.bakery"), null);
  assert.equal(pictureUrl([], "corner.bakery"), null);
});

test("a picture only comes from Instagram's own servers", () => {
  for (const url of ["http://scontent.cdninstagram.com/a.jpg", "https://cdninstagram.com.evil.test/a.jpg", "https://evilcdninstagram.com/a.jpg", "https://scontent.cdninstagram.com:8080/a.jpg", "file:///etc/passwd", "not a link"])
    assert.equal(pictureUrl([{ username: "a", profilePicUrlHD: url }], "a"), null, url);
});
