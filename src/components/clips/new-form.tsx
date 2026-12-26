"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Film, FolderOpen, Infinity as Endless, Hash, LoaderCircle, Minus, Plus } from "lucide-react";
import { lookAtFootage, startClips } from "@/app/actions/clips";
import { PageFace } from "@/components/analytics/page-face";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Switch } from "@/components/switch";
import { ChoiceTile } from "@/components/trials/plan-form";
import { Button, Input, Textarea, buttonClass, cx } from "@/components/ui";
import type { ShotVideo } from "@/lib/clips/data";
import { LOOKS } from "@/lib/clips/looks";
import { COUNT_MAX, LENGTHS, onlineVideo, type ClipSettings, type Length } from "@/lib/clips/settings";
import { FRAMING_NAME, LENGTH_NAME } from "@/lib/clips/words";

// New clips, one question per page: for whom, from which footage, how many, in what look, and
// anything the engine should know.

const BIG = "h-14 rounded-[18px]! px-5! text-[18px]!";

export function NewClipsForm({ clients, videos, first, drive, videoId }: { clients: { id: string; name: string; face: string | null }[]; videos: ShotVideo[]; first: string | null; drive: string | null; videoId: string | null }) {
  const t = useT();
  const [page, setPage] = useState(first ? 1 : 0);
  const [whom, setWhom] = useState(first ?? "");
  const [link, setLink] = useState("");
  const [video, setVideo] = useState(videoId ?? "");
  const [rights, setRights] = useState(false);
  const [seen, setSeen] = useState<{ count: number; name: string; title: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [length, setLength] = useState<Length>("auto");
  const [look, setLook] = useState("auto");
  const [titles, setTitles] = useState(true);
  const [versions, setVersions] = useState(1);
  const [framing, setFraming] = useState<ClipSettings["framing"]>("auto");
  const [paid, setPaid] = useState(false);
  const top = useRef<HTMLElement>(null);
  const turn = (to: number) => {
    setPage(to);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  };
  const pages = [
    t("Who are the clips for?", "Pour qui sont les clips ?"),
    t("Where is the long video?", "Où est la longue vidéo ?"),
    t("How many clips?", "Combien de clips ?"),
    t("Which look?", "Quel style ?"),
    t("Anything to know?", "Quelque chose à savoir ?"),
  ];
  const online = !video && !!onlineVideo(link);
  const theirs = videos.filter((v) => (whom === "studio" ? !v.clientId : v.clientId === whom));
  const go = page === 0 ? !!whom : page === 1 ? !!(video || link.trim()) && (!online || rights) && !looking : true;

  // The link is opened before anything else is asked: a folder that isn't shared is said here.
  const next = async () => {
    if (page !== 1) return turn(page + 1);
    setLooking(true);
    setWrong(null);
    const data = new FormData();
    if (video) data.set("videoId", video);
    else data.set("link", link);
    const said = await lookAtFootage({}, data).catch(() => ({ ok: false, error: t("No answer. Try again.", "Pas de réponse. Réessayez."), data: undefined }));
    setLooking(false);
    if (!said.ok) return setWrong(said.error ?? null);
    setSeen({ count: Number(said.data?.count ?? 1), name: said.data?.name ?? "", title: said.data?.title ?? "" });
    turn(2);
  };

  return (
    <section ref={top} className="lg mx-auto w-full max-w-[940px] scroll-mt-32 rounded-[34px] p-5 @min-[46rem]:p-9">
      <div aria-hidden className="mb-6 flex gap-2">
        {pages.map((_, i) => (
          <span key={i} className={cx("h-1.5 w-12 rounded-full transition-colors", i <= page ? "bg-accent" : "bg-white/[0.12]")} />
        ))}
      </div>
      <h2 className="prod-title is-wide text-ink">{pages[page]}</h2>

      <ActionForm action={startClips} className="mt-7 flex flex-col [&>p]:mt-5 [&>p]:text-[16px]">
        <input type="hidden" name="clientId" value={whom} />
        {video ? <input type="hidden" name="videoId" value={video} /> : <input type="hidden" name="link" value={link} />}
        <input type="hidden" name="rights" value={rights ? "yes" : "no"} />
        <input type="hidden" name="count" value={count ?? ""} />
        <input type="hidden" name="length" value={length} />
        <input type="hidden" name="look" value={look} />
        <input type="hidden" name="titles" value={titles ? "yes" : "no"} />
        <input type="hidden" name="versions" value={versions} />
        <input type="hidden" name="framing" value={framing} />
        <input type="hidden" name="label" value={paid ? "auto" : ""} />

        <div hidden={page !== 0}>
          <ul className="clip-faces">
            <Face on={whom === "studio"} onPick={() => setWhom("studio")} name={t("The studio", "Le studio")} src={null} />
            {clients.map((c) => (
              <Face
                key={c.id}
                on={whom === c.id}
                onPick={() => {
                  setWhom(c.id);
                  setVideo("");
                }}
                name={c.name}
                src={c.face}
              />
            ))}
          </ul>
        </div>

        <div hidden={page !== 1} className="flex flex-col gap-7">
          <div>
            <label htmlFor="clip-link" className="text-[17px] font-semibold text-ink">
              {t("Paste its link", "Collez son lien")}
            </label>
            <Input
              id="clip-link"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://drive.google.com/…"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setVideo("");
                setWrong(null);
              }}
              className={cx(BIG, "mt-2.5")}
            />
            <p className="mt-2.5 text-[16px] text-muted">{t("A video or a folder in Google Drive, or a video on YouTube or Vimeo.", "Une vidéo ou un dossier Google Drive, ou une vidéo sur YouTube ou Vimeo.")}</p>
            {drive && link.includes("google.com") && (
              <p className="mt-1.5 text-[16px] text-muted">
                {t("Shared with", "Partagé avec")} <span className="font-medium break-all text-ink-2 select-all">{drive}</span>
              </p>
            )}
            {online && (
              <button type="button" role="checkbox" aria-checked={rights} onClick={() => setRights(!rights)} className={cx("trial-tile lg-row mt-5", rights && "is-on")}>
                <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]", rights ? "bg-accent text-accent-ink" : "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.3)]")}>
                  {rights && <Check size={19} strokeWidth={2.8} />}
                </span>
                <span className="text-[17px] text-ink">{t("This video is ours, or we have permission to cut it.", "Cette vidéo est à nous, ou nous avons la permission de la découper.")}</span>
              </button>
            )}
          </div>
          {theirs.length > 0 && (
            <div>
              <h3 className="mb-3 text-[17px] font-semibold text-ink">{t("Or footage already here", "Ou des images déjà ici")}</h3>
              <ul className="grid gap-3">
                {theirs.slice(0, 8).map((v) => (
                  <li key={v.id}>
                    <ChoiceTile
                      on={video === v.id}
                      onPick={() => {
                        setVideo(video === v.id ? "" : v.id);
                        setWrong(null);
                      }}
                      icon={<Film size={24} />}
                      title={v.title}
                      line={v.files === 1 ? t("1 file", "1 fichier") : t(`${v.files} files`, `${v.files} fichiers`)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {wrong && (
            <p role="alert" className="text-[17px] text-danger">
              {wrong}
            </p>
          )}
        </div>

        <div hidden={page !== 2} className="flex flex-col gap-7">
          {seen && (
            <p className="flex items-center gap-2.5 text-[17px] text-ink-2">
              <FolderOpen size={20} aria-hidden className="shrink-0 text-accent" />
              <span className="truncate">{seen.count > 1 ? t(`${seen.count} videos found`, `${seen.count} vidéos trouvées`) : seen.name || t("Video found", "Vidéo trouvée")}</span>
            </p>
          )}
          <div className="grid gap-3.5">
            <ChoiceTile on={count === null} onPick={() => setCount(null)} icon={<Endless size={26} />} title={t("Every good one", "Tous les bons")} line={t("About 10 for an hour of talk", "Une dizaine pour une heure de discussion")} />
            <ChoiceTile on={count !== null} onPick={() => setCount(count ?? 10)} icon={<Hash size={24} />} title={t("A number", "Un nombre")} line={t("The best ones, up to that many", "Les meilleurs, jusqu'à ce nombre")} />
            {count !== null && (
              <div className="flex items-center gap-4 pl-1">
                <button type="button" className="crm-round" aria-label={t("One less", "Un de moins")} disabled={count <= 1} onClick={() => setCount(Math.max(1, count - 1))}>
                  <Minus size={20} aria-hidden />
                </button>
                <output className="min-w-[64px] text-center text-[44px] font-bold tracking-[-0.04em] text-ink tabular-nums">{count}</output>
                <button type="button" className="crm-round" aria-label={t("One more", "Un de plus")} disabled={count >= COUNT_MAX} onClick={() => setCount(Math.min(COUNT_MAX, count + 1))}>
                  <Plus size={22} aria-hidden />
                </button>
              </div>
            )}
          </div>
          <Chips title={t("How long?", "Quelle durée ?")} line={t(LENGTH_NAME[length].line)}>
            {LENGTHS.map((x) => (
              <Chip key={x} on={length === x} onPick={() => setLength(x)}>
                {t(LENGTH_NAME[x].name)}
              </Chip>
            ))}
          </Chips>
        </div>

        <div hidden={page !== 3}>
          <LookPicker value={look} onPick={setLook} studio={whom === "studio"} />
        </div>

        <div hidden={page !== 4} className="flex flex-col gap-7">
          <Textarea
            name="notes"
            rows={4}
            maxLength={2000}
            aria-label={pages[4]}
            placeholder={t("Names and how to write them, what to avoid, the subject you want most… (optional)", "Les noms et leur orthographe, ce qu'il faut éviter, le sujet que vous voulez surtout… (facultatif)")}
            className="rounded-[20px]! p-4! text-[17px]! leading-relaxed!"
          />
          <div className="lg-row divide-y divide-white/10 rounded-[24px]">
            <Row label={t("A title on each clip", "Un titre sur chaque clip")} line={t("For the first 3 seconds", "Pendant les 3 premières secondes")}>
              <Big>
                <Switch checked={titles} onChange={setTitles} label={t("A title on each clip", "Un titre sur chaque clip")} />
              </Big>
            </Row>
            <Row label={t("Paid by a brand", "Payé par une marque")} line={t("Written on the clip, as the rules ask", "C'est écrit sur le clip, comme la loi le demande")}>
              <Big>
                <Switch checked={paid} onChange={setPaid} label={t("Paid by a brand", "Payé par une marque")} />
              </Big>
            </Row>
          </div>
          <Chips title={t("Starts per clip", "Débuts par clip")} line={versions === 1 ? t("One clip per idea", "Un clip par idée") : t("The same idea with another opening, to compare", "La même idée avec un autre début, pour comparer")}>
            {[1, 2, 3].map((n) => (
              <Chip key={n} on={versions === n} onPick={() => setVersions(n)}>
                {n}
              </Chip>
            ))}
          </Chips>
          <Chips title={t("Framing", "Cadrage")} line={t(FRAMING_NAME[framing].line)}>
            {(["auto", "speaker", "split", "window"] as const).map((x) => (
              <Chip key={x} on={framing === x} onPick={() => setFraming(x)}>
                {t(FRAMING_NAME[x].name)}
              </Chip>
            ))}
          </Chips>
        </div>

        <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
          {page > 0 ? (
            <Button type="button" variant="ghost" onClick={() => turn(page - 1)}>
              <ArrowLeft size={18} aria-hidden /> {t("Back", "Retour")}
            </Button>
          ) : (
            <span />
          )}
          {/* Two buttons with their own keys: pressing Continue must not land on the one that sends. */}
          {page < 4 ? (
            <button key="next" type="button" disabled={!go} className={cx(buttonClass("primary"), "prod-cta")} onClick={next}>
              {looking ? (
                <>
                  <LoaderCircle size={19} className="animate-spin" aria-hidden /> {t("Opening it…", "Ouverture…")}
                </>
              ) : (
                <>
                  {t("Continue", "Continuer")} <ArrowRight size={19} aria-hidden />
                </>
              )}
            </button>
          ) : (
            <SubmitButton key="send" className="prod-cta" pendingText={t("One moment…", "Un instant…")}>
              {t("Make the clips", "Faire les clips")}
            </SubmitButton>
          )}
        </div>
      </ActionForm>
    </section>
  );
}

function Face({ on, onPick, name, src }: { on: boolean; onPick: () => void; name: string; src: string | null }) {
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onPick} className={cx("clip-face", on && "is-on")}>
        <PageFace src={src} name={name} size={72} />
        <span className="line-clamp-2 text-[15.5px] leading-tight font-medium text-ink">{name}</span>
      </button>
    </li>
  );
}

export function LookPicker({ value, onPick, studio }: { value: string; onPick: (id: string) => void; studio?: boolean }) {
  const t = useT();
  return (
    <ul className="clip-looks">
      {LOOKS.map((x) => (
        <li key={x.id}>
          <button type="button" aria-pressed={value === x.id} onClick={() => onPick(x.id)} className={cx("clip-look", value === x.id && "is-on")}>
            <span className="clip-look-face">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/clips/${x.id}-${t.lang}.webp`} alt="" width={405} height={720} className="h-full w-full object-cover" />
            </span>
            <span className="mt-3 block text-[17px] font-semibold text-ink">{x.id === "auto" && studio ? t("The studio's", "Celui du studio") : t(x.name)}</span>
            <span className="block text-[15px] leading-snug text-muted">{t(x.line)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Chips({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-[17px] font-semibold text-ink">{title}</legend>
      <div className="flex flex-wrap gap-2.5">{children}</div>
      {line && <p className="mt-2.5 text-[16px] text-muted">{line}</p>}
    </fieldset>
  );
}
export function Chip({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cx("crm-chip", on && "is-on")}>
      {children}
    </button>
  );
}
function Row({ label, line, children }: { label: string; line: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-5 p-5">
      <span className="min-w-0">
        <span className="block text-[18px] font-semibold text-ink">{label}</span>
        <span className="block text-[16px] text-muted">{line}</span>
      </span>
      {children}
    </div>
  );
}
const Big = ({ children }: { children: ReactNode }) => <span className="flex shrink-0 origin-right scale-[1.35]">{children}</span>;
