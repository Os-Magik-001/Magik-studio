"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";
import { COLOR_HEX, SOURCES, type CalEvent, type CalendarSource, type GoogleLink, type Person } from "@/lib/calendar";
import type { CalendarView } from "@/lib/preferences";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { l, localeOf, type L, type Lang } from "@/lib/i18n";
import { useDesktop, useWindowState } from "@/components/desktop/context";
import { moveEvent, setPostDate } from "@/app/actions/calendar";
import { addDays, addMonths, dayKey, eventDays, fromKey, layoutDay, minutesInto, monthGridStart, sameDay, startOfDay, startOfWeek, timeLabel } from "@/components/calendar/dates";
import { EventCard, EventEditor, draftAt, draftOf, type Draft } from "@/components/calendar/event-editor";
import { GoogleSidebar } from "@/components/calendar/google-calendar";

// The Calendar app, in the manner of Google Calendar: a sidebar (create, a small month, the
// calendars shown), then the day, the week, the month or a list. Everyone's calendar reads the
// same data (lib/calendar-data.ts), so a shoot or a posting date shows for everyone it
// concerns, and it refreshes every minute while the window is in front.

const HOUR = 48;
const VIEWS: { key: CalendarView; label: L; letter: string }[] = [
  { key: "day", label: l("Day", "Jour"), letter: "d" },
  { key: "week", label: l("Week", "Semaine"), letter: "w" },
  { key: "month", label: l("Month", "Mois"), letter: "m" },
  { key: "agenda", label: l("List", "Liste"), letter: "a" },
];
const HIDDEN_KEY = "magik.calendar.hidden";

type Props = {
  initial: { month: string; events: CalEvent[] };
  role: string;
  people: Person[];
  clients: { id: string; name: string }[];
  weekStart: 0 | 1;
  view: CalendarView;
  focusDate: string | null;
  focusEvent: string | null;
  startNew: boolean;
  // The person's own Google Calendar, and how a sign-in just went (?google=...).
  google: GoogleLink;
  googleResult: string | null;
};

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// What one fetch covers: the six weeks around a month (day, week and month views), or two
// months from a day (the list).
function rangeFor(view: CalendarView, cursor: Date, weekStart: 0 | 1) {
  if (view === "agenda") {
    const from = startOfDay(cursor);
    return { key: `list:${dayKey(from)}`, from, to: addDays(from, 60) };
  }
  const from = monthGridStart(cursor, weekStart);
  return { key: `month:${monthKey(cursor)}`, from, to: addDays(from, 42) };
}

