"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Mic } from "lucide-react";
import { useT } from "@/components/i18n";

// Voice typing in every text box. When a box is being typed in, a small microphone sits at its
// right edge; tap it and talk: the words appear in the box as they are said, where the cursor
// was. Tap again (or type, or leave the box) to stop, then send as usual.
//
// The browser's own speech recognition does the listening (Safari, Chrome, Edge). Where there
// is none, or it is turned off (Safari without Siri), the sound is recorded and written out by
// the server (/api/director/hear), once the person taps to stop.
//
// A box opts out with data-no-dictation. Passwords, e-mails, numbers and dates never get one.

type Field = HTMLInputElement | HTMLTextAreaElement;

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const TYPED = new Set(["text", "search", ""]);

function dictatable(el: EventTarget | null): el is Field {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled && !el.closest("[data-no-dictation]");
  if (!(el instanceof HTMLInputElement)) return false;
  return TYPED.has(el.type) && !el.readOnly && !el.disabled && !el.closest("[data-no-dictation]") && el.autocomplete !== "one-time-code" && el.getBoundingClientRect().width >= 140;
}

// Writes into a box the way typing does, so the page's own state follows.
function setValue(el: Field, value: string, caret: number) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const limit = el.maxLength > 0 ? el.maxLength : Infinity;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value.slice(0, limit));
  el.dispatchEvent(new Event("input", { bubbles: true }));
  try {
    el.setSelectionRange(Math.min(caret, limit), Math.min(caret, limit));
  } catch {}
}

// Room for the microphone at the box's right edge, so the last words aren't under it. Returns
// how to put the box back.
function makeRoom(el: Field) {
  const was = el.style.paddingRight;
  if (parseFloat(getComputedStyle(el).paddingRight) < 34) el.style.paddingRight = "36px";
  return () => {
    el.style.paddingRight = was;
  };
}

const recognizer = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

type Mode = "idle" | "listening" | "writing";

