// What the director knows how to ask for: short scenes anyone can act out alone with a phone,
// by place and by what they should read as. Each one says what to do, how to film it and how
// long to hold. A plan picks from these (src/lib/director/plan.ts).

import type { Scene, Story } from "./types.ts";

export const STORIES: Story[] = [
  {
    id: "journey",
    name: "Struggle, work, win",
    line: "Where you started, what you did about it, where it got you.",
    beats: [
      { id: "struggle", name: "Struggle", mood: "low" },
      { id: "work", name: "Work", mood: "work" },
      { id: "win", name: "Win", mood: "high" },
    ],
  },
  {
    id: "care",
    name: "Problem, care, result",
    line: "What a client arrives with, how you look after them, how they leave.",
    beats: [
      { id: "problem", name: "Problem", mood: "low" },
      { id: "care", name: "Care", mood: "work" },
      { id: "result", name: "Result", mood: "high" },
    ],
  },
  {
    id: "day",
    name: "A day with you",
    line: "The slow start, the busy middle, the calm end.",
    beats: [
      { id: "morning", name: "Morning", mood: "low" },
      { id: "busy", name: "Busy", mood: "work" },
      { id: "evening", name: "Evening", mood: "high" },
    ],
  },
];

type Short = Omit<Scene, "id" | "place" | "camera" | "zoom" | "setup" | "hold" | "textRoom"> & Partial<Pick<Scene, "camera" | "zoom" | "setup" | "hold" | "textRoom">>;

const SETUP = {
  face: "Phone upright at chest height, two steps away.",
  close: "Phone upright at eye level, one step away.",
  hands: "Phone upright, close, looking down at your hands.",
  wide: "Phone upright, leaned against something across the room.",
  shoulder: "Phone upright behind your shoulder, looking past it.",
};

const place = (name: string, scenes: Short[]): Scene[] =>
  scenes.map((s, i) => ({
    id: `${name.toLowerCase().replace(/[^a-z]+/g, "-")}-${i + 1}`,
    place: name,
    camera: s.subject === "face" ? "front" : "back",
    zoom: s.framing === "close" && s.subject !== "face" ? "2x" : "1x",
    setup: s.subject === "hands" || s.subject === "object" ? SETUP.hands : s.framing === "wide" ? SETUP.wide : s.framing === "close" ? SETUP.close : SETUP.face,
    hold: 5,
    // Text sits above the head on shots of a face that aren't close-ups.
    textRoom: s.subject === "face" && s.framing !== "close",
    ...s,
  }));

