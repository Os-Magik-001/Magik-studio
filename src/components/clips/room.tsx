"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Copy, Download, LoaderCircle, TriangleAlert } from "lucide-react";
import { changeClip, savePost, wantClip } from "@/app/actions/clips";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Cover, useKept } from "@/components/trials/kit";
import { Button, Input, Textarea, buttonClass, cx } from "@/components/ui";
import type { ClipPage } from "@/lib/clips/data";
import { FRAMINGS } from "@/lib/clips/settings";
import { problemOf } from "@/lib/clips/problems";
import { FRAMING_NAME, clockOf, noteWords } from "@/lib/clips/words";
import { BigJudge, RetryButton } from "./kit";
import { Chip, Chips, LookPicker } from "./new-form";
import { WordsEditor } from "./words-editor";

const BIG = "h-14 rounded-[18px]! px-5! text-[18px]!";
type Panel = "words" | "title" | "post" | "look";

// One clip: watch it, keep it or not, and change anything about it.
export function ClipRoom({ clip }: { clip: ClipPage }) {
  const t = useT();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [film, renew] = useKept(clip.preview);
  const working = clip.state === "queued" || clip.state === "making";
  const here = (id: string) => `/clips/${clip.projectId}/${id}`;
  const panels: [Panel, string][] = [
    ["words", t("Words", "Paroles")],
    ["title", t("Title", "Titre")],
    ["post", t("Post text", "Texte du post")],
    ["look", t("Look", "Style")],
  ];
  const arrow = (id: string | null, label: string, icon: React.ReactNode) =>
    id ? (
      <Link href={here(id)} aria-label={label} title={label} className="crm-round">
        {icon}
      </Link>
    ) : (
      <span aria-hidden className="crm-round pointer-events-none opacity-30">
        {icon}
      </span>
    );

  return (
    <div className="clip-room">
      <div className="clip-stage">
        <div className="trial-phone w-full">
          {film ? (
            <video key={film.split("?")[0]} src={film} onError={renew} poster={clip.poster ?? undefined} controls playsInline preload="metadata" className={cx("absolute inset-0 h-full w-full bg-black object-contain", working && "opacity-40")} />
          ) : (
            <Cover cover={clip.poster} video={null} className="absolute! inset-0 h-full w-full rounded-none!" />
          )}
          {working && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35 text-white">
              <LoaderCircle size={34} className="animate-spin" aria-hidden />
              <span className="text-[17px] font-semibold">{clip.state === "making" ? t("Being cut", "Au montage") : t("In line", "En attente")}</span>
            </span>
          )}
        </div>
        <div className="mt-5 flex items-center justify-center gap-5">
          {arrow(clip.before, t("The one before", "Le précédent"), <ChevronLeft size={23} aria-hidden />)}
          <span className="text-[17px] font-medium text-ink-2 tabular-nums">
            {clip.place.at} / {clip.place.of}
          </span>
          {arrow(clip.after, t("The one after", "Le suivant"), <ChevronRight size={23} aria-hidden />)}
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-2 text-[17px] text-muted tabular-nums">
          {clip.seconds !== null && clockOf(clip.seconds)}
          {clip.version > 1 && ` · ${t(`Start ${clip.version}`, `Début ${clip.version}`)}`}
        </p>
        <h2 className="prod-title is-wide text-ink">{clip.title ?? t("No title", "Sans titre")}</h2>
        {clip.why && <p className="mt-3 max-w-[52ch] text-[19px] leading-snug text-ink-2">{clip.why}</p>}
        {clip.notes.map((n) => {
          const words = noteWords(n, t);
          return (
            words && (
              <p key={n} className="mt-3 flex items-center gap-2 text-[16px] text-warning">
                <TriangleAlert size={17} aria-hidden className="shrink-0" /> {words}
              </p>
            )
          );
        })}

        {clip.cut.check && (
          <p className="mt-3 flex max-w-[52ch] items-start gap-2 text-[16px] text-warning">
            <TriangleAlert size={17} aria-hidden className="mt-1 shrink-0" /> {t("To check:", "À vérifier :")} {clip.cut.check}
          </p>
        )}

        <div className="mt-7 max-w-[520px]">
          {clip.state === "failed" ? (
            <>
              <p className="mb-4 text-[17px] text-danger">{t(problemOf(clip.error))}</p>
              <RetryButton kind="clip" id={clip.id} />
            </>
          ) : (
            <BigJudge id={clip.id} decision={clip.decision} next={clip.next ? here(clip.next) : null} />
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {clip.download ? (
            <a href={clip.download} className={buttonClass("ghost")}>
              <Download size={18} aria-hidden /> {t("Download", "Télécharger")}
            </a>
          ) : clip.wanted && clip.state === "ready" ? (
            <span className="flex h-10 items-center gap-2 px-1 text-[16px] text-muted">
              <LoaderCircle size={16} className="animate-spin" aria-hidden /> {t("Full quality on its way", "Pleine qualité en route")}
            </span>
          ) : (
            clip.state === "ready" && (
              <ActionForm action={wantClip}>
                <input type="hidden" name="clipId" value={clip.id} />
                <SubmitButton variant="ghost" pendingText={t("One moment…", "Un instant…")}>
                  <Download size={18} aria-hidden /> {t("Get the full file", "Obtenir le fichier complet")}
                </SubmitButton>
              </ActionForm>
            )
          )}
          {clip.videoId && (
            <Link href={`/videos/${clip.videoId}`} className={buttonClass("ghost")}>
              {t("Open in production", "Ouvrir en production")}
            </Link>
          )}
        </div>

        <h3 className="mt-9 mb-3 text-[20px] font-semibold tracking-[-0.02em] text-ink">{t("Change", "Modifier")}</h3>
        <div role="group" className="flex flex-wrap gap-2.5">
          {panels.map(([id, name]) => (
            <button key={id} type="button" aria-expanded={panel === id} className={cx("crm-chip", panel === id && "is-on")} onClick={() => setPanel(panel === id ? null : id)}>
              {name}
            </button>
          ))}
        </div>
        {panel && (
          <div className="lg mt-5 rounded-[30px] p-5 @min-[46rem]:p-7">
            {clip.state === "making" && panel !== "post" ? (
              <p className="text-[17px] text-muted">{t("It's being cut. One moment.", "Il est au montage. Un instant.")}</p>
            ) : panel === "words" ? (
              <WordsEditor key={JSON.stringify([clip.cut.ranges, clip.fixes])} clip={clip} />
            ) : panel === "title" ? (
              <TitleForm key={clip.title} clip={clip} />
            ) : panel === "post" ? (
              <PostForm clip={clip} />
            ) : (
              <LookForm key={`${clip.cut.look}${clip.cut.framing}${clip.cut.colour}`} clip={clip} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const FORM = "flex flex-col gap-5 [&>p]:mt-0! [&>p]:text-[16px]";

function TitleForm({ clip }: { clip: ClipPage }) {
  const t = useT();
  const [title, setTitle] = useState(clip.title ?? "");
  const words = title.trim().split(/\s+/).filter(Boolean).length;
  return (
    <ActionForm action={changeClip} className={FORM}>
      <input type="hidden" name="clipId" value={clip.id} />
      <div>
        <Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label={t("Title", "Titre")} className={BIG} />
        <p className={cx("mt-2.5 text-[16px]", words > 9 ? "text-warning" : "text-muted")}>{words > 9 ? t("Shorter reads better: 3 to 9 words.", "Plus court se lit mieux : 3 à 9 mots.") : t("Shown for the first 3 seconds. Empty: no title.", "Affiché les 3 premières secondes. Vide : pas de titre.")}</p>
      </div>
      <div>
        <SubmitButton disabled={title.trim() === (clip.title ?? "")} pendingText={t("One moment…", "Un instant…")}>
          {t("Make it again", "Refaire le clip")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

function PostForm({ clip }: { clip: ClipPage }) {
  const t = useT();
  const [post, setPost] = useState(clip.post);
  const [tags, setTags] = useState(clip.hashtags.map((h) => `#${h}`).join(" "));
  const [copied, setCopied] = useState(false);
  return (
    <ActionForm action={savePost} className={FORM}>
      <input type="hidden" name="clipId" value={clip.id} />
      <Textarea name="post" rows={5} value={post} onChange={(e) => setPost(e.target.value)} aria-label={t("Post text", "Texte du post")} className="rounded-[20px]! p-4! text-[17px]! leading-relaxed!" />
      <Input name="hashtags" value={tags} onChange={(e) => setTags(e.target.value)} aria-label={t("Hashtags", "Mots-clics")} placeholder="#" className={BIG} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{t("Save", "Enregistrer")}</SubmitButton>
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            navigator.clipboard.writeText(`${post}${tags ? `\n\n${tags}` : ""}`).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            })
          }
        >
          <Copy size={17} aria-hidden /> {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
        </Button>
      </div>
    </ActionForm>
  );
}

function LookForm({ clip }: { clip: ClipPage }) {
  const t = useT();
  const now = { look: clip.cut.look ?? clip.settings.look, framing: clip.cut.framing ?? clip.settings.framing, colour: clip.cut.colour ?? "right" };
  const [look, setLook] = useState(now.look);
  const [framing, setFraming] = useState(now.framing);
  const [colour, setColour] = useState<string>(now.colour);
  // Nothing was corrected: there's nothing to choose.
  const corrected = clip.notes.includes("colour") || now.colour === "filmed";
  return (
    <ActionForm action={changeClip} className={FORM}>
      <input type="hidden" name="clipId" value={clip.id} />
      <input type="hidden" name="look" value={look} />
      <input type="hidden" name="framing" value={framing} />
      <input type="hidden" name="colour" value={colour} />
      <LookPicker value={look} onPick={setLook} studio={!clip.clientId} />
      <Chips title={t("Framing", "Cadrage")} line={t(FRAMING_NAME[framing].line)}>
        {FRAMINGS.map((x) => (
          <Chip key={x} on={framing === x} onPick={() => setFraming(x)}>
            {t(FRAMING_NAME[x].name)}
          </Chip>
        ))}
      </Chips>
      {corrected && (
        <Chips title={t("Colours", "Couleurs")} line={t("The footage was a little dark or dull.", "Les images étaient un peu sombres ou ternes.")}>
          <Chip on={colour !== "filmed"} onPick={() => setColour("right")}>
            {t("Corrected", "Corrigées")}
          </Chip>
          <Chip on={colour === "filmed"} onPick={() => setColour("filmed")}>
            {t("As filmed", "Comme filmées")}
          </Chip>
        </Chips>
      )}
      <div>
        <SubmitButton disabled={look === now.look && framing === now.framing && colour === now.colour} pendingText={t("One moment…", "Un instant…")}>
          {t("Make it again", "Refaire le clip")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
