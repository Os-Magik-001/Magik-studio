"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Call, Device } from "@twilio/voice-sdk";
import { callOutcome, startCall, startClientCall } from "@/app/actions/phone";
import { audioSession, stopAll } from "@/lib/director/camera";
import { l, type L } from "@/lib/i18n";

// The call in progress. It lives here, outside every window: a seller can open a contact, look
// at the calendar or close the CRM and the call goes on. One call at a time.

export type Phase = "opening" | "ringing" | "talking" | "ended";
// Who is called: a contact of the CRM, or a client of the studio.
export type Callee = { kind: "lead" | "client"; id: string; name: string };
export type PhoneCall = Callee & {
  phase: Phase;
  callId: string | null;
  answeredAt: number | null;
  // How long they talked, once it is over.
  seconds: number;
  muted: boolean;
  // The studio records its calls: the contact is told, the caller sees it.
  recorded: boolean;
  // How it ended, from the phone network: completed, no_answer, busy, failed.
  result: string | null;
  problem: L | string | null;
};

let current: PhoneCall | null = null;
let device: Device | null = null;
let live: Call | null = null;
let microphone: MediaStream | null = null;
let tone: { stop: () => void } | null = null;
let awake: { release: () => Promise<void> } | null = null;
// Which press of Call is being served: an answer for an older one is dropped.
let turn = 0;

const listeners = new Set<() => void>();
function set(next: PhoneCall | null) {
  current = next;
  listeners.forEach((tell) => tell());
}
const change = (fields: Partial<PhoneCall>) => current && set({ ...current, ...fields });

export const usePhoneCall = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => current,
    () => null,
  );
export const onTheLine = (call: PhoneCall | null) => !!call && call.phase !== "ended";

// Seconds since they answered, counted while they talk.
export function useTalkTime(call: PhoneCall | null) {
  const since = call?.phase === "talking" ? call.answeredAt : null;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!since) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [since]);
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : (call?.seconds ?? 0);
}

// ---------------------------------------------------------------- the sound of a phone ringing

