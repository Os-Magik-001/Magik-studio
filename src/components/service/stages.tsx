import type { ReactNode } from "react";
import { Check, Clapperboard, Eye, PenLine, Scissors, Send } from "lucide-react";
import { PHASE_COLOR } from "@/lib/pipeline";
import type { Stage } from "@/lib/service/follow";

// How the steps of a client's video are drawn: the pipeline's icons and colours.
export const STAGE_DRAWN: Record<Stage, { icon: ReactNode; tone: string }> = {
  script: { icon: <PenLine />, tone: PHASE_COLOR.plan },
  shoot: { icon: <Clapperboard />, tone: PHASE_COLOR.shoot },
  edit: { icon: <Scissors />, tone: PHASE_COLOR.edit },
  review: { icon: <Eye />, tone: PHASE_COLOR.review },
  approved: { icon: <Check />, tone: "#14a3a0" },
  posted: { icon: <Send />, tone: PHASE_COLOR.done },
};
