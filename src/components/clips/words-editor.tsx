"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftToLine, ArrowRightToLine, Minus, PencilLine, Plus, RotateCcw } from "lucide-react";
import { changeClip } from "@/app/actions/clips";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Button, Input, cx } from "@/components/ui";
import type { ClipPage } from "@/lib/clips/data";
import type { Range } from "@/lib/clips/settings";
import { endAt, keeps, reach, secondsOf, startAt, withWords, without } from "@/lib/clips/talk";
import { clockOf } from "@/lib/clips/words";

// Changing what a clip says: its words are lit in what was said around them. Pressing a word
// gives what can be done from there. Nothing is made again until the button at the end.
export function WordsEditor({ clip }: { clip: ClipPage }) {
  const t = useT();
  const [opening, setOpening] = useState<Range[]>(clip.cut.ranges.slice(0, clip.cut.opening));
  const [body, setBody] = useState<Range[]>(clip.cut.ranges.slice(clip.cut.opening));
  const [fixes, setFixes] = useState(clip.fixes);
  const [at, setAt] = useState<number | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  // It opens on the words the clip keeps, a little of what came before above them.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = page.current;
    const first = box?.querySelector<HTMLElement>(".is-in");
    if (box && first) box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top - 76;
  }, []);
  const time = (i: number) => clip.words[i];
  const seconds = secondsOf(time, [...opening, ...body]);
  const all = [...opening, ...body];
  const changed = JSON.stringify([all, opening.length, fixes]) !== JSON.stringify([clip.cut.ranges, clip.cut.opening, clip.fixes]);
  const sentences = useMemo(() => new Map(clip.stretches.flatMap((s) => s.sentences.map((x) => [x.first, x.first + x.words.length - 1] as [number, number]))), [clip.stretches]);
  const sentence = at === null ? null : ([...sentences].find(([a, b]) => at >= a && at <= b) ?? null);
  const inside = at !== null && keeps(body, at);
  const reaches = at !== null && !inside && body.length > 0 && (at < body[0][0] || at > body.at(-1)![1]);
  const set = (next: Range[]) => {
    if (next.length) setBody(next);
    setAt(null);
    setWriting(null);
  };
  const say = (i: number, text: string) => fixes[i] ?? text;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[17px] text-muted">{t("Press a word to start, stop or cut there.", "Appuyez sur un mot pour commencer, arrêter ou couper là.")}</p>
        <span className="text-[20px] font-semibold text-ink tabular-nums">≈ {clockOf(seconds)}</span>
      </div>
      {opening.length > 0 && (
        <div className="lg-row mb-4 flex items-center gap-4 rounded-[22px] p-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-accent">{t("Shown first", "Montré en premier")}</span>
            <span className="block text-[17px] text-ink">{opening.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => clip.words[a + i]?.text ?? "")).join(" ")}</span>
          </span>
          <button type="button" className="crm-chip" onClick={() => setOpening([])}>
            <Minus size={17} aria-hidden /> {t("Remove", "Retirer")}
          </button>
        </div>
      )}
      <div ref={page} className="clip-words">
        {clip.stretches.map((s, k) => (
          <div key={k} className={cx(k > 0 && "mt-5 border-t border-white/10 pt-5")}>
            {s.sentences.map((x) => (
              <span key={x.first}>
                {x.words.map((w, j) => {
                  const i = x.first + j;
                  // Written with the word before it.
                  if (fixes[i] === "") return null;
                  return (
                    <span key={i}>
                      <button type="button" aria-pressed={at === i} className={cx("clip-word", keeps(body, i) && "is-in", at === i && "is-at", !!fixes[i] && "is-fixed")} onClick={() => (setAt(at === i ? null : i), setWriting(null))}>
                        {say(i, w)}
                      </button>{" "}
                    </span>
                  );
                })}
              </span>
            ))}
          </div>
        ))}
        {!clip.stretches.length && <p className="text-[17px] text-muted">{t("The words aren't there any more.", "Les mots ne sont plus là.")}</p>}
      </div>

      <div className="clip-tools">
        {at === null || !sentence ? (
          <ActionForm action={changeClip} className="flex w-full flex-wrap items-center gap-3 [&>p]:m-0! [&>p]:text-[16px]">
            <input type="hidden" name="clipId" value={clip.id} />
            <input type="hidden" name="ranges" value={JSON.stringify({ ranges: all, opening: opening.length })} />
            <input type="hidden" name="fixes" value={JSON.stringify(fixes)} />
            <SubmitButton disabled={!changed} pendingText={t("One moment…", "Un instant…")}>
              {t("Make it again", "Refaire le clip")}
            </SubmitButton>
            {changed && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setOpening(clip.cut.ranges.slice(0, clip.cut.opening));
                  setBody(clip.cut.ranges.slice(clip.cut.opening));
                  setFixes(clip.fixes);
                }}
              >
                <RotateCcw size={16} aria-hidden /> {t("As it was", "Comme avant")}
              </Button>
            )}
          </ActionForm>
        ) : writing !== null ? (
          <div className="flex w-full items-center gap-3">
            <Input
              autoFocus
              value={writing}
              maxLength={60}
              aria-label={t("The word as it should read", "Le mot tel qu'il doit s'écrire")}
              className="h-12 rounded-[16px]! text-[17px]!"
              onChange={(e) => setWriting(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setWriting(null);
                if (e.key === "Enter") {
                  e.preventDefault();
                  fix(at, writing);
                }
              }}
            />
            <Button type="button" variant="primary" onClick={() => fix(at, writing)}>
              {t("OK", "OK")}
            </Button>
          </div>
        ) : (
          <>
            {inside || reaches ? (
              <>
                {(inside || at < body[0][0]) && (
                  <button type="button" className="crm-chip" onClick={() => set(inside ? startAt(body, at) : reach(body, at))}>
                    <ArrowRightToLine size={17} aria-hidden /> {t("Start here", "Commencer ici")}
                  </button>
                )}
                {(inside || at > body.at(-1)![1]) && (
                  <button type="button" className="crm-chip" onClick={() => set(inside ? endAt(body, at) : reach(body, at))}>
                    <ArrowLeftToLine size={17} aria-hidden /> {t("Stop here", "Arrêter ici")}
                  </button>
                )}
              </>
            ) : null}
            {inside ? (
              <button type="button" className="crm-chip" onClick={() => set(without(body, ...sentence))}>
                <Minus size={17} aria-hidden /> {t("Cut this sentence", "Couper cette phrase")}
              </button>
            ) : (
              <button type="button" className="crm-chip" onClick={() => set(withWords(body, ...sentence))}>
                <Plus size={17} aria-hidden /> {t("Add this sentence", "Ajouter cette phrase")}
              </button>
            )}
            {inside && (
              <button type="button" className="crm-chip" onClick={() => setWriting(say(at, clip.words[at]?.text ?? ""))}>
                <PencilLine size={17} aria-hidden /> {t("Correct the word", "Corriger le mot")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );

  function fix(i: number, text: string) {
    const said = clip.words[i]?.text ?? "";
    setFixes((f) => {
      const next = { ...f };
      if (!text.trim() || text.trim() === said) delete next[i];
      else next[i] = text.trim();
      return next;
    });
    setAt(null);
    setWriting(null);
  }
}