export function CalendarApp({ initial, role, people, clients, weekStart, view: initialView, focusDate, focusEvent, startNew, google, googleResult }: Props) {
  const t = useT();
  const locale = localeOf(t.lang);
  const desktop = useDesktop();
  const win = useWindowState();
  const isClient = role === "client";
  const canEditPosts = role === "admin" || role === "editor";
  const [view, setView] = useState<CalendarView>(initialView);
  const [cursor, setCursor] = useState<Date>(() => (focusDate ? fromKey(focusDate) : startOfDay(new Date())));
  const [hidden, setHidden] = useState<Set<CalendarSource>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]") as CalendarSource[]);
    } catch {
      return new Set();
    }
  });
  const [cache, setCache] = useState<Map<string, CalEvent[]>>(() => new Map([[`month:${initial.month}`, initial.events]]));
  const [loading, setLoading] = useState(false);
  const [card, setCard] = useState<{ event: CalEvent; anchor: DOMRect | null } | null>(null);
  const [editor, setEditor] = useState<Draft | null>(() => (startNew ? draftAt(nextSlot(new Date())) : null));
  const [now, setNow] = useState(() => new Date());
  const range = rangeFor(view, cursor, weekStart);

  // ------------------------------------------------------------ data

  const fetching = useRef(new Set<string>());
  const load = useCallback(async (r: { key: string; from: Date; to: Date }, force = false) => {
    if (fetching.current.has(r.key)) return;
    fetching.current.add(r.key);
    setLoading(true);
    try {
      const res = await fetch(`/api/events?from=${encodeURIComponent(r.from.toISOString())}&to=${encodeURIComponent(r.to.toISOString())}`, { cache: "no-store" });
      if (res.ok) {
        const { events } = (await res.json()) as { events: CalEvent[] };
        setCache((c) => {
          const next = force ? new Map<string, CalEvent[]>() : new Map(c);
          next.set(r.key, events);
          return next;
        });
      }
    } finally {
      fetching.current.delete(r.key);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cache.has(range.key)) load(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.key]);

  // In sync: every minute while the window is in front, and on coming back to it.
  const viewRef = useRef(view);
  const cursorRef = useRef(cursor);
  useLayoutEffect(() => {
    viewRef.current = view;
    cursorRef.current = cursor;
  });
  const active = !win || (win.focused && win.visible);
  useEffect(() => {
    if (!active) return;
    load(range, true);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load(rangeFor(viewRef.current, cursorRef.current, weekStart), true);
      setNow(new Date());
    }, 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const reload = () => load(rangeFor(view, cursor, weekStart), true);

  const events = useMemo(() => (cache.get(range.key) ?? []).filter((e) => !hidden.has(e.source)), [cache, range.key, hidden]);
  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of events) for (const d of eventDays(e)) map.set(d, [...(map.get(d) ?? []), e]);
    for (const list of map.values()) list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
    return map;
  }, [events]);

  // What the address asks for (Spotlight, Home, a notification): a day, an event, a new event.
  // The Calendar may already be open, so each new ask is acted on when it comes; an event's card
  // opens once the event has loaded.
  const [asked, setAsked] = useState({ focusDate, focusEvent, startNew });
  const [wanted, setWanted] = useState(focusEvent);
  if (asked.focusDate !== focusDate || asked.focusEvent !== focusEvent || asked.startNew !== startNew) {
    setAsked({ focusDate, focusEvent, startNew });
    if (focusDate && focusDate !== asked.focusDate) setCursor(fromKey(focusDate));
    if (focusEvent && focusEvent !== asked.focusEvent) setWanted(focusEvent);
    if (startNew && !asked.startNew) setEditor(draftAt(nextSlot(new Date())));
  }
  if (wanted) {
    const e = events.find((x) => x.id === `ev:${wanted}`);
    if (e) {
      setWanted(null);
      setCard({ event: e, anchor: null });
    }
  }
  // Then the address lets go of it: the same ask works again, and a reload doesn't repeat it.
  const replaceAddress = desktop.replace;
  const asking = !!(focusDate || focusEvent || startNew);
  useEffect(() => {
    if (asking && win?.focused) replaceAddress(win.id, "/calendar");
  }, [asking, win?.focused, win?.id, replaceAddress]);

  // ------------------------------------------------------------ navigation

  const step = (dir: -1 | 1) => {
    setCard(null);
    setCursor((c) => (view === "month" ? addMonths(c, dir) : view === "week" ? addDays(c, 7 * dir) : view === "day" ? addDays(c, dir) : addDays(c, 30 * dir)));
  };
  const today = () => {
    setCard(null);
    setCursor(startOfDay(new Date()));
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || editor || (target && (target.closest("input, textarea, select, [contenteditable]") || target.isContentEditable))) return;
      const v = VIEWS.find((x) => x.letter === e.key);
      if (v) setView(v.key);
      else if (e.key === "t") today();
      else if (e.key === "ArrowLeft" || e.key === "k") step(-1);
      else if (e.key === "ArrowRight" || e.key === "j") step(1);
      else if (e.key === "c") setEditor(draftAt(nextSlot(cursor)));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleSource = (s: CalendarSource) => {
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  const title =
    view === "month"
      ? cursor.toLocaleDateString(locale, { month: "long", year: "numeric" })
      : view === "week"
        ? weekTitle(startOfWeek(cursor, weekStart), t.lang)
        : view === "day"
          ? cursor.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" })
          : t(`From ${cursor.toLocaleDateString(locale, { month: "long", day: "numeric" })}`, `À partir du ${cursor.toLocaleDateString(locale, { month: "long", day: "numeric" })}`);
  // On a phone, what fits beside the buttons: the year only when it isn't this one.
  const short = (d: Date) => d.toLocaleDateString(locale, { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "2-digit" }) });
  const phoneTitle = view === "month" ? title : view === "week" ? t(`Week of ${short(startOfWeek(cursor, weekStart))}`, `Sem. du ${short(startOfWeek(cursor, weekStart))}`) : view === "day" ? short(cursor) : t(`From ${short(cursor)}`, `Dès le ${short(cursor)}`);

  // Sellers and the client service don't work on videos.
  const withVideos = role !== "seller" && role !== "support";
  const sources = SOURCES.filter((s) =>
    s.key === "google"
      ? google.connected && google.showGoogle
      : s.key === "due"
        ? !isClient && withVideos
        : s.key === "invoice"
          ? isClient || role === "admin" || role === "seller"
          : s.key === "shoot" || s.key === "post"
            ? withVideos
            : true,
  );

  const openCard = (event: CalEvent, el: HTMLElement | null) => setCard({ event, anchor: el?.getBoundingClientRect() ?? null });

  // Moving an event (or a posting date) in the week and day views.
  const move = async (e: CalEvent, start: Date, end: Date) => {
    const before = cache.get(range.key) ?? [];
    setCache((c) => new Map(c).set(range.key, before.map((x) => (x.id === e.id ? { ...x, start: start.toISOString(), end: end.toISOString() } : x))));
    const r = e.source === "post" ? await setPostDate(e.videoId!, start.toISOString()) : await moveEvent(e.id.replace(/^ev:/, ""), start.toISOString(), end.toISOString());
    if (!r.ok) setCache((c) => new Map(c).set(range.key, before));
    reload();
  };
  const canMove = (e: CalEvent) => (e.source === "event" && e.editable) || (e.source === "post" && e.editable && canEditPosts);

  return (
    <div className="win-bleed flex min-h-0 flex-col @min-[48rem]:flex-row">
      {/* ------------------------------------------------ sidebar */}
      <aside className="hidden w-[252px] shrink-0 flex-col gap-5 border-r border-white/[0.07] bg-white/[0.02] p-4 @min-[48rem]:flex">
        <button
          type="button"
          onClick={() => setEditor(draftAt(nextSlot(sameDay(cursor, new Date()) ? new Date() : withHour(cursor, 9))))}
          className="glass-tint flex h-12 items-center gap-2.5 self-start rounded-[16px] pr-6 pl-4 text-[14.5px] font-semibold"
        >
          <Plus size={20} aria-hidden /> {t("Create", "Créer")}
        </button>
        <MiniMonth cursor={cursor} weekStart={weekStart} byDay={byDay} onPick={(d) => setCursor(d)} />
        <div>
          <p className="mb-1.5 px-1 text-[12px] font-semibold tracking-wide text-muted uppercase">{t("Calendars", "Calendriers")}</p>
          <ul className="flex flex-col">
            {sources.map((s) => (
              <li key={s.key}>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] px-1.5 py-1.5 text-[13.5px] text-ink hover:bg-white/[0.05]">
                  <input type="checkbox" checked={!hidden.has(s.key)} onChange={() => toggleSource(s.key)} className="peer sr-only" />
                  <span
                    aria-hidden
                    className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border-2 text-[10px] font-bold text-black"
                    style={{ borderColor: COLOR_HEX[s.color], background: hidden.has(s.key) ? "transparent" : COLOR_HEX[s.color] }}
                  >
                    {hidden.has(s.key) ? "" : "✓"}
                  </span>
                  {t(s.label)}
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <GoogleSidebar link={google} role={role} result={googleResult} />
          <Link href="/account/calendar" className="px-1 text-[12px] text-muted hover:text-ink">
            {t("Apple Calendar and other settings", "Calendrier Apple et autres réglages")}
          </Link>
        </div>
      </aside>

      {/* ------------------------------------------------ main */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-4 py-2.5 @min-[40rem]:px-5">
          <button type="button" onClick={today} className="h-8 rounded-full bg-white/[0.08] px-4 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
            {t("Today", "Aujourd'hui")}
          </button>
          <div className="flex">
            <button type="button" aria-label={t("Previous", "Précédent")} onClick={() => step(-1)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-2 hover:bg-white/10">
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" aria-label={t("Next", "Suivant")} onClick={() => step(1)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-2 hover:bg-white/10">
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
          <h1 className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold text-ink first-letter:uppercase @min-[40rem]:text-[19px]">
            <span className="@min-[40rem]:hidden">{phoneTitle}</span>
            <span className="hidden @min-[40rem]:inline">{title}</span>
          </h1>
          <button type="button" aria-label={t("Refresh", "Actualiser")} title={t("Refresh", "Actualiser")} onClick={reload} className="hidden h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-ink @min-[40rem]:flex">
            <RefreshCw size={14} className={loading ? "animate-spin" : undefined} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("New", "Nouveau")}
            onClick={() => setEditor(draftAt(nextSlot(new Date())))}
            className="glass-tint flex h-8 min-w-8 items-center justify-center gap-1 rounded-full text-[13px] font-semibold @min-[40rem]:px-3 @min-[48rem]:hidden"
          >
            <Plus size={15} aria-hidden /> <span className="hidden @min-[40rem]:inline">{t("New", "Nouveau")}</span>
          </button>
          <div role="tablist" aria-label={t("View", "Affichage")} className="inline-flex rounded-full bg-white/[0.07] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                onClick={() => setView(v.key)}
                className={cx(
                  "h-[28px] rounded-full px-3.5 text-[13px] font-medium transition-colors",
                  view === v.key ? "bg-white/[0.16] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]" : "text-muted hover:text-ink",
                )}
              >
                {t(v.label)}
              </button>
            ))}
          </div>
        </header>

        {view === "month" && (
          <MonthView
            cursor={cursor}
            weekStart={weekStart}
            byDay={byDay}
            now={now}
            onDay={(d) => {
              setCursor(d);
              setView("day");
            }}
            onCreate={(d) => setEditor(draftAt(d, 60, true))}
            onEvent={openCard}
          />
        )}
        {(view === "week" || view === "day") && (
          <TimeGrid
            days={view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor, weekStart), i)) : [startOfDay(cursor)]}
            byDay={byDay}
            now={now}
            onCreate={(start) => setEditor(draftAt(start))}
            onCreateAllDay={(d) => setEditor(draftAt(d, 60, true))}
            onEvent={openCard}
            canMove={canMove}
            onMove={move}
            onDay={(d) => {
              setCursor(d);
              setView("day");
            }}
          />
        )}
        {view === "agenda" && <Agenda from={cursor} byDay={byDay} onEvent={openCard} />}
      </section>

      {card && (
        <EventCard
          event={card.event}
          anchor={card.anchor}
          canEditPosts={canEditPosts}
          onClose={() => setCard(null)}
          onEdit={() => {
            setEditor(draftOf(card.event));
            setCard(null);
          }}
          onChanged={() => {
            setCard(null);
            reload();
          }}
          onOpen={(href) => {
            setCard(null);
            desktop.open(href);
          }}
        />
      )}
      {editor && (
        <EventEditor
          draft={editor}
          people={people}
          clients={clients}
          isClient={isClient}
          onClose={() => setEditor(null)}
          onSaved={(date) => {
            setEditor(null);
            const d = fromKey(date);
            if (!sameDay(d, cursor) && rangeFor(view, d, weekStart).key !== range.key) setCursor(d);
            reload();
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------ helpers

function withHour(d: Date, h: number) {
  const x = startOfDay(d);
  x.setHours(h);
  return x;
}

// The next half hour from a moment.
function nextSlot(d: Date) {
  const x = new Date(d);
  x.setSeconds(0, 0);
  x.setMinutes(x.getMinutes() < 30 ? 30 : 60);
  return x;
}

function weekTitle(start: Date, lang: Lang) {
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  if (lang === "fr") {
    // "8 – 14 déc. 2026", "29 déc. – 4 janv. 2027"
    const a = start.toLocaleDateString("fr-CA", sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
    const b = end.toLocaleDateString("fr-CA", { month: "short", day: "numeric" });
    return `${a} – ${b} ${end.getFullYear()}`;
  }
  const a = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const b = end.toLocaleDateString("en-US", sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
  return `${a} – ${b}, ${end.getFullYear()}`;
}

function weekdayNames(weekStart: 0 | 1, style: "short" | "narrow", lang: Lang) {
  const base = new Date(2024, 0, 7 + weekStart); // a Sunday, or a Monday
  return Array.from({ length: 7 }, (_, i) => addDays(base, i).toLocaleDateString(localeOf(lang), { weekday: style }));
}

// ------------------------------------------------------------ the small month

function MiniMonth({ cursor, weekStart, byDay, onPick }: { cursor: Date; weekStart: 0 | 1; byDay: Map<string, CalEvent[]>; onPick: (d: Date) => void }) {
  const [shown, setShown] = useState(() => new Date(cursor.getFullYear(), cursor.getMonth(), 1));
  const [last, setLast] = useState(monthKey(cursor));
  if (monthKey(cursor) !== last) {
    setLast(monthKey(cursor));
    setShown(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
  }
  const start = monthGridStart(shown, weekStart);
  const today = new Date();
  const t = useT();
  const locale = localeOf(t.lang);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-[13px] font-semibold text-ink first-letter:uppercase">{shown.toLocaleDateString(locale, { month: "long", year: "numeric" })}</span>
        <span className="flex">
          <button type="button" aria-label={t("Previous month", "Mois précédent")} onClick={() => setShown((s) => addMonths(s, -1))} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-white/10">
            <ChevronLeft size={14} aria-hidden />
          </button>
          <button type="button" aria-label={t("Next month", "Mois suivant")} onClick={() => setShown((s) => addMonths(s, 1))} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-white/10">
            <ChevronRight size={14} aria-hidden />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center text-[10.5px] text-muted">
        {weekdayNames(weekStart, "narrow", t.lang).map((n, i) => (
          <span key={i} className="py-1">
            {n}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDays(start, i);
          const inMonth = d.getMonth() === shown.getMonth();
          const isToday = sameDay(d, today);
          const picked = sameDay(d, cursor);
          const busy = (byDay.get(dayKey(d))?.length ?? 0) > 0;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onPick(d)}
              aria-label={d.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" })}
              className={cx(
                "relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[12px] tabular-nums",
                isToday ? "bg-accent font-semibold text-black" : picked ? "bg-white/[0.16] text-ink" : inMonth ? "text-ink-2 hover:bg-white/10" : "text-muted/60 hover:bg-white/10",
              )}
            >
              {d.getDate()}
              {busy && !isToday && <span aria-hidden className="absolute bottom-[3px] h-[3px] w-[3px] rounded-full bg-accent/80" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ month

function Chip({ e, onEvent, day }: { e: CalEvent; onEvent: (e: CalEvent, el: HTMLElement | null) => void; day: string }) {
  const { lang } = useT();
  const color = COLOR_HEX[e.color];
  if (e.allDay || eventDays(e).length > 1) {
    const first = eventDays(e)[0] === day;
    return (
      <button
        type="button"
        onClick={(ev) => {
          ev.stopPropagation();
          onEvent(e, ev.currentTarget);
        }}
        className="block w-full truncate rounded-[6px] border-l-[3px] px-1.5 py-[2px] text-left text-[11.5px] font-medium hover:brightness-125"
        // A tint of the calendar's colour with its name in a lighter shade: a full month stays calm to read.
        style={{ borderColor: color, background: `color-mix(in srgb, ${color} ${first ? 26 : 18}%, rgba(30,30,33,0.9))`, color: `color-mix(in srgb, ${color} 45%, white)` }}
      >
        {e.title}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        onEvent(e, ev.currentTarget);
      }}
      className="flex w-full items-center gap-1 truncate rounded-[5px] px-1 py-[1px] text-left text-[11.5px] text-ink hover:bg-white/[0.08]"
    >
      <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: color }} />
      <span className="shrink-0 text-muted tabular-nums">{timeLabel(new Date(e.start), lang)}</span>
      <span className="truncate">{e.title}</span>
    </button>
  );
}

function MonthView({
  cursor,
  weekStart,
  byDay,
  now,
  onDay,
  onCreate,
  onEvent,
}: {
  cursor: Date;
  weekStart: 0 | 1;
  byDay: Map<string, CalEvent[]>;
  now: Date;
  onDay: (d: Date) => void;
  onCreate: (d: Date) => void;
  onEvent: (e: CalEvent, el: HTMLElement | null) => void;
}) {
  const start = monthGridStart(cursor, weekStart);
  const t = useT();
  return (
    <div className="flex min-h-[560px] flex-1 flex-col">
      <div className="grid grid-cols-7 border-b border-white/[0.07]">
        {weekdayNames(weekStart, "short", t.lang).map((n) => (
          <span key={n} className="py-1.5 text-center text-[11.5px] font-semibold tracking-wide text-muted uppercase">
            {n}
          </span>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7 grid-rows-6">
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDays(start, i);
          const key = dayKey(d);
          const list = byDay.get(key) ?? [];
          const inMonth = d.getMonth() === cursor.getMonth();
          const isToday = sameDay(d, now);
          const shown = list.slice(0, 3);
          return (
            <div
              key={key}
              onClick={() => onCreate(d)}
              className={cx("min-h-[92px] min-w-0 cursor-pointer border-r border-b border-white/[0.06] p-1 hover:bg-white/[0.025]", !inMonth && "bg-black/[0.12]", i % 7 === 6 && "border-r-0")}
            >
              <div className="mb-0.5 flex justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDay(d);
                  }}
                  className={cx(
                    "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] tabular-nums",
                    isToday ? "bg-accent font-semibold text-black" : inMonth ? "text-ink hover:bg-white/10" : "text-muted hover:bg-white/10",
                  )}
                >
                  {d.getDate() === 1 ? d.toLocaleDateString(localeOf(t.lang), { month: "short", day: "numeric" }) : d.getDate()}
                </button>
              </div>
              <div className="flex flex-col gap-[2px]">
                {shown.map((e) => (
                  <Chip key={e.id} e={e} onEvent={onEvent} day={key} />
                ))}
                {list.length > shown.length && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDay(d);
                    }}
                    className="rounded-[5px] px-1.5 text-left text-[11.5px] font-medium text-ink-2 hover:bg-white/[0.08]"
                  >
                    {t(`${list.length - shown.length} more`, `${list.length - shown.length} de plus`)}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ week and day

function TimeGrid({
  days,
  byDay,
  now,
  onCreate,
  onCreateAllDay,
  onEvent,
  canMove,
  onMove,
  onDay,
}: {
  days: Date[];
  byDay: Map<string, CalEvent[]>;
  now: Date;
  onCreate: (start: Date) => void;
  onCreateAllDay: (d: Date) => void;
  onEvent: (e: CalEvent, el: HTMLElement | null) => void;
  canMove: (e: CalEvent) => boolean;
  onMove: (e: CalEvent, start: Date, end: Date) => void;
  onDay: (d: Date) => void;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const cols = useRef<HTMLDivElement>(null);

  // Open on the morning (or the current hour).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const h = days.some((d) => sameDay(d, now)) ? Math.max(0, now.getHours() - 2) : 7;
    el.scrollTop = h * HOUR;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length, dayKey(days[0])]);

  const allDay = days.map((d) => (byDay.get(dayKey(d)) ?? []).filter((e) => e.allDay));

  // Moving: drag an event up or down (15 minutes at a time), or to another day. It goes to the day
  // under the pointer, its time shows as it moves, and the hours scroll when the pointer reaches
  // their edge. Escape, or a finger that was only scrolling, leaves everything where it was.
  const drag = (e: CalEvent, dayIndex: number, mode: "move" | "resize", ev: ReactPointerEvent<HTMLElement>) => {
    if (ev.button !== 0) return;
    const el = ev.currentTarget.closest("[data-event]") as HTMLElement | null;
    const grid = cols.current;
    const hours = scroller.current;
    if (!el || !grid || !hours) return;
    ev.stopPropagation();
    // The grid slides under the pointer when the hours scroll: heights are measured on the grid.
    const heightAt = (clientY: number) => clientY - grid.getBoundingClientRect().top;
    const from = { x: ev.clientX, y: ev.clientY, height: heightAt(ev.clientY) };
    const s0 = new Date(e.start);
    const e0 = new Date(e.end);
    const label = el.querySelector("[data-time]")?.firstChild ?? null;
    const said = label?.nodeValue ?? null;
    const target = ev.currentTarget;
    let at = { x: ev.clientX, y: ev.clientY };
    let moved = false;
    let dMin = 0;
    let dDay = 0;
    let frame = 0;

    // The clock is moved, not the instant: 10:00 stays 10:00 across a change of time.
    const movedTo = () => {
      const start = new Date(s0);
      start.setDate(start.getDate() + dDay);
      start.setMinutes(start.getMinutes() + dMin);
      return start;
    };
    const draw = () => {
      const box = grid.getBoundingClientRect();
      const colW = box.width / days.length;
      dMin = Math.round((((heightAt(at.y) - from.height) / HOUR) * 60) / 15) * 15;
      if (mode === "move") {
        dMin = Math.max(-minutesInto(s0), Math.min(24 * 60 - 15 - minutesInto(s0), dMin));
        dDay = Math.max(0, Math.min(days.length - 1, Math.floor((at.x - box.left) / colW))) - dayIndex;
        el.style.transform = `translate(${dDay * colW}px, ${(dMin / 60) * HOUR}px)`;
        if (label) label.nodeValue = timeLabel(movedTo(), t.lang);
      } else {
        const length = (e0.getTime() - s0.getTime()) / 60_000;
        dMin = Math.max(15 - length, dMin);
        el.style.height = `${((length + dMin) / 60) * HOUR - 2}px`;
      }
      el.style.zIndex = "30";
      el.style.opacity = "0.9";
    };
    // Near the top or the bottom, the hours come along.
    const follow = () => {
      const box = hours.getBoundingClientRect();
      const edge = 36;
      const by = at.y < box.top + edge ? at.y - box.top - edge : at.y > box.bottom - edge ? at.y - box.bottom + edge : 0;
      if (by) {
        hours.scrollTop += Math.max(-14, Math.min(14, by / 3));
        draw();
      }
      frame = requestAnimationFrame(follow);
    };
    const onMoveP = (m: PointerEvent) => {
      at = { x: m.clientX, y: m.clientY };
      if (!moved) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < 4) return;
        moved = true;
        frame = requestAnimationFrame(follow);
      }
      draw();
    };
    const end = () => {
      cancelAnimationFrame(frame);
      target.removeEventListener("pointermove", onMoveP);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", onKey, true);
      el.style.transform = "";
      el.style.height = "";
      el.style.zIndex = "";
      el.style.opacity = "";
      if (label) label.nodeValue = said;
    };
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.stopPropagation();
      end();
    };
    const up = () => {
      end();
      if (!moved) {
        if (mode === "move") onEvent(e, el);
        return;
      }
      // Letting go isn't a click on the hour underneath, which would write a new event there.
      const swallow = (c: MouseEvent) => c.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      if (!dMin && !dDay) return;
      if (mode === "resize") onMove(e, s0, new Date(e0.getTime() + dMin * 60_000));
      else {
        const start = movedTo();
        onMove(e, start, new Date(start.getTime() + e0.getTime() - s0.getTime()));
      }
    };
    target.setPointerCapture(ev.pointerId);
    target.addEventListener("pointermove", onMoveP);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", end);
    window.addEventListener("keydown", onKey, true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* day names */}
      <div className="flex border-b border-white/[0.07]">
        <div className="w-14 shrink-0" />
        <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const isToday = sameDay(d, now);
            return (
              <button key={dayKey(d)} type="button" onClick={() => onDay(d)} className="flex flex-col items-center gap-0.5 py-1.5 hover:bg-white/[0.03]">
                <span className={cx("text-[11px] font-semibold tracking-wide uppercase", isToday ? "text-accent" : "text-muted")}>{d.toLocaleDateString(localeOf(t.lang), { weekday: "short" })}</span>
                <span className={cx("flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-[17px] tabular-nums", isToday ? "bg-accent font-semibold text-black" : "text-ink")}>{d.getDate()}</span>
              </button>
            );
          })}
        </div>
      </div>
      {/* all-day row */}
      <div className="flex border-b border-white/[0.07]">
        <div className="w-14 shrink-0 py-1 pr-2 text-right text-[10.5px] text-muted">{t("all day", "journée")}</div>
        <div className="grid min-h-[30px] flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d, i) => (
            <div key={dayKey(d)} onClick={() => onCreateAllDay(d)} className="flex min-w-0 cursor-pointer flex-col gap-[2px] border-l border-white/[0.06] p-[3px]">
              {allDay[i].slice(0, 3).map((e) => (
                <Chip key={e.id} e={e} onEvent={onEvent} day={dayKey(d)} />
              ))}
              {allDay[i].length > 3 && <span className="px-1 text-[11px] text-muted">{t(`${allDay[i].length - 3} more`, `${allDay[i].length - 3} de plus`)}</span>}
            </div>
          ))}
        </div>
      </div>
      {/* hours */}
      <div ref={scroller} className="relative min-h-[420px] flex-1 overflow-y-auto overscroll-contain">
        <div className="flex select-none" style={{ height: 24 * HOUR }}>
          <div className="relative w-14 shrink-0">
            {Array.from({ length: 23 }, (_, h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[10.5px] text-muted tabular-nums" style={{ top: (h + 1) * HOUR }}>
                {timeLabel(new Date(2024, 0, 1, h + 1), t.lang)}
              </span>
            ))}
          </div>
          <div ref={cols} className="relative grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {/* hour lines */}
            <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `repeating-linear-gradient(to bottom, rgba(255,255,255,0.06) 0 1px, transparent 1px ${HOUR}px)` }} />
            {days.map((d, di) => {
              const key = dayKey(d);
              const timed = (byDay.get(key) ?? []).filter((e) => !e.allDay);
              const nextDay = addDays(d, 1).getTime();
              const spans = timed.map((e) => {
                const start = Date.parse(e.start) <= d.getTime() ? 0 : minutesInto(new Date(e.start));
                const end = Date.parse(e.end) >= nextDay ? 24 * 60 : minutesInto(new Date(e.end));
                return { e, start, end: Math.max(start + 20, end) };
              });
              const lanes = layoutDay(spans.map((x) => ({ id: x.e.id, start: x.start, end: x.end })));
              const isToday = sameDay(d, now);
              return (
                <div
                  key={key}
                  className="relative border-l border-white/[0.06]"
                  onClick={(ev) => {
                    const r = ev.currentTarget.getBoundingClientRect();
                    const minutes = Math.floor(((ev.clientY - r.top) / HOUR) * 2) * 30;
                    const start = new Date(d);
                    start.setMinutes(minutes);
                    onCreate(start);
                  }}
                >
                  {spans.map(({ e, start, end }) => {
                    const l = lanes.get(e.id) ?? { lane: 0, lanes: 1 };
                    const color = COLOR_HEX[e.color];
                    const movable = canMove(e);
                    const short = end - start < 45;
                    return (
                      <div
                        key={e.id}
                        data-event
                        className={cx("absolute overflow-hidden rounded-[7px] text-left text-[11.5px] leading-tight shadow-[0_1px_3px_rgba(0,0,0,0.35)]", movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
                        style={{
                          top: (start / 60) * HOUR + 1,
                          height: Math.max(18, ((end - start) / 60) * HOUR - 2),
                          left: `calc(${(l.lane / l.lanes) * 100}% + 2px)`,
                          width: `calc(${100 / l.lanes}% - 4px)`,
                          background: `color-mix(in srgb, ${color} 26%, rgba(28,28,31,0.95))`,
                          boxShadow: `inset 3px 0 0 ${color}`,
                        }}
                        onClick={(ev) => ev.stopPropagation()}
                        onMouseDown={(ev) => ev.preventDefault()}
                        onPointerDown={(ev) => (movable ? drag(e, di, "move", ev) : undefined)}
                        onPointerUp={(ev) => {
                          if (!movable) onEvent(e, ev.currentTarget);
                        }}
                      >
                        <div className={cx("px-2 py-1", short && "flex items-center gap-1.5 py-0.5")}>
                          <span className="block truncate font-semibold text-ink">{e.title}</span>
                          <span className="block truncate text-ink-2/80">
                            <span data-time>{timeLabel(new Date(e.start), t.lang)}</span>
                            {!short && e.location ? ` · ${e.location}` : ""}
                          </span>
                        </div>
                        {movable && e.source === "event" && !short && (
                          <span aria-hidden className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" onPointerDown={(ev) => drag(e, di, "resize", ev)} />
                        )}
                      </div>
                    );
                  })}
                  {isToday && (
                    <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20" style={{ top: (minutesInto(now) / 60) * HOUR }}>
                      <span className="absolute -top-[5px] -left-[5px] h-[10px] w-[10px] rounded-full bg-[#ff453a]" />
                      <span className="block h-[2px] bg-[#ff453a]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ list

function Agenda({ from, byDay, onEvent }: { from: Date; byDay: Map<string, CalEvent[]>; onEvent: (e: CalEvent, el: HTMLElement | null) => void }) {
  const t = useT();
  const days = Array.from({ length: 60 }, (_, i) => addDays(startOfDay(from), i)).filter((d) => (byDay.get(dayKey(d)) ?? []).length > 0);
  if (!days.length) return <p className="px-6 py-12 text-center text-[13.5px] text-muted">{t("Nothing in the next two months.", "Rien dans les deux prochains mois.")}</p>;
  const today = new Date();
  return (
    <div className="flex-1 overflow-y-auto px-4 py-3 @min-[40rem]:px-6">
      {days.map((d) => (
        <section key={dayKey(d)} className="flex gap-4 border-b border-white/[0.06] py-3">
          <div className="w-20 shrink-0 pt-0.5">
            <p className={cx("text-[22px] leading-none font-semibold tabular-nums", sameDay(d, today) ? "text-accent" : "text-ink")}>{d.getDate()}</p>
            <p className="mt-1 text-[11.5px] text-muted uppercase">{d.toLocaleDateString(localeOf(t.lang), { month: "short", weekday: "short" })}</p>
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-1">
            {(byDay.get(dayKey(d)) ?? []).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={(ev) => onEvent(e, ev.currentTarget)} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left hover:bg-white/[0.05]">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_HEX[e.color] }} />
                  <span className="w-28 shrink-0 text-[12.5px] text-muted tabular-nums">{e.allDay ? t("All day", "Toute la journée") : `${timeLabel(new Date(e.start), t.lang)} – ${timeLabel(new Date(e.end), t.lang)}`}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{e.title}</span>
                  {e.client?.name && <span className="hidden shrink-0 text-[12px] text-muted @min-[40rem]:inline">{e.client.name}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
