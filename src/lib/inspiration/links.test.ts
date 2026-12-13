import { test } from "node:test";
import assert from "node:assert/strict";
import { embedUrl, parseCreatorQuery, parseVideoLink, profileUrl } from "./links.ts";

test("a creator by handle, @handle or profile link", () => {
  assert.deepEqual(parseCreatorQuery("@Sara.Naturo"), { kind: "handle", platform: "instagram", handle: "sara.naturo" });
  assert.deepEqual(parseCreatorQuery("garyvee"), { kind: "handle", platform: "instagram", handle: "garyvee" });
  assert.deepEqual(parseCreatorQuery("https://www.instagram.com/garyvee/?igsh=abc123&utm_source=qr"), { kind: "handle", platform: "instagram", handle: "garyvee" });
  assert.deepEqual(parseCreatorQuery("instagram.com/garyvee"), { kind: "handle", platform: "instagram", handle: "garyvee" });
  assert.deepEqual(parseCreatorQuery("https://www.tiktok.com/@khaby.lame?lang=fr"), { kind: "handle", platform: "tiktok", handle: "khaby.lame" });
  assert.deepEqual(parseCreatorQuery("   "), { kind: "empty" });
});

test("a creator by name gives handles to look up", () => {
  const q = parseCreatorQuery("Sara Naturopathe");
  assert.equal(q.kind, "name");
  assert.deepEqual(q.kind === "name" && q.candidates, ["saranaturopathe", "sara.naturopathe", "sara_naturopathe"]);
  const accents = parseCreatorQuery("Clinique Ozone Plüs");
  assert.deepEqual(accents.kind === "name" && accents.candidates[0], "cliniqueozoneplus");
});

test("links that aren't profiles are refused", () => {
  assert.equal(parseCreatorQuery("https://www.instagram.com/reel/C1abcDEF/").kind, "error");
  assert.equal(parseCreatorQuery("https://evil.example.com/garyvee").kind, "error");
  assert.equal(parseCreatorQuery("https://instagram.com.evil.com/garyvee").kind, "error");
  assert.equal(parseCreatorQuery("javascript:alert(1)").kind, "name");
});

test("reference videos: Instagram and TikTok, cleaned", () => {
  assert.deepEqual(parseVideoLink("https://www.instagram.com/reel/C9xYz_12AB/?igsh=MTZ"), { platform: "instagram", url: "https://www.instagram.com/reel/C9xYz_12AB/", code: "C9xYz_12AB", type: "reel", handle: null });
  assert.deepEqual(parseVideoLink("https://www.instagram.com/natgeo/p/C9xYz_12AB/"), { platform: "instagram", url: "https://www.instagram.com/p/C9xYz_12AB/", code: "C9xYz_12AB", type: "p", handle: "natgeo" });
  assert.deepEqual(parseVideoLink("https://www.tiktok.com/@scout2015/video/6718335390845095173?is_from_webapp=1&sender_device=pc"), {
    platform: "tiktok",
    url: "https://www.tiktok.com/@scout2015/video/6718335390845095173",
    id: "6718335390845095173",
    handle: "scout2015",
  });
  assert.deepEqual(parseVideoLink("https://vm.tiktok.com/ZMh1AbCdE/"), { platform: "tiktok", short: "https://vm.tiktok.com/ZMh1AbCdE/" });
  assert.deepEqual(parseVideoLink("tiktok.com/t/ZTabc123/"), { platform: "tiktok", short: "https://www.tiktok.com/t/ZTabc123/" });
  assert.ok("error" in parseVideoLink("https://www.instagram.com/natgeo/"));
  assert.ok("error" in parseVideoLink("https://www.youtube.com/shorts/abc"));
  assert.ok("error" in parseVideoLink("https://tiktok.com.evil.io/@a/video/123456789"));
});

test("embeds and profile links", () => {
  assert.equal(embedUrl({ platform: "instagram", url: "https://www.instagram.com/p/C9xYz_12AB/" }), "https://www.instagram.com/p/C9xYz_12AB/embed/");
  assert.equal(embedUrl({ platform: "tiktok", url: "https://www.tiktok.com/@scout2015/video/6718335390845095173" }), "https://www.tiktok.com/player/v1/6718335390845095173?autoplay=1&description=1&music_info=1&rel=0");
  assert.equal(profileUrl("tiktok", "khaby.lame"), "https://www.tiktok.com/@khaby.lame");
});
