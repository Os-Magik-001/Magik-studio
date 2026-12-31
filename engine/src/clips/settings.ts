// Mass clipping: what a person asked for (clip_projects.settings) and what a clip keeps
// (clips.cut). The app writes the same shapes (src/lib/clips/settings.ts).

import { z } from "zod";

export const ClipSettings = z.object({
  // null: every good one.
  count: z.number().int().min(1).max(60).nullable().catch(null),
  length: z.enum(["auto", "short", "medium", "long"]).catch("auto"),
  look: z.string().catch("auto"),
  titles: z.boolean().catch(true),
  versions: z.number().int().min(1).max(3).catch(1),
  pace: z.enum(["natural", "tight"]).catch("natural"),
  framing: z.enum(["auto", "speaker", "split", "window"]).catch("auto"),
  language: z.string().regex(/^(auto|[a-z]{2})$/).catch("auto"),
  notes: z.string().max(2000).catch(""),
  // Written on the picture at the start of a paid clip ("#pub", "Paid partnership").
  label: z.string().max(40).nullable().catch(null),
});
export type ClipSettings = z.infer<typeof ClipSettings>;
export const clipSettings = (stored: unknown): ClipSettings => ClipSettings.parse(stored && typeof stored === "object" ? stored : {});

// The words it keeps: runs of the talk's words, in the order they play. The first `opening` of
// them are the line shown before the clip starts.
export const StoredCut = z.object({
  ranges: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])).min(1),
  opening: z.number().int().min(0).default(0),
  highlight: z.array(z.string()).default([]),
  tone: z.enum(["serious", "warm", "funny", "energetic", "informative"]).catch("informative"),
  picture: z.enum(["people", "screen"]).catch("people"),
  // Who says which words: [first word, last word, letter]. The camera follows them.
  voices: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0), z.string().max(2)])).catch([]).default([]),
  // What the last reader doubted.
  doubt: z.enum(["slow_start", "best_there_was"]).optional().catch(undefined),
  // What to verify before posting, for the person who reviews.
  check: z.string().nullable().optional(),
  // Changed for this clip only.
  look: z.string().optional(),
  // "filmed": the colours stay as they were filmed.
  colour: z.enum(["filmed"]).optional(),
  pace: z.enum(["natural", "tight"]).optional(),
  framing: z.enum(["auto", "speaker", "split", "window"]).optional(),
});
export type StoredCut = z.infer<typeof StoredCut>;
