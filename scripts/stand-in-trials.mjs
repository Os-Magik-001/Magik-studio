// Posting trial reels, for local tests (scripts/analytics-stand-in.mjs answers with it). It takes a
// reel the way Meta's guide to content publishing says (a container, then media_publish), fetches
// the video and the cover itself as Instagram does, and refuses what the guide refuses.
//
//   /__trials                 the containers and the reels it holds; /__trialsreset empties it
//   /__trialsay?what=...      the next call is refused: followers, limit, daily, spam, restricted,
//                             permission, busy (&at=publish: when it is asked to publish; &times=3)
//   /__trialslow?seconds=60   how long a container takes (3 unless said)
//   /__trialbad?code=2207026  the next container fails with that code
//   /__triallost?on=1         the next reel is published, but the connection is cut before the answer
//   /__trialblind?on=1        the numbers of trials are refused
//   /__trialnopublish?on=1    sign-ins aren't given the right to publish
//   /__trialviews?id=...&v=900   a reel's views are that many from now on
const containers = new Map();
const reels = new Map();
let refuse = null;
let slow = 3;
let bad = null;
let lost = false;
let blind = false;
export let noPublish = false;

const error = (message, code, subcode, title, more = {}) => ({ error: { message, type: "OAuthException", code, ...(subcode ? { error_subcode: subcode } : {}), ...(title ? { error_user_title: title, error_user_msg: message } : {}), is_transient: false, fbtrace_id: "x", ...more } });
const REFUSALS = {
  followers: error("The instagram account does not meet the trial reel follower requirement to create trial reels", 100, undefined, "Trial Reel Not Enough Followers:"),
  limit: error("You reached maximum number of trial reels that is allowed to be published by Content Publishing API.", 9, undefined, "Trial Reel Limit Reached"),
  daily: error("The user has reached the maximum number of posts that can be published in 24 hours", 9, 2207042),
  spam: error("The publishing action is suspected to be spam.", 4, 2207051),
  restricted: error("The Instagram professional account is inactive, checkpointed, or restricted.", 25, 2207050),
  permission: error("(#10) Application does not have permission for this action", 10),
  busy: error("An unexpected error has occurred. Please retry your request later.", 2, undefined, undefined, { is_transient: true }),
};

export function trialsControl(host, q) {
  if (host === "__trials") return { containers: Object.fromEntries(containers), reels: Object.fromEntries(reels) };
  if (host === "__trialsreset") { containers.clear(); reels.clear(); refuse = bad = null; slow = 3; lost = blind = noPublish = false; return { ok: true }; }
  if (host === "__trialsay") { refuse = q.get("what") ? { what: q.get("what"), at: q.get("at") || "container", times: Number(q.get("times") || 1) } : null; return { refuse }; }
  if (host === "__trialslow") { slow = Number(q.get("seconds") ?? 3); return { slow }; }
  if (host === "__trialbad") { bad = q.get("code"); return { bad }; }
  if (host === "__triallost") { lost = q.get("on") === "1"; return { lost }; }
  if (host === "__trialblind") { blind = q.get("on") === "1"; return { blind }; }
  if (host === "__trialnopublish") { noPublish = q.get("on") === "1"; return { noPublish }; }
  if (host === "__trialviews") { const r = reels.get(q.get("id")); if (r) r.fixed = Number(q.get("v")); return r ?? { error: "no such reel" }; }
  return null;
}

const turn = (at) => {
  if (!refuse || refuse.at !== at) return null;
  const said = REFUSALS[refuse.what];
  if (--refuse.times <= 0) refuse = null;
  return said;
};

// What Instagram finds when it fetches a file: its first bytes.
async function fetched(url, want) {
  try {
    const res = await fetch(url, { headers: { range: "bytes=0-65535" } });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!res.ok) return `HTTP ${res.status}`;
    if (want === "video" && bytes.toString("latin1", 4, 8) !== "ftyp") return "not an MP4";
    if (want === "video" && !bytes.includes("moov")) return "moov isn't at the front";
    if (want === "cover" && (bytes[0] !== 0xff || bytes[1] !== 0xd8)) return "not a JPEG";
    return null;
  } catch (e) {
    return String(e.message ?? e);
  }
}

