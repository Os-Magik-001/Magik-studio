"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { cx } from "@/components/ui";
import { l, type L } from "@/lib/i18n";
import { e164, readable } from "@/lib/phone/number";
import { clearCall, dial, onTheLine, usePhoneCall, type Callee } from "./store";

// What the call screens share, the CRM's (a contact) and the client service's (a client): the
// call itself from the tap to the note, the round buttons, and when to call again.

// When to call again.
export const LATER: { label: L; at: () => Date }[] = [
  { label: l("In 2 hours", "Dans 2 heures"), at: () => new Date(Date.now() + 2 * 3_600_000) },
  { label: l("Tomorrow", "Demain"), at: () => atNine(1) },
  { label: l("In 3 days", "Dans 3 jours"), at: () => atNine(3) },
  { label: l("Next week", "La semaine prochaine"), at: () => atNine(7) },
];
export function atNine(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 30, 0, 0);
  return d;
}

export const shownPhone = (phone: string | null) => (phone ? readable(e164(phone) ?? phone) : null);

// A round button of the call screen, with its word under it.
export function Round({ icon, label, kind, on, disabled, onClick, href }: { icon: ReactNode; label: string; kind?: "go" | "stop"; on?: boolean; disabled?: boolean; onClick?: () => void; href?: string }) {
  const inside = (
    <>
      <span className={cx("call-round", kind === "go" && "is-go", kind === "stop" && "is-stop", on && "is-on")}>{icon}</span>
      <span className={cx("text-[15px]", kind ? "font-semibold text-ink" : "text-ink-2")}>{label}</span>
    </>
  );
  if (href?.startsWith("tel:"))
    return (
      <a href={href} onClick={onClick} className="call-key">
        {inside}
      </a>
    );
  if (href)
    return (
      <Link href={href} className="call-key">
        {inside}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on} className="call-key">
      {inside}
    </button>
  );
}

// Back to the top of the card: its own pane on a wide window, the page on a narrow one.
export const toTop = (card: HTMLElement | null) => [card?.closest(".call-side"), card?.closest(".win-body")].forEach((box) => box?.scrollTo({ top: 0 }));

export const toEnd = (card: HTMLElement | null) => [card?.closest(".call-side"), card?.closest(".call-side") && card.closest(".win-body")].forEach((box) => box?.scrollTo({ top: box.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));

// On a phone the card takes the list's place: it starts at its top, and the list is found again
// where it was left. Goes on the box that holds both.
export function useDeskScroll(open: boolean) {
  const desk = useRef<HTMLDivElement>(null);
  const was = useRef({ open, top: 0 });
  useLayoutEffect(() => {
    const page = desk.current?.closest(".win-body");
    if (!page || was.current.open === open) return;
    const top = open ? 0 : was.current.top;
    was.current = { open, top: page.scrollTop };
    page.scrollTo({ top });
  }, [open]);
  return desk;
}

// One person's call, as their card shows it. It goes through the app when the studio has its
// line (`here`); otherwise the phone or the computer dials, and the time runs from the tap.
export function useCardCall(callee: Callee) {
  const call = usePhoneCall();
  // This person's call from the app, going on or just over; or someone else's.
  const mine = call?.id === callee.id && call.kind === callee.kind ? call : null;
  const talking = onTheLine(mine);
  const taken = !mine && onTheLine(call);
  // A call made with their own phone: when it started, and how long it was once over.
  const [own, setOwn] = useState<{ from: number; seconds: number | null } | null>(null);
  const [ticks, setTicks] = useState(0);
  // A call made elsewhere, being written down.
  const [writing, setWriting] = useState(false);
  const timing = own !== null && own.seconds === null;
  useEffect(() => {
    if (!timing) return;
    const id = setInterval(() => setTicks(Math.round((Date.now() - own!.from) / 1000)), 500);
    return () => clearInterval(id);
  }, [timing, own]);

  const over = (mine?.phase === "ended" && !mine.problem) || own?.seconds != null || writing;
  const mode = talking || timing ? ("live" as const) : over ? ("after" as const) : ("ready" as const);
  const reset = () => {
    setWriting(false);
    setOwn(null);
  };
  return {
    mine,
    talking,
    // The name of whoever else is on the line.
    taken: taken ? call!.name : null,
    timing,
    ticks,
    own,
    writing,
    mode,
    seconds: mine ? mine.seconds : (own?.seconds ?? 0),
    callHere: () => {
      reset();
      void dial(callee);
    },
    callWithMine: () => {
      reset();
      setTicks(0);
      setOwn({ from: Date.now(), seconds: null });
    },
    endMine: () => own && setOwn({ from: own.from, seconds: Math.round((Date.now() - own.from) / 1000) }),
    write: () => setWriting(true),
    // The call is written down, or left aside.
    leave: () => {
      if (mine) clearCall();
      reset();
    },
  };
}