// Played when the network sends none of its own: North America's, two seconds in six.
function ringback(): { stop: () => void } | null {
  try {
    const context = new AudioContext();
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    for (const hertz of [440, 480]) {
      const wave = context.createOscillator();
      wave.frequency.value = hertz;
      wave.connect(gain);
      wave.start();
    }
    const burst = () => {
      gain.gain.setTargetAtTime(0.05, context.currentTime, 0.01);
      gain.gain.setTargetAtTime(0, context.currentTime + 2, 0.01);
    };
    burst();
    const id = setInterval(burst, 6000);
    return {
      stop: () => {
        clearInterval(id);
        void context.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- a call, from start to finish

const MIC: Record<string, L> = {
  NotAllowedError: l("Allow the microphone for this site in your browser, then call again.", "Autorisez le micro pour ce site dans votre navigateur, puis rappelez."),
  NotFoundError: l("No microphone found. Plug one in, then call again.", "Aucun micro trouvé. Branchez-en un, puis rappelez."),
  NotReadableError: l("Another app is using the microphone. Close it, then call again.", "Une autre application utilise le micro. Fermez-la, puis rappelez."),
};
const NO_CALLS = l("This browser can't make calls. Use Chrome, Safari or Edge.", "Ce navigateur ne permet pas d'appeler. Utilisez Chrome, Safari ou Edge.");
const REFUSED = l("The phone line refused the call. Ask your studio manager to check CRM › More › Phone.", "La ligne a refusé l'appel. Demandez au gestionnaire du studio de vérifier CRM › Plus › Téléphone.");
const DROPPED = l("The line dropped. Check your internet, then call again.", "La ligne a coupé. Vérifiez votre connexion internet, puis rappelez.");

// Twilio's error numbers: 201xx and 313xx are about the pass and the account.
const problemOf = (code: number | undefined) => (code === 31401 || code === 31402 || code === 31208 ? MIC.NotAllowedError : code && ((code >= 20100 && code < 20200) || (code >= 31200 && code < 31210) || code === 31002) ? REFUSED : DROPPED);

const finish = async (problem: L | string | null = null) => {
  const ended = current;
  if (!ended || ended.phase === "ended") return;
  const served = turn;
  tone?.stop();
  tone = null;
  live = null;
  const old = device;
  device = null;
  if (microphone) stopAll(microphone);
  microphone = null;
  void awake?.release().catch(() => {});
  awake = null;
  try {
    const session = audioSession();
    if (session) session.type = "auto";
  } catch {}
  change({ phase: "ended", muted: false, seconds: ended.answeredAt ? Math.round((Date.now() - ended.answeredAt) / 1000) : 0, problem, result: ended.answeredAt ? "completed" : null });
  // Once the goodbye is sent.
  setTimeout(() => old?.destroy(), 400);
  if (!ended.callId) return;
  // What the network says happened arrives a moment later.
  for (let attempt = 0; attempt < 5; attempt++) {
    await new Promise((r) => setTimeout(r, 700));
    const said = await callOutcome(ended.callId).catch(() => null);
    if (served !== turn || !current) return;
    if (said && said.status !== "starting" && said.status !== "ringing") {
      change({ result: said.status, seconds: said.status === "completed" ? said.seconds : 0 });
      return;
    }
  }
};

// From the tap on Call. The microphone is asked for first, in the tap itself: Safari only shows
// its question then.
export async function dial(callee: Callee) {
  if (onTheLine(current)) return;
  const mine = ++turn;
  set({ kind: callee.kind, id: callee.id, name: callee.name, phase: "opening", callId: null, answeredAt: null, seconds: 0, muted: false, recorded: false, result: null, problem: null });
  const stillOn = () => mine === turn && onTheLine(current);
  if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") return void finish(NO_CALLS);
  try {
    const session = audioSession();
    if (session) session.type = "play-and-record";
  } catch {}
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    if (stillOn()) void finish(MIC[e instanceof DOMException ? e.name : ""] ?? MIC.NotFoundError);
    return;
  }
  if (!stillOn()) return stopAll(stream);
  microphone = stream;

  try {
    const [sdk, start] = await Promise.all([import("@twilio/voice-sdk"), callee.kind === "client" ? startClientCall(callee.id) : startCall(callee.id)]);
    if (!stillOn()) return;
    if ("error" in start) return void finish(start.error);
    change({ callId: start.callId, recorded: start.recorded });
    // The library asks for the microphone again: it gets the one already open.
    let given = false;
    const mic = (constraints: MediaStreamConstraints) => {
      if (given) return navigator.mediaDevices.getUserMedia(constraints);
      given = true;
      return Promise.resolve(stream);
    };
    device = new sdk.Device(start.token, { logLevel: "silent", closeProtection: true, getUserMedia: mic });
    device.on("error", (e: { code?: number }) => stillOn() && current?.phase !== "talking" && void finish(problemOf(e.code)));
    const call = await device.connect({ params: { call: start.callId } });
    if (!stillOn()) return call.disconnect();
    live = call;
    call.on("ringing", (hasSound: boolean) => {
      if (!stillOn()) return;
      change({ phase: "ringing" });
      if (!hasSound) tone ??= ringback();
    });
    // They picked up.
    call.on("accept", () => {
      if (!stillOn()) return;
      tone?.stop();
      tone = null;
      change({ phase: "talking", answeredAt: Date.now() });
      navigator.wakeLock?.request("screen").then((lock) => (stillOn() ? (awake = lock) : void lock.release()), () => {});
    });
    for (const over of ["disconnect", "cancel", "reject"] as const) call.on(over, () => stillOn() && void finish());
    // Once they talk, the library mends a weak connection by itself, and says when it gave up.
    call.on("error", (e: { code?: number }) => stillOn() && current?.phase !== "talking" && void finish(problemOf(e.code)));
  } catch (e) {
    if (e) console.error("[phone]", e);
    if (stillOn()) void finish(problemOf((e as { code?: number } | null)?.code));
  }
}

export function hangUp() {
  if (!onTheLine(current)) return;
  const call = live;
  void finish();
  call?.disconnect();
}

export function mute(on: boolean) {
  live?.mute(on);
  change({ muted: on });
}

// A key pressed for a menu or an extension.
export const press = (key: string) => live?.sendDigits(key);

// The call is written down, or left aside.
export const clearCall = () => current?.phase === "ended" && set(null);