export function Dictation() {
  const t = useT();
  const lang = t.lang;
  const [field, setField] = useState<Field | null>(null);
  const [rect, setRect] = useState<{ right: number; top: number; height: number; tall: boolean } | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [note, setNote] = useState<string | null>(null);
  // The session in progress: where the words go, and how to end it.
  const session = useRef<{ el: Field; before: string; after: string; stop: () => void } | null>(null);
  // Safari without Siri says no: the server writes it out from then on.
  const serverOnly = useRef(false);

  // Which box is being typed in.
  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      if (dictatable(e.target)) setField(e.target);
    };
    const onOut = (e: FocusEvent) => {
      const next = e.relatedTarget as HTMLElement | null;
      if (next?.closest?.("[data-dictation-button]")) return;
      // Keyboard users tab onto the microphone and away again.
      if ((e.target as HTMLElement | null)?.closest?.("[data-dictation-button]")) {
        if (next && dictatable(next)) return;
        session.current?.stop();
        return setField(null);
      }
      // Leaving the box ends the dictation in it.
      session.current?.stop();
      setField((f) => (f === e.target ? null : f));
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  // Where the microphone goes: kept on the box as it moves (a window dragged, a list scrolled).
  useEffect(() => {
    if (!field) return;
    const unpad = makeRoom(field);
    let frame = 0;
    let last = "";
    const follow = () => {
      if (!field.isConnected) return setField(null);
      const r = field.getBoundingClientRect();
      const tall = field instanceof HTMLTextAreaElement && r.height > 44;
      const key = `${r.right}|${r.top}|${r.height}|${tall}`;
      if (key !== last) {
        last = key;
        setRect(r.width && r.height ? { right: r.right, top: r.top, height: r.height, tall } : null);
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => {
      cancelAnimationFrame(frame);
      unpad();
      setRect(null);
    };
  }, [field]);

  // Typing ends the dictation; Escape too.
  useEffect(() => {
    if (mode !== "listening") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
      session.current?.stop();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode]);

  // A note fades after a few seconds.
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);

  // The words said so far, in the box where the cursor was.
  const write = (heard: string) => {
    const s = session.current;
    if (!s) return;
    let words = heard.replace(/\s+/g, " ").trim();
    if (!words) return;
    const start = !s.before.trim() || /[.!?]\s*$/.test(s.before);
    if (start) words = words.charAt(0).toLocaleUpperCase(lang === "fr" ? "fr-CA" : "en-US") + words.slice(1);
    const gap = s.before && !/\s$/.test(s.before) ? " " : "";
    const tail = s.after && !/^\s/.test(s.after) ? " " : "";
    setValue(s.el, s.before + gap + words + tail + s.after, (s.before + gap + words).length);
  };

  const begin = (el: Field) => {
    const before = el.value.slice(0, el.selectionStart ?? el.value.length);
    const after = el.value.slice(el.selectionEnd ?? el.value.length);
    const Engine = serverOnly.current ? null : recognizer();
    if (Engine) return listen(el, before, after, Engine);
    return record(el, before, after);
  };

  const listen = (el: Field, before: string, after: string, Engine: new () => Recognition) => {
    const rec = new Engine();
    rec.lang = lang === "fr" ? "fr-CA" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      session.current = null;
      setMode("idle");
    };
    session.current = { el, before, after, stop: () => rec.stop() };
    rec.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) parts.push(e.results[i][0]?.transcript ?? "");
      write(parts.join(" "));
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setNote(t("Allow the microphone to talk instead of typing.", "Autorisez le micro pour dicter."));
      else if (e.error === "service-not-allowed" || e.error === "network" || e.error === "language-not-supported") {
        // This browser can't listen itself: record instead.
        serverOnly.current = true;
        end();
        return record(el, before, after);
      }
      end();
    };
    rec.onend = end;
    try {
      rec.start();
      setMode("listening");
    } catch {
      end();
    }
  };

  const record = async (el: Field, before: string, after: string) => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setNote(t("Voice typing doesn't work in this browser.", "La dictée ne fonctionne pas dans ce navigateur."));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNote(t("Allow the microphone to talk instead of typing.", "Autorisez le micro pour dicter."));
      return;
    }
    const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((x) => MediaRecorder.isTypeSupported(x));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      setMode("writing");
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType || type || "audio/webm" });
        const res = await fetch(`/api/director/hear?lang=${lang}`, { method: "POST", headers: { "content-type": blob.type }, body: blob });
        const heard = res.ok ? ((await res.json()) as { text?: string }).text : null;
        if (heard) write(heard);
        else setNote(t("Couldn't write it out. Try again.", "Impossible de l'écrire. Réessayez."));
      } catch {
        setNote(t("Couldn't write it out. Try again.", "Impossible de l'écrire. Réessayez."));
      } finally {
        session.current = null;
        setMode("idle");
      }
    };
    session.current = { el, before, after, stop: () => recorder.state !== "inactive" && recorder.stop() };
    recorder.start(500);
    setMode("listening");
  };

  if (!field || !rect || typeof document === "undefined") return null;
  const size = 28;
  const left = rect.right - size - 5;
  const top = rect.tall ? rect.top + rect.height - size - 6 : rect.top + (rect.height - size) / 2;
  const listening = mode === "listening";

  return createPortal(
    <>
      <button
        type="button"
        data-dictation-button
        aria-label={listening ? t("Stop voice typing", "Arrêter la dictée") : t("Voice typing", "Dictée vocale")}
        title={listening ? t("Stop", "Arrêter") : t("Talk instead of typing", "Parlez au lieu d'écrire")}
        aria-pressed={listening}
        // The box keeps the cursor: the words go where it is.
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          if (mode === "writing") return;
          if (session.current) session.current.stop();
          else begin(field);
        }}
        className={`dictation-mic fixed z-[10050] flex items-center justify-center rounded-full transition-[background,transform] duration-150 active:scale-90 ${listening ? "is-on" : ""}`}
        style={{ left, top, width: size, height: size }}
      >
        {mode === "writing" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Mic size={14} strokeWidth={2.2} aria-hidden />}
      </button>
      {(listening || note) && (
        <span role="status" className="dictation-note fixed z-[10050] -translate-x-full rounded-full px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap" style={{ left: left - 6, top: top + 3 }}>
          {note ?? t("Listening…", "J'écoute…")}
        </span>
      )}
    </>,
    document.body,
  );
}
