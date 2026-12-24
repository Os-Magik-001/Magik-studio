import type { ReactNode } from "react";
import { CalendarClock, CheckCheck, CircleHelp, Clapperboard, Clock, Eye, Hand, ListChecks, MessageCircleQuestion, MessageSquareDashed, PhoneIncoming, PhoneMissed, Receipt, SquarePlay, ThumbsDown, UserRound, Voicemail } from "lucide-react";
import type { Tone } from "@/lib/analytics/tones";
import type { Outcome, Reason, Topic } from "@/lib/service/queue";

// How the client service draws a reason to call, how a call went, and what a client asks about.
type Drawn = { icon: ReactNode; tone: Tone | string };
const GREY = "#77777f";

export const REASON_DRAWN: Record<Reason, Drawn> = {
  asked: { icon: <PhoneIncoming />, tone: "green" },
  missed: { icon: <PhoneMissed />, tone: "red" },
  question: { icon: <MessageCircleQuestion />, tone: "blue" },
  promised: { icon: <Clock />, tone: "orange" },
  unhappy: { icon: <ThumbsDown />, tone: "red" },
  shoot: { icon: <Clapperboard />, tone: "violet" },
  approval: { icon: <Eye />, tone: "yellow" },
  setup: { icon: <ListChecks />, tone: "aqua" },
  invoice: { icon: <Receipt />, tone: "orange" },
  delivered: { icon: <SquarePlay />, tone: "green" },
  quiet: { icon: <Hand />, tone: "blue" },
};

export const OUTCOME_DRAWN: Record<Outcome, Drawn> = {
  solved: { icon: <CheckCheck />, tone: "green" },
  follow_up: { icon: <CalendarClock />, tone: "orange" },
  no_answer: { icon: <PhoneMissed />, tone: GREY },
  voicemail: { icon: <Voicemail />, tone: GREY },
};
export const outcomeDrawn = (id: string): Drawn => OUTCOME_DRAWN[id as Outcome] ?? { icon: <MessageSquareDashed />, tone: GREY };

export const TOPIC_DRAWN: Record<Topic, Drawn> = {
  video: { icon: <SquarePlay />, tone: "blue" },
  shoot: { icon: <Clapperboard />, tone: "violet" },
  billing: { icon: <Receipt />, tone: "orange" },
  account: { icon: <UserRound />, tone: "aqua" },
  other: { icon: <CircleHelp />, tone: "pink" },
};
