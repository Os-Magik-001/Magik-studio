// The starter set every studio can begin with, so a Library and a Motion prompts page are never
// empty (see @/lib/agency-starter, which copies it into an agency).
//
// The reference videos are reels the studio's owner chose as styles to make, each named for what
// a client sees in it, not for its account. Their covers are in src/assets/library-starter. The
// motion prompts are the studio's own, written for the engine's motion templates.

export type StarterVideo = { url: string; title: string; tags: string[]; note: string; cover: string };

const reel = (code: string) => `https://www.instagram.com/reel/${code}/`;

export const STARTER_VIDEOS: StarterVideo[] = [
  {
    url: reel("Dc_EqJhRPKx"),
    title: "Several speakers, one countdown",
    tags: ["team", "countdown", "big titles"],
    note: "Five people take turns on a countdown: a quick whip from one to the next, and a huge word behind each of them.",
    cover: "dceqjhrpkx.jpg",
  },
  {
    url: reel("Dcs7yySRlnZ"),
    title: "The expert, room by room",
    tags: ["talking head", "premium", "titles"],
    note: "One person talking to the camera, in a new room every few seconds, with big titles behind her and a zoom on the line that matters.",
    cover: "dcs7yysrlnz.jpg",
  },
  {
    url: reel("Deg3CWyRy4C"),
    title: "Numbers that come alive",
    tags: ["talking head", "stats", "graphics"],
    note: "Every figure she says becomes a graphic on the word: a counter, a big percentage, the logos she names.",
    cover: "deg3cwyry4c.jpg",
  },
  {
    url: reel("DNiTQiExBW-"),
    title: "Client reviews on screen, in one take",
    tags: ["testimonials", "one take", "short"],
    note: "Fifteen seconds and no cuts: the reviews appear beside her while she speaks.",
    cover: "dnitqiexbw.jpg",
  },
  {
    url: reel("Dehl5irvggc"),
    title: "Walk and talk, with drawn graphics",
    tags: ["walk and talk", "outdoors", "proof"],
    note: "Filmed walking outside; a line and a proof card are drawn over the picture as he makes his point.",
    cover: "dehl5irvggc.jpg",
  },
  {
    url: reel("DPzmN55D8BK"),
    title: "Comedy: the types of people",
    tags: ["comedy", "freeze frame", "team"],
    note: "One walk through a scene; the picture freezes on each character with a big title, then moves on.",
    cover: "dpzmn55d8bk.jpg",
  },
  {
    url: reel("DdO63LGPBsn"),
    title: "Motion design: the 3D phone",
    tags: ["motion design", "no talking", "app"],
    note: "All animation, nothing filmed: a 3D phone, screens flying by, words changing with the music.",
    cover: "ddo63lgpbsn.jpg",
  },
  {
    url: reel("DXzurbATRQT"),
    title: "Motion design: a glowing opener",
    tags: ["motion design", "logo", "no talking"],
    note: "No cuts at all: sweeps of light, text that turns from one phrase into the next, and the logo to finish.",
    cover: "dxzurbatrqt.jpg",
  },
];

// The tags are the Motion prompts page's own (@/lib/motion-prompts).
export type StarterPrompt = { title: string; prompt: string; tags: string[]; notes: string };

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: "Hook: one huge word per beat",
    tags: ["Kinetic type"],
    prompt:
      "Open on a flat field of the brand's main colour. One huge word per beat, three words in all, each replacing the last on a hard cut and settling from 110% to 100% in four frames. The third word lands in the accent colour and holds half a second before the first shot.",
    notes: "A hook when the footage has no strong opening shot.",
  },
  {
    title: "A number that counts up",
    tags: ["Charts"],
    prompt:
      "A frosted card turns to face the camera. A number counts from zero to its value in 0.8 seconds, goes one past it and settles back; a short label fades in under it. A thin line in the accent colour draws itself under the label.",
    notes: "For one proof figure: reviews, years in business, clients served.",
  },
  {
    title: "The phone with the profile",
    tags: ["Phone"],
    prompt:
      "A 3D phone tumbles in from the right and settles upright, turned slightly to the left. The profile or the app plays on its screen. Three posts lift off the screen as cards and fan out, then fall back in as the phone leaves upward.",
    notes: "For 'follow us' and 'book in the app' moments.",
  },
  {
    title: "Three steps, drawn",
    tags: ["Diagrams"],
    prompt:
      "Three round nodes appear from left to right, each popping in as its step is said; a line draws from one to the next when the speaker moves on. The step being explained is filled with the accent colour, the others stay as outlines. Each node carries one or two words, no more.",
    notes: "How it works, in three steps.",
  },
  {
    title: "Before and after, with a wipe",
    tags: ["Photos"],
    prompt:
      "Two photos share the frame. A vertical line with a small round handle crosses from left to right in one second and uncovers the 'after'. Small 'before' and 'after' labels sit in the top corners and fade once the line has passed.",
    notes: "Results: a renovation, a treatment, a makeover.",
  },
  {
    title: "Meet the team",
    tags: ["Characters"],
    prompt:
      "Freeze on each person as they are introduced. Their name lands large behind them, a card with their role slides up beside them, and the background takes a tint of the brand's colour. Hold two seconds, then let the picture run again.",
    notes: "Team introductions and recurring characters.",
  },
  {
    title: "The website in a browser",
    tags: ["Product UI"],
    prompt:
      "A 3D browser window floats in at an angle with the site loading inside it. It straightens as the page scrolls to the offer; the cursor moves to the main button, the button pulses once, and the window pushes forward until it fills the frame.",
    notes: "When the call to action is on the website.",
  },
  {
    title: "Shapes into the logo",
    tags: ["Shapes"],
    prompt:
      "Simple shapes in the brand's colours slide in from the edges, meet in the centre and snap together into the logo. One soft pulse of light, then the call to action types on underneath, a word at a time.",
    notes: "A calm ending that suits any brand.",
  },
];
