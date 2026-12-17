"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, Check, CircleAlert, Clapperboard, Eye, FileInput, Focus, Gauge, GraduationCap, Loader, Mic, RefreshCw, RotateCcw, Scissors, Shuffle, Smile, Sparkles, Square, Sun, User, Video, Volume2, VolumeX, Waves } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { lookAt, type Look } from "@/lib/director/check";
import { judge, takeWords, TEXT_ROOM } from "@/lib/director/judge";
import { specOf } from "@/lib/director/grammar";
import { betterShot } from "@/lib/director/recognize";
import { beforeOf, skillFor } from "@/lib/director/skills";
import { checkVoice, hush, speak, unlockSound, warm } from "@/lib/director/voice";
import { askCamera } from "@/lib/director/camera";
import { MAX_CLIP_BYTES } from "@/lib/director/limits";
import { spoken, type Score } from "@/lib/director/pro";
import type { Plan, Shot, Take, Verdict } from "@/lib/director/types";
import { confirmClip, finishSession, recordTake, retryClip, swapSessionShot } from "@/app/actions/director";
import { Orb, Trays, beatOf } from "../parts";
import { ShotChips, ShotSketch } from "../shot-ui";
import { LiveCamera, canFilmLive, setupShows } from "./live";

const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const COUNT_FR = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
type Saving = "saving" | "saved" | "failed";
type Checked = { shot: Shot; file: File; look: Look; verdict: Verdict; takeNumber: number };

// About how long the director takes to say something: the live camera stays quiet meanwhile.
const saying = (text: string) => Math.min(9000, 900 + text.split(/\s+/).length * 340);
const quietAfter = (text: string) => performance.now() + saying(text);

