import { l, type L } from "../i18n.ts";
import type { ScriptStatus, VersionStatus, VideoStatus } from "@/lib/workflow";

// Where a client's video stands, told to the person who follows it with them: the step, whose
// turn it is and since when. Only what the client sees too: a script or a cut the studio hasn't
// sent yet doesn't count. Pure (follow.test.ts).

export type Stage = "script" | "shoot" | "edit" | "review" | "approved" | "posted";
export const STAGES: { key: Stage; label: L }[] = [
  { key: "script", label: l("Script", "Script") },
  { key: "shoot", label: l("Shoot", "Tournage") },
  { key: "edit", label: l("Editing", "Montage") },
  { key: "review", label: l("Review", "Révision") },
  { key: "approved", label: l("Approved", "Approuvée") },
  { key: "posted", label: l("Delivered", "Livrée") },
];

export const SENT_SCRIPT: ScriptStatus[] = ["client_review", "changes_requested", "approved"];
export const SENT_CUT: VersionStatus[] = ["client_review", "changes_requested", "approved"];

export type FollowFacts = {
  status: VideoStatus;
  script: { status: ScriptStatus; at: string } | null;
  // The newest cut that went to the client.
  cut: { number: number; status: VersionStatus; at: string } | null;
  nextShoot: string | null;
};
export type Follow = {
  stage: Stage;
  who: "client" | "studio" | "done";
  say: L;
  // Since when the client is waited on.
  since: string | null;
  // What they have to look at.
  ask: "script" | "cut" | null;
};

export function follow(f: FollowFacts): Follow {
  const stage: Stage = f.status === "footage_in" || f.status === "editing" || f.status === "editor_check" ? "edit" : f.status === "client_review" ? "review" : f.status === "delivered" ? "posted" : f.status;
  const studio = (say: L): Follow => ({ stage, who: "studio", say, since: null, ask: null });
  if ((stage === "script" || stage === "shoot") && f.script?.status === "client_review")
    return { stage, who: "client", say: l("Script to approve", "Script à approuver"), since: f.script.at, ask: "script" };
  switch (stage) {
    case "script":
      if (f.script?.status === "changes_requested") return studio(l("Script being changed", "Script en correction"));
      return studio(f.script?.status === "approved" ? l("Script approved", "Script approuvé") : l("Script being written", "Script en écriture"));
    case "shoot":
      return studio(f.nextShoot ? l("Shoot planned", "Tournage prévu") : l("Shoot to plan", "Tournage à prévoir"));
    case "edit":
      return studio(f.cut?.status === "changes_requested" ? l("Changes under way", "Modifications en cours") : l("Being edited", "Montage en cours"));
    case "review":
      if (f.cut?.status === "client_review") return { stage, who: "client", say: l(`Version ${f.cut.number} to approve`, `Version ${f.cut.number} à approuver`), since: f.cut.at, ask: "cut" };
      return studio(l("Changes under way", "Modifications en cours"));
    case "approved":
      return studio(l("Approved, to deliver", "Approuvée, à livrer"));
    case "posted":
      return { stage, who: "done", say: l("Delivered", "Livrée"), since: null, ask: null };
  }
}

// Whoever has waited on the client the longest comes first, then what the studio is on, then the
// delivered ones; the last touched first among equals.
const RANK = { client: 0, studio: 1, done: 2 };
export const byWait = (a: Follow & { updated: string }, b: Follow & { updated: string }) =>
  RANK[a.who] - RANK[b.who] || (a.who === "client" ? (a.since ?? "").localeCompare(b.since ?? "") : b.updated.localeCompare(a.updated));
