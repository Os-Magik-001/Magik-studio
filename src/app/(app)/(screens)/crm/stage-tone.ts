// The colour of each stage of a sale, the same in the contacts, the pipeline and a contact's file.
import { TONE } from "@/lib/analytics/tones";

export const STAGE_TONE: Record<string, string> = { new: TONE.blue, contacted: TONE.orange, call_booked: TONE.violet, quote: TONE.yellow, won: TONE.green, lost: "#8a8a92", unqualified: "#8a8a92" };
