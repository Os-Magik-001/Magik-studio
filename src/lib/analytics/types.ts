// Analytics, shared by the server (what is read from Meta and Google and stored) and the pages
// (what is drawn). A "page" here is anything with numbers of its own: an Instagram account, a
// Facebook Page, a YouTube channel, a website, or a site as Google Search sees it.

import { l, type L } from "@/lib/i18n";

export const KINDS = ["instagram", "facebook", "youtube", "website", "search"] as const;
export type Kind = (typeof KINDS)[number];
export type Provider = "meta" | "google";

// The colour a page keeps in every chart. The order is the one the palette was checked in
// (colour-blind safe side by side on the windows' dark glass): don't reorder or add without
// checking again. Names in English and French: show them with t().
export const KIND: Record<Kind, { name: L; color: string; social: boolean; provider: Provider; audience: L }> = {
  instagram: { name: l("Instagram", "Instagram"), color: "#d55181", social: true, provider: "meta", audience: l("followers", "abonnés") },
  facebook: { name: l("Facebook", "Facebook"), color: "#3987e5", social: true, provider: "meta", audience: l("followers", "abonnés") },
  youtube: { name: l("YouTube", "YouTube"), color: "#d95926", social: true, provider: "google", audience: l("subscribers", "abonnés") },
  website: { name: l("Website", "Site web"), color: "#199e70", social: false, provider: "google", audience: l("visitors", "visiteurs") },
  search: { name: l("Google Search", "Recherche Google"), color: "#c98500", social: false, provider: "google", audience: l("searchers", "internautes") },
};

export const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);

// A day's numbers. Social pages: followers (the total that day), follows (new that day), views,
// reach, interactions and their parts. Websites: sessions, users, pageviews, conversions, and
// sessions by channel. Search: clicks, impressions, and the average position.
export type DayMetrics = {
  followers?: number;
  follows?: number;
  views?: number;
  reach?: number;
  interactions?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  profile_visits?: number;
  link_clicks?: number;
  watch_minutes?: number;
  sessions?: number;
  users?: number;
  new_users?: number;
  pageviews?: number;
  engaged_sessions?: number;
  conversions?: number;
  clicks?: number;
  impressions?: number;
  position?: number;
  channels?: Record<string, number>;
};
export type MetricKey = Exclude<keyof DayMetrics, "channels">;

export type PostKind = "reel" | "video" | "short" | "image" | "carousel" | "text" | "link" | "live";
export const POST_KIND: Record<PostKind, { one: L; many: L }> = {
  reel: { one: l("Reel", "Reel"), many: l("Reels", "Reels") },
  video: { one: l("Video", "Vidéo"), many: l("Videos", "Vidéos") },
  short: { one: l("Short", "Short"), many: l("Shorts", "Shorts") },
  image: { one: l("Photo", "Photo"), many: l("Photos", "Photos") },
  carousel: { one: l("Carousel", "Carrousel"), many: l("Carousels", "Carrousels") },
  text: { one: l("Text post", "Publication texte"), many: l("Text posts", "Publications texte") },
  link: { one: l("Link post", "Publication lien"), many: l("Link posts", "Publications lien") },
  live: { one: l("Live", "Direct"), many: l("Lives", "Directs") },
};

export type PostNumbers = {
  views?: number;
  reach?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  interactions?: number;
  follows?: number;
  // Seconds watched on average, and the share of the video that is (0 to 1).
  avg_watch_seconds?: number;
  retention?: number;
  watch_minutes?: number;
  // The share of views that left within three seconds (0 to 1), and reposts: Instagram only.
  skip_rate?: number;
  reposts?: number;
  // Someone who opened the profile from it: photos and carousels only.
  profile_visits?: number;
  // An Instagram post also put on Facebook: its views there, and both places together for the rest.
  facebook_views?: number;
  total_reach?: number;
  total_likes?: number;
  total_comments?: number;
  // A Facebook post's views by people who follow the Page, and by those who don't.
  follower_views?: number;
  other_views?: number;
};
// curve: the share of a Facebook video's viewers still there (0 to 1), at even steps from its
// start to its end. Instagram doesn't share its own.
export type PostMetrics = PostNumbers & { curve?: number[] };