export const SCENES: Scene[] = [
  ...place("Kitchen", [
    { title: "Counter, head down", direction: "Rest both forearms on the counter, drop your head, and breathe out slowly.", feeling: "heavy", moods: ["low"], subject: "face", framing: "medium", tip: "One light on, the rest off." },
    { title: "Coffee, hands only", direction: "Make your coffee. Keep it slow, and keep your hands in the middle of the frame.", feeling: "focused", moods: ["work", "low"], subject: "hands", framing: "close", tip: "Get closer than feels normal." },
    { title: "First sip", direction: "Lean back on the counter, take a sip, and look out past the camera.", feeling: "relieved", moods: ["high"], subject: "face", framing: "medium", tip: "Look past the lens, never into it." },
    { title: "Glass of water", direction: "Fill a glass, drink half of it, set it down and look at it for a second.", feeling: "tired", moods: ["low"], subject: "face", framing: "medium", tip: "Stand side-on to the window." },
    { title: "Wiping the counter", direction: "Wipe the counter clean in one long pass, then put the cloth away.", feeling: "reset", moods: ["work", "high"], subject: "hands", framing: "close", tip: "Follow your hand, don't lead it." },
    { title: "Planning at the counter", direction: "Stand at the counter with a notebook. Think for a moment, then write.", feeling: "figuring it out", moods: ["work"], subject: "face", framing: "medium", tip: "Angle your body, not square to the phone." },
  ]),
  ...place("Desk", [
    { title: "Stuck at the screen", direction: "Sit at the laptop, rub your eyes with both hands, then stare at the screen.", feeling: "stuck", moods: ["low"], subject: "face", framing: "medium", tip: "Dim the room. Let the screen light your face.", setup: "Phone upright beside the laptop, looking at you." },
    { title: "Notebook, over the shoulder", direction: "Write a few lines in a notebook. Keep the pen and your hand in the frame.", feeling: "locked in", moods: ["work"], subject: "hands", framing: "close", tip: "One light, from the side.", setup: SETUP.shoulder },
    { title: "Typing, close", direction: "Type steadily for the whole shot. Don't look up.", feeling: "working", moods: ["work"], subject: "hands", framing: "close", tip: "Shoot from the side, level with the keys." },
    { title: "Laptop closed", direction: "Close the laptop, lean back in the chair, and let out a breath.", feeling: "proud", moods: ["high"], subject: "face", framing: "medium", tip: "Start wider so the lean has room.", setup: "Phone upright across the desk, looking at you." },
    { title: "Crossing it off", direction: "Cross the last line off a list, then put the pen down.", feeling: "done", moods: ["high", "work"], subject: "hands", framing: "close", tip: "Hold still for a second after the pen lands." },
    { title: "Head in hand", direction: "Elbow on the desk, head in your hand, scrolling with the other.", feeling: "drained", moods: ["low"], subject: "face", framing: "medium", tip: "Keep your eyes down." },
    { title: "On a call", direction: "Take a call at the desk. Listen, nod, and write one thing down.", feeling: "in it", moods: ["work"], subject: "face", framing: "medium", tip: "Look at the notes, not at the phone filming." },
  ]),
  ...place("Living room", [
    { title: "Couch, lit by the phone", direction: "Sit back on the couch and scroll. The phone is the only light.", feeling: "restless", moods: ["low"], subject: "face", framing: "medium", tip: "Lights off. Let the screen do it." },
    { title: "Couch, laptop on your knees", direction: "Laptop on your knees. Type, stop to think, keep going.", feeling: "working", moods: ["work"], subject: "body", framing: "wide", tip: "Sit forward, not slouched." },
    { title: "Putting the phone down", direction: "Put the phone face down on the table and sit back.", feeling: "calm", moods: ["high"], subject: "hands", framing: "close", tip: "Let the phone land, then hold." },
    { title: "Walking in", direction: "Walk into the room, drop your bag, and sit down hard.", feeling: "worn out", moods: ["low"], subject: "body", framing: "wide", tip: "Film from the far corner, low." },
    { title: "Feet up", direction: "Sit down, put your feet up, and close your eyes for a breath.", feeling: "at ease", moods: ["high"], subject: "body", framing: "wide", tip: "Leave space on the side you face." },
    { title: "Reading your notes", direction: "Sit forward with your notes. Read, then underline one line.", feeling: "learning", moods: ["work"], subject: "face", framing: "medium", tip: "Light from the side, at face height." },
  ]),
  ...place("Window", [
    { title: "Looking out", direction: "Stand at the window with your arms crossed and look outside. Don't move.", feeling: "thinking", moods: ["low", "work"], subject: "face", framing: "medium", tip: "Face the window. Never film into it." },
    { title: "Curtains open", direction: "Open the curtains and let the light land on your face.", feeling: "free", moods: ["high"], subject: "face", framing: "medium", tip: "Expose for your face, not the window." },
    { title: "Cup at the window", direction: "Hold a cup in both hands at the window, and take one slow sip.", feeling: "settled", moods: ["high", "low"], subject: "face", framing: "medium", tip: "Stand side-on, light on one cheek." },
    { title: "Forehead on the glass", direction: "Rest your forehead against the window and close your eyes.", feeling: "overwhelmed", moods: ["low"], subject: "face", framing: "close", tip: "Shoot from inside, along the glass." },
  ]),
  ...place("Mirror", [
    { title: "Hands on the sink", direction: "Both hands on the sink, look up at yourself in the mirror.", feeling: "unsure", moods: ["low"], subject: "face", framing: "medium", tip: "Film the mirror, keep the phone out of it.", setup: "Phone upright beside the mirror, angled at your reflection." },
    { title: "Fixing your collar", direction: "Straighten your collar in the mirror, and nod once.", feeling: "ready", moods: ["work", "high"], subject: "face", framing: "medium", tip: "One small nod, then hold.", setup: "Phone upright beside the mirror, angled at your reflection." },
    { title: "Water on your face", direction: "Splash water on your face, then look up.", feeling: "waking up", moods: ["low", "work"], subject: "face", framing: "close", tip: "Keep the light in front of you." },
    { title: "A real smile", direction: "Look at yourself and let a small smile come. Don't force it.", feeling: "proud", moods: ["high"], subject: "face", framing: "close", tip: "Think of something that went well." },
  ]),
  ...place("Outside", [
    { title: "Walking away", direction: "Walk away from the camera, hands in your pockets, without looking back.", feeling: "alone", moods: ["low"], subject: "body", framing: "wide", tip: "Phone low, leaned on something solid." },
    { title: "Walking toward", direction: "Walk toward the camera at an easy pace and pass it on one side.", feeling: "moving", moods: ["work", "high"], subject: "body", framing: "wide", tip: "Start far. Don't look at the phone." },
    { title: "Stop and look up", direction: "Stop walking, look up at the sky, and breathe in.", feeling: "lighter", moods: ["high"], subject: "face", framing: "medium", tip: "Film in open shade, not in direct sun." },
    { title: "Keys in the door", direction: "Unlock the door and push it open.", feeling: "starting", moods: ["work", "low"], subject: "hands", framing: "close", tip: "Close on the lock, then follow the door." },
  ]),
  ...place("Car", [
    { title: "Hands on the wheel", direction: "Parked. Both hands on the wheel, look straight ahead, and breathe out.", feeling: "dreading it", moods: ["low"], subject: "face", framing: "medium", tip: "Phone on the dash, side of your face.", setup: "Phone upright on the passenger side of the dash. Only film parked." },
    { title: "Seatbelt on", direction: "Parked. Pull the seatbelt across and click it in.", feeling: "let's go", moods: ["work"], subject: "hands", framing: "close", tip: "Close on the buckle.", setup: "Phone upright, close on the buckle. Only film parked." },
    { title: "Engine off", direction: "Parked. Turn the engine off, sit back, and smile to yourself.", feeling: "made it", moods: ["high"], subject: "face", framing: "medium", tip: "Let a second pass before the smile.", setup: "Phone upright on the passenger side of the dash. Only film parked." },
  ]),
  ...place("Treatment room", [
    { title: "Setting the room", direction: "Lay out what you need on the tray, one thing at a time.", feeling: "careful", moods: ["work"], subject: "hands", framing: "close", tip: "Slow hands. Neat lines." },
    { title: "Gloves on", direction: "Pull on your gloves, one hand, then the other.", feeling: "ready", moods: ["work"], subject: "hands", framing: "close", tip: "Plain background behind your hands." },
    { title: "Listening", direction: "Sit facing the empty chair as if someone is talking. Nod once, slowly.", feeling: "attentive", moods: ["low", "work"], subject: "face", framing: "medium", tip: "Lean in a little." },
    { title: "The room, ready", direction: "Stand in the doorway and look over the room. Switch on the main light.", feeling: "proud", moods: ["high"], subject: "body", framing: "wide", tip: "Film from the far corner, straight lines." },
    { title: "After the last one", direction: "Take your gloves off, drop them, and breathe out with a smile.", feeling: "satisfied", moods: ["high"], subject: "face", framing: "medium", tip: "Finish the breath before you smile." },
  ]),
  ...place("Reception", [
    { title: "Empty chairs", direction: "Stand at the desk and look over the empty waiting chairs.", feeling: "worried", moods: ["low"], subject: "face", framing: "medium", tip: "Keep the chairs soft in the background." },
    { title: "The phone rings", direction: "Pick up the phone, listen, and write something down.", feeling: "busy", moods: ["work"], subject: "hands", framing: "close", tip: "Close on the pen and the phone." },
    { title: "Opening the door", direction: "Open the front door wide and step aside with a welcome.", feeling: "welcoming", moods: ["work", "high"], subject: "body", framing: "wide", tip: "Film from inside, toward the light." },
    { title: "A full book", direction: "Look at the booking screen, lean back, and smile.", feeling: "relieved", moods: ["high"], subject: "face", framing: "medium", tip: "Don't show the screen. Show your face." },
  ]),
];
