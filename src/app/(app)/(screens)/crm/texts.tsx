"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Paperclip, Send } from "lucide-react";
import { Button, Textarea, cx } from "@/components/ui";
import { useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { formatDate } from "@/lib/dates";
import type { ScriptFacts, Tongue } from "@/lib/crm/script";
import { TEXT_MAX, textParts, textProblem, textTemplates, tidyText } from "@/lib/crm/texts";
import type { TextLine } from "@/lib/phone/texts";
import { conversation, readTexts, sendText } from "@/app/actions/texts";

// A contact's texts, like a phone's messages app: the conversation, ready-made texts to start
// from, and the box to write in. New replies show up on their own while the page is open.

// Why texting can't start, when it can't.
export type TextBlock = "no_line" | "trial" | "no_number" | "bad_number" | null;

const EVERY_MS = 10_000;

// A meeting's time the way a text says it, in the seller's own clock: "mardi 22 décembre à 14 h 30".
const spoken = (tongue: Tongue) => (iso: string) => new Date(iso).toLocaleString(tongue === "fr" ? "fr-CA" : "en-CA", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

export function TextThread({
  leadId,
  initial,
  stopped: wasStopped,
  block,
  manager,
  me,
  people,
  facts,
  tongue: first,
  link,
}: {
  leadId: string;
  initial: TextLine[];
  stopped: boolean;
  block: TextBlock;
  manager: boolean;
  me: string;
  people: { id: string; name: string }[];
  facts: ScriptFacts | null;
  tongue: Tongue;
  link: string | null;
}) {
  const t = useT();
  const ready = useHydrated();
  const [lines, setLines] = useState(initial);
  const [stopped, setStopped] = useState(wasStopped);
  const [draft, setDraft] = useState("");
  const [tongue, setTongue] = useState<Tongue>(first);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const reload = useCallback(async () => {
    const fresh = await conversation(leadId).catch(() => null);
    if (!fresh) return;
    setLines(fresh.lines);
    setStopped(fresh.stopped);
  }, [leadId]);

  // New replies and how sent texts went, every few seconds while the page is in view.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (!stop && document.visibilityState === "visible") await reload();
      if (!stop) timer = setTimeout(beat, EVERY_MS);
    };
    timer = setTimeout(beat, EVERY_MS);
    const back = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", back);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [reload]);

  // Replies on screen are read.
  const unread = lines.some((l) => l.unread);
  useEffect(() => {
    if (!unread || document.visibilityState !== "visible") return;
    void readTexts(leadId).then(() => setLines((all) => all.map((l) => (l.unread ? { ...l, unread: false } : l))));
  }, [unread, leadId]);

  // The newest text in view.
  const last = lines.at(-1)?.id;
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  const send = () =>
    start(async () => {
      setError(null);
      const answer = await sendText(leadId, draft);
      if ("error" in answer) {
        setError(answer.error);
        await reload();
        return;
      }
      setDraft("");
      setLines((all) => [...all, answer.line]);
      box.current?.focus();
    });

  const who = (id: string | null) => (id === me ? t("You", "Vous") : (people.find((p) => p.id === id)?.name ?? t("Someone", "Quelqu'un")));
  const state = (l: TextLine) =>
    l.status === "failed" ? t("Not sent", "Non envoyé") : l.status === "delivered" ? t("Delivered", "Livré") : l.status === "sending" ? t("Sending…", "Envoi…") : t("Sent", "Envoyé");

  const body = tidyText(draft);
  const count = textParts(body);
  const templates = ready && facts ? textTemplates(facts, tongue, link, spoken(tongue)) : [];
  const closed = block !== null || stopped;

  return (
    <div className="flex flex-col">
      {lines.length > 0 ? (
        <div ref={list} role="log" aria-live="polite" aria-label={t("Texts", "Textos")} className="flex max-h-[380px] flex-col gap-2 overflow-y-auto px-4 pt-4 pb-2">
          {lines.map((l, i) => {
            const out = l.direction === "out";
            const day = ready ? formatDate(l.at, "date", true, t.lang) : "";
            const newDay = ready && (i === 0 || formatDate(lines[i - 1].at, "date", true, t.lang) !== day);
            return (
              <div key={l.id} className="flex flex-col">
                {newDay && <p className="my-1.5 text-center text-[13px] font-medium text-muted">{day}</p>}
                <div className={cx("flex max-w-[82%] flex-col", out ? "items-end self-end" : "items-start self-start")}>
                  <p
                    className={cx(
                      "rounded-[18px] px-3.5 py-2 text-[16px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]",
                      out ? (l.status === "failed" ? "bg-danger/15 text-ink shadow-[inset_0_0_0_1px_rgba(235,98,99,0.35)]" : "bg-accent text-accent-ink") : "bg-white/[0.09] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]",
                    )}
                  >
                    {l.body}
                    {l.media > 0 && (
                      <span className={cx("flex items-center gap-1.5 text-[14px]", l.body && "mt-1", out ? "text-accent-ink/80" : "text-muted")}>
                        <Paperclip size={12} aria-hidden /> {l.media > 1 ? t(`${l.media} files: open them in Twilio`, `${l.media} fichiers : ouvrez-les dans Twilio`) : t("A picture or a file: open it in Twilio", "Une photo ou un fichier : ouvrez-le dans Twilio")}
                      </span>
                    )}
                  </p>
                  <p className={cx("mt-0.5 px-1 text-[13px]", l.status === "failed" ? "text-danger" : "text-muted")}>
                    {ready && formatDate(l.at, "time", true, t.lang)}
                    {out && ` · ${state(l)}`}
                    {out && l.sellerId !== me && ` · ${l.byAgent ? t("Text agent", "Agent de textos") : who(l.sellerId)}`}
                    {out && l.fromCell && ` · ${t("from the cell", "depuis le cell")}`}
                  </p>
                  {out && l.status === "failed" && <p className="max-w-[300px] px-1 text-right text-[13px] leading-snug text-danger">{t(textProblem(l.error))}</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="px-5 pt-4 text-[15px] text-muted">{closed ? t("No texts yet.", "Aucun texto pour l'instant.") : t("No texts yet. Their replies show up here.", "Aucun texto pour l'instant. Ses réponses s'afficheront ici.")}</p>
      )}

      <div className="flex flex-col gap-3 p-4">
        {block === "no_line" ? (
          <p className="rounded-[14px] bg-white/[0.05] px-4 py-3 text-[15px] text-ink-2">
            {manager ? (
              <>
                {t("Set up the studio's phone to text from here.", "Configurez le téléphone du studio pour texter d'ici.")}{" "}
                <Link href="/crm/phone" className="font-medium text-accent">
                  {t("Set it up", "Configurer")}
                </Link>
              </>
            ) : (
              t("A studio manager sets up the phone first (CRM › More › Phone).", "Un gestionnaire du studio configure d'abord le téléphone (CRM › Plus › Téléphone).")
            )}
          </p>
        ) : block === "trial" ? (
          <p className="rounded-[14px] bg-warning-soft px-4 py-3 text-[15px] text-ink">{t(textProblem("21608"))}</p>
        ) : block === "no_number" ? (
          <p className="rounded-[14px] bg-white/[0.05] px-4 py-3 text-[15px] text-ink-2">{t("No phone number yet. Add one in their details to text them.", "Aucun numéro pour l'instant. Ajoutez-en un dans ses coordonnées pour lui texter.")}</p>
        ) : block === "bad_number" ? (
          <p className="rounded-[14px] bg-white/[0.05] px-4 py-3 text-[15px] text-ink-2">{t("Check their number. Outside Canada and the United States, it starts with + and the country code.", "Vérifiez son numéro. Hors du Canada et des États-Unis, il commence par + et l'indicatif du pays.")}</p>
        ) : stopped ? (
          <p className="rounded-[14px] bg-warning-soft px-4 py-3 text-[15px] text-ink">{t(textProblem("stopped"))}</p>
        ) : (
          <>
            {templates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {templates.map((x) => (
                  <button key={x.id} type="button" onClick={() => (setDraft(x.text), box.current?.focus())} className="h-10 rounded-full bg-white/[0.07] px-3 text-[14px] font-medium text-ink-2 hover:bg-white/[0.12] hover:text-ink">
                    {t(x.label)}
                  </button>
                ))}
                <div className="ml-auto inline-flex rounded-full bg-white/[0.07] p-[2px]" role="radiogroup" aria-label={t("Language of the ready-made texts", "Langue des textes prêts")}>
                  {(["en", "fr"] as const).map((code) => (
                    <button key={code} type="button" role="radio" aria-checked={tongue === code} onClick={() => setTongue(code)} className={cx("h-8 rounded-full px-2.5 text-[13px] font-semibold uppercase", tongue === code ? "bg-white/[0.18] text-ink" : "text-muted hover:text-ink")}>
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Textarea
              ref={box}
              rows={3}
              value={draft}
              maxLength={TEXT_MAX + 200}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && body && !pending) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t("Write a text…", "Écrivez un texto…")}
              aria-label={t("Text to send", "Texto à envoyer")}
            />
            {error && (
              <p role="alert" className="text-[15px] text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" disabled={pending || !body || body.length > TEXT_MAX} onClick={send}>
                <Send size={15} aria-hidden /> {pending ? t("Sending…", "Envoi…") : t("Send", "Envoyer")}
              </Button>
              {body && (
                <span className={cx("text-[14px] tabular-nums", body.length > TEXT_MAX ? "text-danger" : "text-muted")}>
                  {body.length}/{TEXT_MAX}
                  {count.parts > 1 && ` · ${t(`counts as ${count.parts} texts`, `compte pour ${count.parts} textos`)}`}
                </span>
              )}
              <span className="ml-auto hidden text-[13px] text-muted @min-[36rem]:inline">{t("⌘ Enter to send", "⌘ Entrée pour envoyer")}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