// The Director at work: it gives one shot, the person films it with their phone and hands the
// clip back, the take is checked right here on the device, and the director says to keep it or
// what to fix. Kept clips are saved in the background while the next shot is given.
export function Stage({ sessionId, plan, takes: initial, done }: { sessionId: string; plan: Plan; takes: Take[]; done: boolean }) {
  const t = useT();
  const lang = t.lang;
  const [takes, setTakes] = useState<Take[]>(initial);
  const [started, setStarted] = useState(false);
  const [sound, setSound] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<Record<string, Saving>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [shots, setShots] = useState(plan.shots);
  const [dragging, setDragging] = useState(false);
  const [finishing, startFinish] = useTransition();
  const [swapping, startSwap] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const files = useRef(new Map<string, File>());
  // Filming through the live camera (the phone's or the computer's), or with the camera app.
  const [camera, setCamera] = useState(false);
  const [holdUntil, setHoldUntil] = useState(0);
  // The last take moves on to the next shot by itself, unless someone moved on first.
  const advance = useRef(0);

  // The plan as the server last sent it (a swapped shot arrives this way).
  const [seen, setSeen] = useState(plan.shots);
  if (seen !== plan.shots) {
    setSeen(plan.shots);
    setShots(plan.shots);
  }

  const kept = useMemo(() => {
    const map = new Map<string, Take>();
    for (const take of takes) if (take.good) map.set(take.shotId, take);
    return map;
  }, [takes]);
  // The models the script's shots call for: hands for a shot of hands, the object detector for a
  // shot that names a thing.
  const needs = useMemo(() => {
    const specs = shots.map(specOf);
    return { hands: specs.some((sp) => sp.focus === "hands"), things: specs.some((sp) => sp.focus === "object" || sp.props.length > 0) };
  }, [shots]);
  const live: Plan = useMemo(() => ({ ...plan, shots }), [plan, shots]);
  const next = shots.find((s) => !kept.has(s.id)) ?? null;
  const upNext = shots.find((s) => s.id === picked) ?? next ?? shots[shots.length - 1];
  // While a take is on screen, the screen stays on the shot it is a take of.
  const shot = checked?.shot ?? upNext;
  const index = Math.max(0, shots.findIndex((s) => s.id === shot.id));
  const left = shots.filter((s) => !kept.has(s.id)).length;
  const beat = beatOf(live, shot);
  const allKept = left === 0;
  const unsaved = takes.filter((t) => t.good && t.path && !t.uploaded && saving[t.id] !== "saved");

  const say = (text: string) => {
    setHoldUntil(quietAfter(text));
    if (!sound) return;
    speak(text, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) }, lang);
  };
  // The shot's direction and the one thing its skill says matters most; the hook (the first shot,
  // when it is said to camera) is the one that keeps people from scrolling past.
  const lineFor = (s: Shot, i: number) =>
    `${i === 0 ? t("First shot.", "Premier plan.") : i === shots.length - 1 ? t("Last shot.", "Dernier plan.") : t("Next shot.", "Plan suivant.")} ${s.direction}${i === 0 && s.lines ? t(" It's the hook: start strong on the very first word.", " C'est l'accroche : commencez fort dès le premier mot.") : ` ${t(skillFor(s).say)}`}`;
  // "Two more." after a kept take.
  const more = (n: number) => (n === 0 ? t("That was the last one.", "C'était le dernier.") : t(`${COUNT[n] ?? n} more.`, n === 1 ? "Plus qu'un." : `Plus que ${COUNT_FR[n] ?? n}.`));

  useEffect(() => () => hush(), []);
  // Whether the natural voice answers, known before anyone taps Start.
  useEffect(() => void checkVoice(lang), [lang]);

  // Sends a kept take's clip to storage, then tells the server it has arrived. A set often has a
  // weak signal: a send that fails is tried twice more, with a new pass, before the take shows
  // "Save it again" (the clip may also have arrived even though the answer was lost).
  const upload = async (takeId: string, file: File, pass: { path: string; token: string }) => {
    setSaving((s) => ({ ...s, [takeId]: "saving" }));
    let ok = false;
    let next: { path: string; token: string } | undefined = pass;
    for (let attempt = 0; attempt < 3 && next && !ok; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 3000 * attempt));
      try {
        await createClient().storage.from("footage").uploadToSignedUrl(next.path, next.token, file, { contentType: file.type || "video/mp4" });
        ok = !(await confirmClip(takeId)).error;
        if (!ok && attempt < 2) next = (await retryClip(takeId)).upload;
      } catch {
        // Offline for a moment: the next try asks for a new pass.
        next = attempt < 2 ? await retryClip(takeId).then((r) => r.upload, () => next) : undefined;
      }
    }
    setSaving((s) => ({ ...s, [takeId]: ok ? "saved" : "failed" }));
    if (ok) {
      files.current.delete(takeId);
      setTakes((list) => list.map((t) => (t.id === takeId ? { ...t, uploaded: true } : t)));
    }
  };

  const keep = async (c: Checked, forced: boolean) => {
    const verdict = forced ? { ...c.verdict, good: true, badge: "kept anyway", note: c.verdict.badge } : c.verdict;
    const answer = await recordTake(sessionId, c.shot.id, { good: verdict.good, badge: verdict.badge, note: verdict.note, findings: verdict.findings, seconds: c.look.measures.seconds, thumb: c.look.thumb, fileName: c.file.name, size: c.file.size, type: c.file.type });
    if (!answer.takeId) return void setProblem(answer.error ?? t("That take couldn't be noted.", "Impossible de noter cette prise."));
    const take: Take = { id: answer.takeId, shotId: c.shot.id, number: c.takeNumber, good: verdict.good, badge: verdict.badge, seconds: c.look.measures.seconds, thumb: c.look.thumb, uploaded: false, path: verdict.good ? "pending" : null, note: verdict.note, createdAt: new Date().toISOString() };
    setTakes((list) => [...list, take]);
    if (!verdict.good) return;
    if (answer.upload) {
      files.current.set(take.id, c.file);
      void upload(take.id, c.file, answer.upload);
    } else setSaving((s) => ({ ...s, [take.id]: "failed" }));
  };

  // A take, measured: judge it, say so, and keep it if it's good (a retake is only noted).
  // Through the live camera, a good take moves on to the next shot by itself.
  const judgeTake = async (file: File, look: Look) => {
    const number = takes.filter((t) => t.shotId === shot.id).length + 1;
    const verdict = judge(look.measures, shot, number, plan.aspect ?? "9:16", lang);
    const result: Checked = { shot, file, look, verdict, takeNumber: number };
    setChecked(result);
    const remaining = left - (verdict.good && !kept.has(shot.id) ? 1 : 0);
    // On the live camera the director calls the cut, as on set.
    const cut = camera ? `${t("Cut.", "Coupez.")} ` : "";
    say(verdict.good ? `${cut}${verdict.say} ${more(remaining)}` : `${cut}${verdict.say}`);
    await keep(result, false);
    if (camera && verdict.good && remaining > 0) {
      // The next shot still to film (the one just kept isn't in `kept` yet), announced aloud.
      const following = shots.find((s) => s.id !== shot.id && !kept.has(s.id)) ?? null;
      const ticket = ++advance.current;
      setTimeout(() => advance.current === ticket && goTo(following), Math.max(4500, saying(result.verdict.say) + 800));
    }
  };

  // A clip came back from the camera app (or was dropped in): look at it, then judge it.
  const take = async (file: File | undefined) => {
    if (!file || checking) return;
    setProblem(null);
    setChecked(null);
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm)$/i.test(file.name)) return void setProblem(t("That isn't a video. Film the shot, then choose the clip.", "Ce n'est pas une vidéo. Filmez le plan, puis choisissez le clip."));
    // Over 50 MB the storage refuses it: said now, before the take is judged and can't be kept.
    if (file.size > MAX_CLIP_BYTES) {
      const tooBig = t("This clip is over 50 MB, too big to keep. Film it again shorter, or set the camera to 1080p (Settings, Camera, Record Video).", "Ce clip dépasse 50 Mo, trop lourd pour être gardé. Refaites-le plus court, ou réglez l'appareil photo en 1080p (Réglages, Appareil photo, Vidéo).");
      say(t("That clip is too long to keep. Film it again, shorter.", "Ce clip est trop long pour être gardé. Refaites-le, plus court."));
      if (input.current) input.current.value = "";
      return void setProblem(tooBig);
    }
    setChecking(true);
    hush();
    try {
      await judgeTake(file, await lookAt(file, specOf(shot), needs));
    } catch {
      setProblem(t("I couldn't open that clip on this device. Film it again and choose the new clip.", "Je n'arrive pas à ouvrir ce clip sur cet appareil. Refaites la prise et choisissez le nouveau clip."));
      setChecked(null);
    } finally {
      setChecking(false);
      if (input.current) input.current.value = "";
    }
  };

  // The live camera filmed a take: it was measured while it was filmed.
  const liveTake = async (file: File, look: Look) => {
    setChecking(true);
    try {
      await judgeTake(file, look);
    } finally {
      setChecking(false);
    }
  };

  // The take fits another shot of the script much better (filmed out of order, or the wrong one):
  // it is judged again as that shot and kept there if it is good.
  const elsewhere =
    checked && checked.look.measures.seen && !checked.verdict.good
      ? betterShot(checked.look.measures.seen, checked.shot, shots, new Set(kept.keys()), checked.look.measures.pro?.voice ? checked.look.measures.pro.voice.speaking > 0.2 : null)
      : null;
  const fileAs = async (target: Shot) => {
    if (!checked) return;
    advance.current++;
    const number = takes.filter((tk) => tk.shotId === target.id).length + 1;
    const verdict = judge(checked.look.measures, target, number, plan.aspect ?? "9:16", lang);
    const result: Checked = { shot: target, file: checked.file, look: checked.look, verdict, takeNumber: number };
    setPicked(target.id);
    setChecked(result);
    say(verdict.good ? `${t(`Filed as shot ${shots.indexOf(target) + 1}.`, `Classée au plan ${shots.indexOf(target) + 1}.`)} ${verdict.say}` : verdict.say);
    await keep(result, false);
  };

  const goTo = (target: Shot | null) => {
    advance.current++;
    setChecked(null);
    setProblem(null);
    setPicked(target?.id ?? null);
    if (target) say(lineFor(target, shots.indexOf(target)));
  };

  // The live camera, asked for first thing in the tap that opens it: Safari only asks from a tap.
  const openCamera = () => {
    askCamera(shot.camera === "front" ? "user" : "environment");
    unlockSound();
    setCamera(true);
  };

  const start = () => {
    // The camera first; the phone's level sensors ask later, from the set checklist's Ready.
    const live = canFilmLive();
    if (live) askCamera(shot.camera === "front" ? "user" : "environment");
    // The voice too, from this tap: on an iPhone nothing the director says later would be heard.
    unlockSound();
    warm(
      lang === "fr"
        ? ["Parfait. On tourne. Regardez l'objectif.", "Parfait. On tourne.", "Bien. Restez comme ça.", "C'est la bonne."]
        : ["Perfect. Rolling. Eyes on the lens.", "Perfect. Rolling.", "Good. Hold it there.", "That's the one."],
      lang,
    );
    setStarted(true);
    // The live camera when this device has one the browser can use; the camera app otherwise.
    if (live) setCamera(true);
    // The set checklist speaks first and gives the shot after its Ready: nothing to say over it.
    if (!live || !setupShows(sessionId)) say(lineFor(shot, index));
  };
  const filmingLive = camera && started && !(allKept && !picked && !checked);
  // When the camera comes up, the stage scrolls into view: the brief above can wait.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (filmingLive) root.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [filmingLive]);

  const retry = async (takeId: string) => {
    const file = files.current.get(takeId);
    if (!file) return void setProblem(t("Film that shot again: the clip is no longer on this page.", "Refaites ce plan : le clip n'est plus sur cette page."));
    const pass = await retryClip(takeId);
    if (pass.upload) void upload(takeId, file, pass.upload);
    else setProblem(pass.error ?? t("The clip can't be saved right now.", "Impossible d'enregistrer le clip pour le moment."));
  };

  const finish = () =>
    startFinish(async () => {
      say(t("Done. Everything is sorted. Your footage is ready.", "Terminé. Tout est classé. Vos images sont prêtes."));
      const answer = await finishSession(sessionId);
      if (answer.error) setProblem(answer.error);
    });

  const verdict = checked?.verdict ?? null;
  // A before/after: the kept "before" frame, to line the "after" up on it.
  const before = beforeOf(shot, shots);
  const ghost = before ? (kept.get(before.id)?.thumb ?? null) : null;
  const footage = shots.reduce((total, s) => total + s.hold, 0);
  const face = checked?.look.face ?? null;
  const room = checked?.look.measures.headroom ?? null;

  return (
    <div
      ref={root}
      className="flex scroll-mt-4 flex-col gap-5"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void take(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="flex items-center gap-3">
        <ol className="flex flex-1 items-center gap-1.5" aria-label={t("Shots", "Plans")}>
          {shots.map((s, i) => (
            <li key={s.id}>
              <button type="button" onClick={() => goTo(s)} aria-label={t(`Shot ${i + 1}: ${s.title}${kept.has(s.id) ? ", kept" : ""}`, `Plan ${i + 1} : ${s.title}${kept.has(s.id) ? ", gardé" : ""}`)} aria-current={s.id === shot.id ? "step" : undefined} className={cx("block h-2.5 rounded-full transition-all", s.id === shot.id ? "w-6 bg-accent" : kept.has(s.id) ? "w-2.5 bg-accent/70" : "w-2.5 bg-white/20 hover:bg-white/40")} />
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => {
            if (sound) hush();
            setSound(!sound);
          }}
          aria-pressed={!sound}
          aria-label={sound ? t("Turn the voice off", "Couper la voix") : t("Turn the voice on", "Activer la voix")}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.07] text-ink-2 hover:bg-white/[0.12] hover:text-ink"
        >
          {sound ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />}
        </button>
      </div>

      <div className="grid gap-5 @min-[60rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* What the director says. */}
        <div className="flex min-w-0 flex-col items-start gap-4 @min-[60rem]:pt-6">
          {/* On a phone the live picture comes first: the orb steps aside to keep it in view. */}
          <div className={cx(filmingLive && "hidden @min-[60rem]:block")}>
            <Orb state={checking ? "checking" : speaking ? "speaking" : "idle"} />
          </div>
          <p className="kicker">{checking ? t("Checking", "Vérification") : t("Director", "Réalisateur")}</p>
          <p className="max-w-[520px] font-display text-[23px] leading-[1.28] font-medium tracking-[-0.012em] text-ink @min-[60rem]:text-[27px]" aria-live="polite">
            {checking
              ? t("Checking your shot.", "Je vérifie votre plan.")
              : verdict
                ? verdict.say
                : allKept && !picked
                  ? done
                    ? t("Done. Everything is sorted. Your footage is ready.", "Terminé. Tout est classé. Vos images sont prêtes.")
                    : t("That's every shot. Let me sort your footage.", "Tous les plans sont faits. Je classe vos images.")
                  : !started
                    ? t(`${shots.length} shots, about ${footage} seconds of footage. I'll give you one at a time and check each take.`, `${shots.length} plans, environ ${footage} secondes d'images. Je vous les donne un à la fois et je vérifie chaque prise.`)
                    : lineFor(shot, index)}
          </p>
          {problem && (
            <p role="alert" className="flex max-w-[520px] gap-2 text-[13.5px] text-warning">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {problem}
            </p>
          )}

          <input ref={input} type="file" accept="video/*" capture={shot.camera === "front" ? "user" : "environment"} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void take(e.target.files?.[0])} />
          <div className="flex flex-wrap items-center gap-2.5">
            {!started && !allKept ? (
              <Button variant="primary" onClick={start} className="h-12 px-7 text-[15px]">
                {t("Start", "Commencer")}
              </Button>
            ) : allKept && !picked && !checked ? (
              !done && (
                <Button variant="primary" onClick={finish} disabled={finishing || unsaved.some((t) => saving[t.id] === "saving")} className="h-12 px-7 text-[15px]">
                  {finishing ? t("Sorting…", "Classement…") : t("Sort my footage", "Classer mes images")}
                </Button>
              )
            ) : verdict?.good ? (
              <Button variant="primary" onClick={() => goTo(null)} className="h-12 px-7 text-[15px]">
                {left ? t("Next shot", "Plan suivant") : t("Finish", "Terminer")}
              </Button>
            ) : filmingLive ? (
              verdict &&
              !verdict.good &&
              checked && (
                <Button variant="ghost" onClick={() => void keep(checked, true).then(() => setChecked({ ...checked, verdict: { ...checked.verdict, good: true, badge: "kept anyway", say: t("Kept.", "Gardée.") } }))}>
                  {t("Keep it anyway", "La garder quand même")}
                </Button>
              )
            ) : (
              <>
                <Button variant="primary" disabled={checking} onClick={() => input.current?.click()} className="h-12 px-7 text-[15px]">
                  {checking ? <Loader size={17} className="animate-spin" aria-hidden /> : <Video size={17} aria-hidden />} {checking ? t("Checking…", "Vérification…") : verdict || kept.has(shot.id) ? t("Film it again", "Refaire la prise") : t("Film this shot", "Filmer ce plan")}
                </Button>
                {verdict && !verdict.good && checked && (
                  <Button variant="ghost" onClick={() => void keep(checked, true).then(() => setChecked({ ...checked, verdict: { ...checked.verdict, good: true, badge: "kept anyway", say: t("Kept.", "Gardée.") } }))}>
                    {t("Keep it anyway", "La garder quand même")}
                  </Button>
                )}
              </>
            )}
          </div>
          {started && !filmingLive && !verdict && !checking && !allKept && (
            <p className="text-[12.5px] text-muted">
              <span className="hidden @min-[60rem]:inline">{t("Film on your phone, then choose the clip here, or drop it on this window.", "Filmez avec votre téléphone, puis choisissez le clip ici ou déposez-le dans cette fenêtre.")} </span>
              {canFilmLive() && (
                <button type="button" onClick={openCamera} className="font-medium text-accent">
                  {t("Film here with the live camera", "Filmer ici avec la caméra en direct")}
                </button>
              )}
            </p>
          )}
          {/* Through the live camera, what the shot needs stays in view beside the picture. */}
          {filmingLive && <ShotNotes shot={shot} index={index} total={shots.length} />}
        </div>

        {/* The live camera; or the shot, or the take that was just checked. */}
        {filmingLive ? (
          <div className="order-first flex min-w-0 flex-col gap-3 @min-[60rem]:order-none">
            <LiveCamera
              filmId={sessionId}
              needs={needs}
              shot={shot}
              index={index}
              total={shots.length}
              aspect={plan.aspect ?? "9:16"}
              holdUntil={holdUntil}
              sound={sound}
              onSound={(on) => {
                if (!on) hush();
                setSound(on);
              }}
              onSay={say}
              onRecordStart={() => {
                advance.current++;
                setChecked(null);
                setProblem(null);
              }}
              onTake={(file, look) => void liveTake(file, look)}
              onClose={() => setCamera(false)}
              // Blocked: the phone's own camera app, which needs no permission from the browser.
              onCameraApp={() => {
                setCamera(false);
                input.current?.click();
              }}
              onShot={(step) => goTo(shots[Math.max(0, Math.min(shots.length - 1, index + step))] ?? null)}
              ghost={ghost}
              report={
                checked && verdict ? (
                  <TakeReport
                    verdict={verdict}
                    bonus={t(skillFor(checked.shot).bonus)}
                    elsewhere={elsewhere ? { index: shots.indexOf(elsewhere.shot), title: elsewhere.shot.title, file: () => void fileAs(elsewhere.shot) } : null}
                    last={left === 0 || (verdict.good && left <= 1 && !kept.has(shot.id))}
                    onNext={() => goTo(shots.find((s) => s.id !== shot.id && !kept.has(s.id)) ?? null)}
                    onAgain={() => {
                      advance.current++;
                      setChecked(null);
                    }}
                    onKeep={verdict.good ? undefined : () => void keep(checked, true).then(() => setChecked({ ...checked, verdict: { ...checked.verdict, good: true, badge: "kept anyway", say: t("Kept.", "Gardée.") } }))}
                  />
                ) : undefined
              }
            />
          </div>
        ) : checked || checking ? (
          <section className={cx("frost flex min-w-0 gap-4 rounded-[22px] p-4 @min-[40rem]:p-5", dragging && "ring-2 ring-accent")}>
            <div className="relative aspect-[9/16] w-[42%] max-w-[210px] shrink-0 overflow-hidden rounded-[14px] bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {checked?.look.frame && <img src={checked.look.frame} alt={t("A frame of your take", "Une image de votre prise")} className="h-full w-full object-cover" />}
              {checked && (
                <>
                  <span aria-hidden className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                  <span aria-hidden className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                  <span aria-hidden className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                  <span aria-hidden className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                  {face && <span aria-hidden className="absolute rounded-[8px] border border-white/80" style={{ left: `${face.x * 100}%`, top: `${face.y * 100}%`, width: `${face.w * 100}%`, height: `${face.h * 100}%` }} />}
                  {checked.shot.textRoom && room !== null && (
                    <span className={cx("absolute inset-x-0 top-0 flex items-start justify-center border-b border-dashed pt-1 text-[10px] font-semibold", room < TEXT_ROOM ? "border-danger bg-danger/25 text-white" : "border-success bg-success/20 text-white")} style={{ height: `${Math.max(4, Math.min(40, room * 100))}%` }}>
                      {t(`headroom ${Math.max(0, Math.round(room * 100))}%`, `espace ${Math.max(0, Math.round(room * 100))} %`)}
                    </span>
                  )}
                  <span className={cx("absolute inset-x-2 bottom-2 flex items-center justify-between rounded-[9px] px-2.5 py-1.5 text-[12px] font-semibold", verdict?.good ? "bg-success text-success-ink" : "bg-danger text-white")}>
                    {takeWords(verdict?.badge ?? "", lang)} <span className="text-[10px] tracking-[0.1em] uppercase opacity-80">{verdict?.good ? t("Saved", "Enregistrée") : t("Retake", "À refaire")}</span>
                  </span>
                </>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="kicker">
                {t("Shot", "Plan")} {index + 1} · {shot.place}
              </p>
              <h2 className="mt-1 text-[17px] font-semibold text-ink">{shot.title}</h2>
              <dl className="mt-3 flex flex-col gap-2 text-[13.5px]">
                {(verdict?.findings ?? []).map((f) => (
                  <div key={f.key} className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <dt className="text-muted">{f.label}</dt>
                    <dd className={cx("font-medium", f.ok ? "text-ink" : "text-danger")}>{f.value}</dd>
                    {f.note && <dd className={cx("basis-full text-[12px]", f.ok ? "text-muted" : "text-danger")}>{f.note}</dd>}
                  </div>
                ))}
                {checking && <p className="text-muted">{t("Reading the frames…", "Lecture des images…")}</p>}
                {checked?.look.measures.noFaceCheck && <p className="text-[12px] text-muted">{t("Framing couldn’t be checked on this device.", "Le cadrage n’a pas pu être vérifié sur cet appareil.")}</p>}
              </dl>
              {elsewhere && (
                <button type="button" onClick={() => void fileAs(elsewhere.shot)} className="mt-3 flex w-full items-center gap-2.5 rounded-[14px] bg-accent-soft px-3 py-2.5 text-left">
                  <FileInput size={17} className="shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold text-ink">{t(`This looks like shot ${shots.indexOf(elsewhere.shot) + 1}`, `On dirait le plan ${shots.indexOf(elsewhere.shot) + 1}`)}</span>
                    <span className="block truncate text-[12px] text-muted">{elsewhere.shot.title}</span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-semibold text-accent">{t("File it there", "La classer")}</span>
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className={cx("frost flex min-w-0 flex-col gap-4 rounded-[22px] p-5", dragging && "ring-2 ring-accent")}>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11.5px] font-semibold tracking-[0.1em] text-accent uppercase">{beat?.name}</span>
              <span className="text-[12.5px] text-muted tabular-nums">
                {t(`Shot ${index + 1} of ${shots.length}`, `Plan ${index + 1} sur ${shots.length}`)}
              </span>
            </div>
            <div>
              <h2 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.02em] text-ink">{shot.title}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{shot.direction}</p>
            </div>
            {/* A script's shot: what is said on camera, and the text that will sit on the shot. */}
            {(shot.lines || shot.onScreen || shot.voiceOver) && (
              <div className="flex flex-col gap-2 rounded-[14px] bg-white/[0.05] px-3.5 py-3">
                {shot.voiceOver && (
                  <p className="text-[14px] leading-relaxed text-ink-2">
                    <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("Voice-over", "Voix off")}</span>
                    {spoken(shot.voiceOver)}
                  </p>
                )}
                {shot.lines && (
                  <p className="text-[15px] leading-relaxed text-ink">
                    <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("Lines", "Texte")}</span>« {shot.lines} »
                  </p>
                )}
                {shot.onScreen && (
                  <p className="text-[13.5px] text-ink-2">
                    <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("On screen", "À l'écran")}</span>
                    {shot.onScreen}
                  </p>
                )}
              </div>
            )}
            <ShotChips spec={specOf(shot)} />
            <div className="flex gap-4">
              <div className="w-[92px] shrink-0">
                <ShotSketch spec={specOf(shot)} aspect={plan.aspect ?? "9:16"} textRoom={shot.textRoom} />
                <p className="mt-1.5 text-center text-[11px] text-muted">
                  {shot.camera === "front" ? t("Selfie camera", "Caméra avant") : t("Back camera", "Caméra arrière")} · {shot.zoom}
                </p>
              </div>
              <dl className="grid min-w-0 flex-1 content-start gap-2.5 text-[13.5px]">
                {[
                  // A script's shot is named by its scene: its "feeling" would repeat the title.
                  ...(plan.source === "script" ? [[t("Where", "Où"), shot.place]] : [[t("Feeling", "Ressenti"), shot.feeling]]),
                  [t("How to film it", "Comment le filmer"), shot.setup],
                  [t("Tip", "Astuce"), shot.tip],
                  [t("Hold", "Durée"), t(`${shot.hold} seconds`, `${shot.hold} secondes`)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{label}</dt>
                    <dd className="text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <ProWay shot={shot} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[12.5px]">
              {kept.has(shot.id) ? (
                <span className="inline-flex items-center gap-1.5 text-success">
                  <Check size={14} aria-hidden /> {t("Kept", "Gardé")}
                  {kept.get(shot.id)?.note ? ` · ${takeWords(kept.get(shot.id)?.note ?? "", lang)}` : ""}
                </span>
              ) : (
                <span className="text-muted">{t("Not filmed yet", "Pas encore filmé")}</span>
              )}
              {!kept.has(shot.id) && !done && plan.source !== "script" && (
                <button type="button" disabled={swapping} onClick={() => startSwap(async () => void (await swapSessionShot(sessionId, shot.id).then((r) => r.error && setProblem(r.error))))} className="inline-flex items-center gap-1.5 text-ink-2 hover:text-ink disabled:opacity-50">
                  <Shuffle size={13} aria-hidden /> {swapping ? t("Changing…", "Changement…") : t("Give me another shot", "Proposer un autre plan")}
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      <Trays plan={live} kept={kept} current={shot.id} onPick={(id) => goTo(shots.find((s) => s.id === id) ?? null)} />

      {/* On a phone the page is long: Start stays in reach at the bottom of the window. */}
      {!started && !allKept && (
        <div className="sticky bottom-3 z-10 flex justify-center @min-[60rem]:hidden">
          <Button variant="primary" onClick={start} className="h-12 w-full max-w-[420px] px-7 text-[15px] shadow-[0_10px_30px_-8px_rgba(0,0,0,0.7)]">
            <Video size={17} aria-hidden /> {t(`Start · ${shots.length} shots`, `Commencer · ${shots.length} plans`)}
          </Button>
        </div>
      )}

      {unsaved.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-[12.5px]">
          {unsaved.map((take) => {
            const state = saving[take.id];
            const name = shots.find((s) => s.id === take.shotId)?.title ?? t("A clip", "Un clip");
            return (
              <li key={take.id} className="flex flex-wrap items-center gap-2 text-ink-2">
                {state === "saving" ? <Loader size={13} className="animate-spin text-muted" aria-hidden /> : <CircleAlert size={13} className="text-warning" aria-hidden />}
                <span>
                  {name}
                  {t(": ", " : ")}
                  {state === "saving" ? t("saving the clip…", "enregistrement du clip…") : t("the clip isn't saved yet.", "le clip n'est pas encore enregistré.")}
                </span>
                {state !== "saving" && (
                  <button type="button" onClick={() => void retry(take.id)} className="inline-flex items-center gap-1 font-medium text-accent">
                    <RefreshCw size={12} aria-hidden /> {t("Save it again", "Réessayer")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// What the shot needs, in a few lines, beside the live camera: what is said and the text that
// goes on screen (a script's shot), how to film it, how long to hold it.
function ShotNotes({ shot, index, total }: { shot: Shot; index: number; total: number }) {
  const t = useT();
  return (
    <div className="frost flex w-full max-w-[520px] flex-col gap-2.5 rounded-[18px] p-4 text-[13.5px]">
      <p className="kicker">
        {t(`Shot ${index + 1} of ${total}`, `Plan ${index + 1} sur ${total}`)} · {shot.place}
      </p>
      <p className="text-[16px] font-semibold text-ink">{shot.title}</p>
      {shot.lines && (
        <p className="text-[15px] leading-relaxed text-ink">
          <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("Lines", "Texte")}</span>« {shot.lines} »
        </p>
      )}
      {shot.onScreen && (
        <p className="text-ink-2">
          <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("On screen", "À l'écran")}</span>
          {shot.onScreen}
        </p>
      )}
      <p className="text-ink-2">
        <span className="mr-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("How", "Comment")}</span>
        {shot.setup} · {shot.camera === "front" ? t("selfie camera", "caméra avant") : t("back camera", "caméra arrière")} · {t(`hold ${shot.hold}s`, `${shot.hold} s`)}
      </p>
      {shot.tip && <p className="text-[12.5px] text-muted">{shot.tip}</p>}
      <ProWay shot={shot} />
    </div>
  );
}

// How a professional films this kind of shot: the director's skill for it, in its steps.
function ProWay({ shot }: { shot: Shot }) {
  const t = useT();
  const skill = skillFor(shot);
  return (
    <div className="rounded-[14px] bg-accent-soft px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-accent uppercase">
        <GraduationCap size={14} aria-hidden /> {t("The pro way", "Comme un pro")} · {t(skill.name)}
      </p>
      <ol className="mt-2 flex flex-col gap-1.5 text-[13.5px] text-ink">
        {skill.steps.map((step, i) => (
          <li key={i} className="flex items-start gap-2 leading-snug">
            <span className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-accent text-[10.5px] font-bold text-accent-ink tabular-nums">{i + 1}</span>
            {t(step)}
          </li>
        ))}
      </ol>
    </div>
  );
}

// The review of a take, over the camera: keep or retake, the director's note, and a score for
// each craft (script, eyes, emotion, voice, pace, body, confidence, picture).
const SCORE_ICON: Record<Score["key"], React.ReactNode> = {
  shot: <Focus size={15} aria-hidden />,
  script: <Clapperboard size={15} aria-hidden />,
  eyes: <Eye size={15} aria-hidden />,
  emotion: <Smile size={15} aria-hidden />,
  voice: <Mic size={15} aria-hidden />,
  pace: <Gauge size={15} aria-hidden />,
  body: <User size={15} aria-hidden />,
  confidence: <Sparkles size={15} aria-hidden />,
  frame: <Square size={14} aria-hidden />,
  light: <Sun size={15} aria-hidden />,
  steady: <Waves size={15} aria-hidden />,
  edit: <Scissors size={15} aria-hidden />,
};
const SCORE_NAME: Record<Score["key"], { en: string; fr: string }> = {
  shot: { en: "Shot", fr: "Plan" },
  script: { en: "Script", fr: "Texte" },
  eyes: { en: "Eyes", fr: "Regard" },
  emotion: { en: "Emotion", fr: "Émotion" },
  voice: { en: "Voice", fr: "Voix" },
  pace: { en: "Pace", fr: "Rythme" },
  body: { en: "Body", fr: "Posture" },
  confidence: { en: "Confidence", fr: "Assurance" },
  frame: { en: "Frame", fr: "Cadre" },
  light: { en: "Light", fr: "Lumière" },
  steady: { en: "Steady", fr: "Stabilité" },
  edit: { en: "Edit", fr: "Montage" },
};

function TakeReport({ verdict, bonus, last, elsewhere, onNext, onAgain, onKeep }: { verdict: Verdict; bonus?: string; last: boolean; elsewhere?: { index: number; title: string; file: () => void } | null; onNext: () => void; onAgain: () => void; onKeep?: () => void }) {
  const t = useT();
  const scores = verdict.scores ?? [];
  return (
    <section className="animate-pop-in rounded-[20px] bg-[rgba(20,20,22,0.88)] p-4 text-white shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8),inset_0_0_0_0.5px_rgba(255,255,255,0.2)] backdrop-blur-xl" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", verdict.good ? "bg-success text-success-ink" : "bg-danger text-white")}>
          {verdict.good ? <Check size={20} strokeWidth={3} aria-hidden /> : <RotateCcw size={19} strokeWidth={2.5} aria-hidden />}
        </span>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{verdict.good ? t("We keep it", "On la garde") : t("One more", "On la refait")}</p>
          <p className="text-[13.5px] leading-snug text-white/80">{verdict.say}</p>
        </div>
      </div>
      {scores.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-1.5 @min-[30rem]:grid-cols-3">
          {scores.map((s) => (
            <li key={s.key} className="flex items-center gap-2 rounded-[12px] bg-white/[0.07] px-2.5 py-2">
              <span className={cx(s.score >= 80 ? "text-success" : s.score >= 60 ? "text-warning" : "text-danger")}>{SCORE_ICON[s.key]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] leading-tight font-semibold">{t(SCORE_NAME[s.key])}</span>
                <span className="block truncate text-[11px] leading-tight text-white/60">{s.value}</span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/10">
                  <span className={cx("block h-full rounded-full", s.score >= 80 ? "bg-success" : s.score >= 60 ? "bg-warning" : "bg-danger")} style={{ width: `${Math.max(6, s.score)}%` }} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {/* A keeper: the extra a professional grabs for the edit, while the set is ready. */}
      {verdict.good && bonus && (
        <p className="mt-3 flex items-start gap-2 rounded-[12px] bg-white/[0.07] px-3 py-2 text-[12.5px] leading-snug text-white/85">
          <GraduationCap size={15} className="mt-px shrink-0 text-accent" aria-hidden />
          <span>
            <span className="font-semibold text-white">{t("Bonus for the edit", "Bonus pour le montage")}</span> · {bonus}
          </span>
        </p>
      )}
      {/* The director recognised another shot of the script in this take. */}
      {elsewhere && (
        <button type="button" onClick={elsewhere.file} className="mt-3 flex w-full items-center gap-2.5 rounded-[14px] bg-accent/15 px-3 py-2.5 text-left shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.35)]">
          <FileInput size={17} className="shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold">{t(`This looks like shot ${elsewhere.index + 1}`, `On dirait le plan ${elsewhere.index + 1}`)}</span>
            <span className="block truncate text-[12px] text-white/70">{elsewhere.title}</span>
          </span>
          <span className="shrink-0 text-[12.5px] font-semibold text-accent">{t("File it there", "La classer")}</span>
        </button>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {verdict.good ? (
          <Button variant="primary" onClick={onNext} className="h-11 flex-1 px-5">
            {last ? t("Finish", "Terminer") : t("Next shot", "Plan suivant")} <ArrowRight size={16} aria-hidden />
          </Button>
        ) : (
          <Button variant="primary" onClick={onAgain} className="h-11 flex-1 px-5">
            <RotateCcw size={16} aria-hidden /> {t("Film it again", "Refaire la prise")}
          </Button>
        )}
        {verdict.good ? (
          <Button variant="ghost" onClick={onAgain} className="h-11 text-white/80">
            {t("Do it again anyway", "La refaire quand même")}
          </Button>
        ) : (
          onKeep && (
            <Button variant="ghost" onClick={onKeep} className="h-11 text-white/80">
              {t("Keep it anyway", "La garder quand même")}
            </Button>
          )
        )}
      </div>
    </section>
  );
}