// How a post stood at the end of a day: its views, the people reached, its interactions so far.
// In its first two days it is noted every hour: h, the hours since it went out.
export type Standing = { d: string; v: number; r?: number; i?: number; h?: number };
// The hours a new post is followed one by one.
export const HOURLY = 48;

// What a provider reports, before it is stored.
export type Found = {
  kind: Kind;
  externalId: string;
  name: string;
  handle?: string | null;
  url?: string | null;
  picture?: string | null;
  followers?: number | null;
  timezone?: string | null;
  details?: Record<string, unknown>;
};

export type ReadPost = {
  externalId: string;
  kind: PostKind;
  caption: string | null;
  url: string | null;
  thumbnail: string | null;
  postedAt: string;
  seconds?: number | null;
  metrics: PostMetrics;
  // The example's posts come with their past days; a real one's are noted as they are read.
  history?: Standing[];
};

export type Reading = {
  profile?: { name?: string; handle?: string | null; url?: string | null; picture?: string | null; followers?: number | null; timezone?: string | null };
  // Each day's numbers are merged into what is already stored for that day.
  days: { day: string; metrics: DayMetrics }[];
  posts: ReadPost[];
  // Lists, by key (see BREAKDOWN below): each replaces the stored one.
  breakdowns: Record<string, unknown[]>;
  // Part of the page was refused for a reason the person can fix (a permission they left out):
  // what did arrive is stored, and this is shown with the page until a reading goes through whole.
  warning?: string | null;
};

// The lists a page can have. Those that depend on the period exist once per period: "pages:28".
export const PERIODS = [7, 28, 90] as const;
export type Period = (typeof PERIODS)[number];
export const isPeriod = (n: number): n is Period => (PERIODS as readonly number[]).includes(n);

export type AgeRow = { label: string; women: number; men: number; other: number };
export type LabelRow = { label: string; value: number };
// The two lists of who saw the page's posts (followers or not) and on what (reels, stories...),
// one per period: "viewers:28", "surfaces:28". Their labels are these keys.
export const VIEWERS: Record<string, L> = { followers: l("Followers", "Abonnés"), others: l("Non-followers", "Non-abonnés") };
export const SURFACES: Record<string, L> = { reels: l("Reels", "Reels"), posts: l("Posts", "Publications"), stories: l("Stories", "Stories"), ads: l("Ads", "Publicités"), lives: l("Lives", "Directs") };
// Followers online by weekday (0 = Sunday) and hour, in the page's time zone: 7 x 24 averages.
export type OnlineRow = { weekday: number; hours: number[] };
export type PageRow = { label: string; views: number; users: number; seconds: number };
export type SourceRow = { label: string; sessions: number; users: number; conversions: number };
export type QueryRow = { label: string; clicks: number; impressions: number; position: number };

// The rows the pages read (a few columns of the tables, as stored).
export type AccountRow = {
  id: string;
  connection_id: string;
  client_id: string | null;
  kind: Kind;
  external_id: string;
  name: string;
  handle: string | null;
  url: string | null;
  picture_url: string | null;
  active: boolean;
  followers: number | null;
  timezone: string;
  synced_at: string | null;
  sync_error: string | null;
  sync_started_at: string | null;
};

export type DayRow = { account_id: string; day: string; metrics: DayMetrics };
export type PostRow = {
  id: string;
  account_id: string;
  kind: PostKind;
  caption: string | null;
  url: string | null;
  thumbnail_url: string | null;
  // Our own copy of the picture (Meta's link above stops working after a few days).
  picture_path: string | null;
  posted_at: string;
  seconds: number | null;
  metrics: PostMetrics;
};

// "studio" (the studio's own pages) or a client's id.
export type Scope = { clientId: string | null };
export const scopeParam = (scope: Scope) => scope.clientId ?? "studio";
