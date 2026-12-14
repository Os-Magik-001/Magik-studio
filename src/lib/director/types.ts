// The Filming Director: a short film is planned as three beats of three shots; the director
// gives one shot at a time, checks each take, and files the keepers by beat and by place.
// Plain data, shared by the planner, the checker, the screens and the server.

import type { ProMeasures, Score } from "./pro.ts";
import type { Spec } from "./grammar.ts";
import type { Seen } from "./recognize.ts";

// What a beat asks of the person on camera: a low moment, the work, the payoff.
export type Mood = "low" | "work" | "high";

export type Story = {
  id: string;
  name: string;
  // One line, shown when picking a story.
  line: string;
  beats: { id: string; name: string; mood: Mood }[];
};

export type Framing = "close" | "medium" | "wide";
// What the shot is of. Only a face shot is checked for framing and room above the head.
export type Subject = "face" | "hands" | "object" | "body";

export type Scene = {
  id: string;
  place: string;
  title: string;
  // What to do, said aloud by the director.
  direction: string;
  // What the shot should read as, in one or two words.
  feeling: string;
  moods: Mood[];
  subject: Subject;
  framing: Framing;
  // How to film it: which camera, the zoom, where the phone goes.
  camera: "front" | "back";
  zoom: "0.5x" | "1x" | "2x";
  setup: string;
  tip: string;
  // Seconds to hold the shot.
  hold: number;
  // Text will sit above the head: the shot needs room there.
  textRoom: boolean;
};

export type Shot = Scene & {
  beat: string;
  // A shot from a video's script: what is said on camera, and the text that will sit on it.
  lines?: string;
  onScreen?: string;
  // How the line is said, from the script ("warm, smiling", "serious"): the emotion asked for.
  delivery?: string;
  // The shot in film grammar (size, angle, move, what it is of, the things in it), when the
  // script gave it; otherwise read from its words (specOf in grammar.ts).
  spec?: Partial<Spec>;
  // Lines said by a voice over this shot (not on camera): shown, never prompted.
  voiceOver?: string;
};

// The picture's shape: vertical reels by default; a script's video may be square or wide.
export type Aspect = "9:16" | "1:1" | "16:9";

// "library": a story picked from the scene library. "script": the shot list of a video's
// script, scene by scene from its shoot plan, then its b-roll.
export type Plan = { story: Story; places: string[]; shots: Shot[]; source?: "library" | "script"; aspect?: Aspect };

// What the check measured on a take. Fractions are of the frame's height or width.
export type Measures = {
  seconds: number;
  width: number;
  height: number;
  // Share of the sampled frames where a face was found, and the typical face in them.
  faceSeen: number;
  faceHeight: number | null;
  // Room between the top of the head and the top of the frame.
  headroom: number | null;
  // Brightness 0 to 255, the share of blown-out pixels, and how hard the light is.
  light: number;
  blown: number;
  contrast: number;
  // Which side the light comes from: -1 the left, 1 the right, 0 the front.
  side: number;
  // How much the frame jumps between neighbouring frames, as a share of its width.
  shake: number;
  // The face check could not run on this device.
  noFaceCheck: boolean;
  // The professional reads (eyes, body, emotion, voice, script, horizon), when they could run.
  pro?: ProMeasures;
  // The shot recognised in the take (its size, what it is of, the angle, the camera's move).
  seen?: Seen;
};

export type Finding = { key: "shot" | "framing" | "headroom" | "light" | "steadiness" | "length" | "upright"; label: string; value: string; ok: boolean; note?: string };

export type Verdict = {
  good: boolean;
  // One or two words on the take's badge: "too tight", "good shot". In English, as saved with
  // the take; shown with takeWords() (judge.ts).
  badge: string;
  // What the director says, in the person's language.
  say: string;
  findings: Finding[];
  // Kept, with something the editor should know ("a little shaky"). English, like the badge.
  note: string | null;
  // The professional review: a score per craft (script, voice, eyes, emotion…), 0 to 100.
  scores?: Score[];
};

export type Take = {
  id: string;
  shotId: string;
  number: number;
  good: boolean;
  badge: string;
  seconds: number | null;
  thumb: string | null;
  uploaded: boolean;
  path: string | null;
  note: string | null;
  createdAt: string;
};

export const PLACES = ["Kitchen", "Desk", "Living room", "Window", "Mirror", "Outside", "Car", "Treatment room", "Reception"] as const;
