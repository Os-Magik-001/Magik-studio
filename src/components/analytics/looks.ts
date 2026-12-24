import { cx } from "@/components/ui";

// The look of a chip, for the server's links and the client's buttons alike.
export const chipLook = (on: boolean) =>
  cx("inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent", on ? "bg-tile text-ink" : "text-ink shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-tile/50");