// `accounts`: the Instagram ids this Meta knows. Null: not a question about posting. "cut": the
// connection is to be cut without an answer.
export async function trialsCall(method, path, q, raw, accounts, token) {
  const [a, b] = path.split("/").filter(Boolean);
  const f = method === "POST" ? new URLSearchParams(raw) : q;
  if (method === "POST" && b === "media" && accounts.includes(a)) {
    const said = turn("container");
    if (said) return [400, said];
    if (f.get("media_type") !== "REELS" || !f.get("video_url")) return [400, error("(#100) The parameter video_url is required", 100)];
    let trial = null;
    if (f.has("trial_params")) {
      try { trial = JSON.parse(f.get("trial_params")); } catch { return [400, error("(#100) trial_params must be an object", 100)]; }
      if (!["MANUAL", "SS_PERFORMANCE"].includes(trial.graduation_strategy)) return [400, error("(#100) graduation_strategy must be one of {MANUAL, SS_PERFORMANCE}", 100)];
    }
    if ((f.get("caption") ?? "").length > 2200) return [400, error("The caption was too long.", 36004, 2207010)];
    const id = String(17880000000000000n + BigInt(Date.now()) + BigInt(containers.size));
    const c = { account: a, caption: f.get("caption") ?? "", cover: !!f.get("cover_url"), trial, made: Date.now(), ready: Date.now() + slow * 1000, token: token.slice(0, 12), problem: null, video: new URL(f.get("video_url")).pathname };
    containers.set(id, c);
    c.problem = bad ? `Error: Media upload has failed with error code ${bad}` : await fetched(f.get("video_url"), "video").then((p) => p && `Error: ${p} 2207052`);
    if (!c.problem && f.get("cover_url")) c.problem = await fetched(f.get("cover_url"), "cover").then((p) => p && `Error: cover, ${p} 2207052`);
    bad = null;
    return [200, { id }];
  }
  if (method === "POST" && b === "media_publish" && accounts.includes(a)) {
    const c = containers.get(f.get("creation_id"));
    if (!c || c.account !== a) return [400, error("The requested resource does not exist", 24, 2207006)];
    if (c.published) return [400, error("The media has already been published", 9, 2207006)];
    if (c.problem || Date.now() < c.ready) return [400, error("The media is not ready for publishing, please wait for a moment", 9007, 2207027)];
    const said = turn("publish");
    if (said) return [400, said];
    const id = String(17950000000000000n + BigInt(Date.now()) + BigInt(reels.size));
    c.published = id;
    reels.set(id, { account: a, container: f.get("creation_id"), caption: c.caption, trial: c.trial, at: Date.now(), pace: 0.6 + ((reels.size * 7) % 10) / 8 });
    if (lost) { lost = false; return "cut"; }
    return [200, { id }];
  }
  if (method !== "GET") return null;
  if (containers.has(a) && !b) {
    const c = containers.get(a);
    const status_code = c.published ? "PUBLISHED" : c.problem ? "ERROR" : Date.now() - c.made > 86_400_000 ? "EXPIRED" : Date.now() < c.ready ? "IN_PROGRESS" : "FINISHED";
    return [200, { id: a, status_code, status: c.problem ?? `${status_code[0]}${status_code.slice(1).toLowerCase()}: Media.` }];
  }
  if (reels.has(a) && !b) return [200, { id: a, permalink: `https://www.instagram.com/reel/T${a.slice(-9)}/`, media_product_type: "REELS", timestamp: new Date(reels.get(a).at).toISOString() }];
  if (reels.has(a) && b === "insights") {
    if (blind) return [400, error("(#10) This media's insights aren't available", 10)];
    const r = reels.get(a);
    const views = r.fixed ?? Math.round(400 * r.pace * (1 + (Date.now() - r.at) / 600_000));
    const all = { views, reach: Math.round(views * 0.83), likes: Math.round(views * 0.06), comments: Math.round(views * 0.006), shares: Math.round(views * 0.012), saved: Math.round(views * 0.015), total_interactions: Math.round(views * 0.093), ig_reels_avg_watch_time: Math.round(6200 * r.pace), ig_reels_video_view_total_time: views * 6200, reels_skip_rate: Math.round(58 - 20 * r.pace) };
    const names = (q.get("metric") ?? "").split(",");
    const unknown = names.find((m) => !(m in all));
    if (unknown) return [400, error(`(#100) metric[0] must be one of the following values: ${unknown} isn't`, 100)];
    return [200, { data: names.map((name) => ({ name, period: "lifetime", values: [{ value: all[name] }] })) }];
  }
  // The latest reels, for one whose number was never heard.
  if (accounts.includes(a) && b === "media" && q.get("fields") === "id,caption,permalink,timestamp,media_product_type")
    return [200, { data: [...reels].filter(([, r]) => r.account === a).reverse().slice(0, 25).map(([id, r]) => ({ id, caption: r.caption, permalink: `https://www.instagram.com/reel/T${id.slice(-9)}/`, timestamp: new Date(r.at).toISOString(), media_product_type: "REELS" })) }];
  return null;
}
