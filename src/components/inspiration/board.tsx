"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ExternalLink, LoaderCircle, Play, Plus, Search, X } from "lucide-react";
import { Button, Input, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { localeOf } from "@/lib/i18n";
import { embedUrl, initials, profileUrl, type CreatorHit, type InspirationItem, type InspirationPlatform } from "@/lib/inspiration/links";
import { addCreator, addVideo, noteInspiration, removeInspiration, searchCreators } from "@/app/actions/inspiration";

// A client's inspiration: the creators they like (found by name, @handle or link) and the
// videos they love (an Instagram or TikTok link, played right here). Settings > Inspiration for
// the client, a card on the client's page for the team.

type Props = { clientId: string; items: InspirationItem[]; variant?: "settings" | "card" };

export function InspirationBoard({ clientId, items, variant = "settings" }: Props) {
  const t = useT();
  const creators = items.filter((i) => i.kind === "creator");
  const videos = items.filter((i) => i.kind === "video");
  return (
    <div className="flex flex-col gap-6">
      <Block variant={variant} title={t("Favorite creators", "Créateurs favoris")}>
        <CreatorSearch clientId={clientId} />
        {creators.length > 0 && (
          <ul className={cx("grid gap-2 p-3", variant === "card" ? "grid-cols-1 @min-[30rem]:grid-cols-2" : "grid-cols-1 @min-[34rem]:grid-cols-2")}>
            {creators.map((c) => (
              <CreatorCard key={c.id} clientId={clientId} item={c} team={variant === "card"} />
            ))}
          </ul>
        )}
      </Block>
      <Block variant={variant} title={t("Reference videos", "Vidéos de référence")}>
        <VideoAdd clientId={clientId} />
        {videos.length > 0 && <VideoGrid clientId={clientId} items={videos} team={variant === "card"} />}
      </Block>
    </div>
  );
}

function Block({ variant, title, children }: { variant: "settings" | "card"; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className={cx("mb-1.5 px-1 font-semibold", variant === "settings" ? "text-[13px] text-ink-2" : "text-[12px] tracking-wide text-muted uppercase")}>{title}</h2>
      <div className={cx("overflow-hidden rounded-[14px]", variant === "settings" ? "frost divide-y divide-white/[0.07]" : "divide-y divide-white/[0.06] bg-white/[0.03] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]")}>{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------- platform marks

export function PlatformMark({ platform, size = 14, className }: { platform: InspirationPlatform; size?: number; className?: string }) {
  if (platform === "instagram")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className={className}>
        <rect x="3" y="3" width="18" height="18" rx="5.5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden className={className}>
      <path d="M16.6 2h-3.4v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V8.9a6.4 6.4 0 1 0 5.4 6.3V8.6a8 8 0 0 0 4.6 1.5V6.7a4.6 4.6 0 0 1-4.6-4.7Z" />
    </svg>
  );
}

const platformName = (p: InspirationPlatform) => (p === "instagram" ? "Instagram" : "TikTok");

// A picture from the platform, or initials when there is none (their links expire).
function Face({ src, label, size }: { src: string | null; label: string; size: number }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the platform's own picture, short-lived
      <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-full object-cover shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]" style={{ width: size, height: size }} />
    );
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,rgb(var(--accent-rgb)/0.55),rgba(255,255,255,0.08))] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(label)}
    </span>
  );
}

// ---------------------------------------------------------------- creators

function CreatorSearch({ clientId }: { clientId: string }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CreatorHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [adding, startAdd] = useTransition();
  const asked = useRef(0);

  // Looked up as the person types, a moment after they stop.
  useEffect(() => {
    const q = query.trim();
    const ticket = ++asked.current;
    if (!q) return;
    const id = setTimeout(() => {
      startSearch(async () => {
        const r = await searchCreators(clientId, q);
        if (ticket !== asked.current) return;
        if (r.ok) {
          setHits(r.hits);
          setError(null);
        } else {
          setHits([]);
          setError(r.error);
        }
      });
    }, 450);
    return () => clearTimeout(id);
  }, [query, clientId]);

  const add = (hit: CreatorHit) =>
    startAdd(async () => {
      const r = await addCreator(clientId, hit.platform, hit.handle);
      if (r.ok) {
        asked.current++;
        setQuery("");
        setHits([]);
        setError(null);
      } else setError(r.error);
    });

  const shown = query.trim() ? hits : [];
  return (
    <div className="p-3">
      <label className="relative block">
        <span className="sr-only">{t("Find a creator", "Trouver un créateur")}</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setError(null);
            if (!e.target.value.trim()) setHits([]);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && shown[0] && !adding) {
              e.preventDefault();
              add(shown[0]);
            }
          }}
          placeholder={t("Name, @handle or profile link", "Nom, @compte ou lien du profil")}
          autoComplete="off"
          spellCheck={false}
          className="pr-10 pl-10"
        />
        {(searching || adding) && <LoaderCircle size={16} aria-hidden className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-muted" />}
      </label>
      {error && <p className="mt-2 px-1 text-[12.5px] text-danger">{error}</p>}
      {shown.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1" aria-label={t("Results", "Résultats")}>
          {shown.map((h) => (
            <li key={`${h.platform}:${h.handle}`} className="flex items-center gap-3 rounded-[12px] bg-white/[0.04] px-2.5 py-2">
              <Face src={h.picture} label={h.name ?? h.handle} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium text-ink">{h.name ?? `@${h.handle}`}</p>
                <p className="flex items-center gap-1.5 truncate text-[12px] text-muted">
                  <PlatformMark platform={h.platform} size={12} />
                  {h.name ? `@${h.handle}` : platformName(h.platform)}
                  {h.followers != null && <span>· {followers(h.followers, t.lang)}</span>}
                </p>
              </div>
              {!h.found && (
                <a href={profileUrl(h.platform, h.handle)} target="_blank" rel="noreferrer" title={t("Check the profile", "Voir le profil")} aria-label={t(`Check @${h.handle}`, `Voir @${h.handle}`)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-ink">
                  <ExternalLink size={15} aria-hidden />
                </a>
              )}
              <Button size="sm" variant="primary" disabled={adding} onClick={() => add(h)} aria-label={t(`Add @${h.handle}`, `Ajouter @${h.handle}`)}>
                <Plus size={14} aria-hidden /> {t("Add", "Ajouter")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function followers(n: number, lang: "en" | "fr") {
  const count = new Intl.NumberFormat(localeOf(lang), { notation: "compact", maximumFractionDigits: 1 }).format(n);
  return lang === "fr" ? `${count} abonnés` : `${count} followers`;
}

// The note is the client's own words; the team sees it as a note.
const notePlaceholder = (team: boolean | undefined) => (team ? ["Note", "Note"] : ["What you like", "Ce que vous aimez"]) as [string, string];

function CreatorCard({ clientId, item, team }: { clientId: string; item: InspirationItem; team?: boolean }) {
  const t = useT();
  const handle = item.handle ?? "";
  return (
    <li className="group flex items-start gap-3 rounded-[14px] bg-white/[0.04] p-2.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
      <a href={item.url} target="_blank" rel="noreferrer" className="shrink-0" aria-label={t(`Open @${handle}`, `Ouvrir @${handle}`)}>
        <Face src={item.picture} label={item.name ?? handle} size={44} />
      </a>
      <div className="min-w-0 flex-1">
        <a href={item.url} target="_blank" rel="noreferrer" className="block truncate text-[13.5px] font-medium text-ink hover:underline">
          {item.name ?? `@${handle}`}
        </a>
        <p className="flex items-center gap-1.5 truncate text-[12px] text-muted">
          <PlatformMark platform={item.platform} size={12} />
          {item.name ? `@${handle}` : platformName(item.platform)}
        </p>
        <NoteField clientId={clientId} item={item} placeholder={t(...notePlaceholder(team))} />
      </div>
      <RemoveButton clientId={clientId} item={item} label={t(`Remove @${handle}`, `Retirer @${handle}`)} />
    </li>
  );
}

// ---------------------------------------------------------------- videos

function VideoAdd({ clientId }: { clientId: string }) {
  const t = useT();
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      if (!link.trim()) return;
      const r = await addVideo(clientId, link);
      if (r.ok) {
        setLink("");
        setError(null);
      } else setError(r.error);
    });
  return (
    <form
      className="p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex gap-2">
        <Input
          type="url"
          inputMode="url"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setError(null);
          }}
          placeholder={t("Paste a TikTok or Instagram link", "Collez un lien TikTok ou Instagram")}
          aria-label={t("Video link", "Lien de la vidéo")}
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" variant="primary" disabled={pending || !link.trim()} className="shrink-0">
          {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Plus size={15} aria-hidden />} {t("Add", "Ajouter")}
        </Button>
      </div>
      {error && <p className="mt-2 px-1 text-[12.5px] text-danger">{error}</p>}
    </form>
  );
}

function VideoGrid({ clientId, items, team }: { clientId: string; items: InspirationItem[]; team?: boolean }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <ul className="grid grid-cols-2 gap-3 p-3 @min-[30rem]:grid-cols-3 @min-[44rem]:grid-cols-4">
      {items.map((v) =>
        playing === v.id ? <Player key={v.id} item={v} onClose={() => setPlaying(null)} /> : <VideoTile key={v.id} clientId={clientId} item={v} team={team} onPlay={() => setPlaying(v.id)} />,
      )}
    </ul>
  );
}

function VideoTile({ clientId, item, team, onPlay }: { clientId: string; item: InspirationItem; team?: boolean; onPlay: () => void }) {
  const t = useT();
  const [broken, setBroken] = useState(false);
  const who = item.handle ? `@${item.handle}` : platformName(item.platform);
  return (
    <li className="group relative min-w-0">
      <button
        type="button"
        onClick={onPlay}
        aria-label={t(`Play the video by ${who}`, `Lire la vidéo de ${who}`)}
        className={cx(
          "relative block aspect-[9/16] w-full overflow-hidden rounded-[14px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_6px_18px_rgba(0,0,0,0.28)]",
          item.platform === "instagram" ? "bg-[linear-gradient(160deg,#4f5bd5_0%,#962fbf_35%,#d62976_65%,#fa7e1e_100%)]" : "bg-[linear-gradient(160deg,#111_0%,#1d1d22_60%,#25f4ee33_80%,#fe2c5533_100%)]",
        )}
      >
        {item.thumbnail && !broken && (
          // eslint-disable-next-line @next/next/no-img-element -- the platform's own picture, short-lived
          <img src={item.thumbnail} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
        )}
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_55%,rgba(0,0,0,0.55))]" />
        <span aria-hidden className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md">
          <PlatformMark platform={item.platform} size={13} />
        </span>
        <span aria-hidden className="absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/25 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] backdrop-blur-md transition-transform group-hover:scale-110">
          <Play size={18} fill="currentColor" aria-hidden className="translate-x-[1px]" />
        </span>
        <span className="absolute inset-x-2 bottom-2 truncate text-left text-[12px] font-medium text-white drop-shadow">{who}</span>
      </button>
      <span className="absolute top-1.5 right-1.5">
        <RemoveButton clientId={clientId} item={item} label={t(`Remove the video by ${who}`, `Retirer la vidéo de ${who}`)} onMedia />
      </span>
      {item.title && <p className="mt-1.5 line-clamp-2 px-0.5 text-[12px] leading-snug text-ink-2">{item.title}</p>}
      <NoteField clientId={clientId} item={item} placeholder={t(...notePlaceholder(team))} />
    </li>
  );
}

// The platform's own player, opened in place (wide enough for it).
function Player({ item, onClose }: { item: InspirationItem; onClose: () => void }) {
  const t = useT();
  const src = embedUrl(item);
  // Opened below the row it was in: brought into view.
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <li ref={here} className="col-span-full flex scroll-mt-4 flex-col items-center gap-2 rounded-[16px] bg-black/30 p-3">
      <div className="flex w-full max-w-[360px] items-center justify-between gap-2">
        <a href={item.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 truncate text-[12.5px] text-ink-2 hover:text-ink">
          <PlatformMark platform={item.platform} size={13} />
          <span className="truncate">{item.handle ? `@${item.handle}` : platformName(item.platform)}</span>
          <ExternalLink size={12} aria-hidden />
        </a>
        <button type="button" onClick={onClose} aria-label={t("Close the video", "Fermer la vidéo")} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-ink hover:bg-white/20">
          <X size={16} aria-hidden />
        </button>
      </div>
      {src ? (
        <iframe
          src={src}
          title={t("Reference video", "Vidéo de référence")}
          className="h-[min(640px,80vh)] w-full max-w-[360px] rounded-[12px] border-0 bg-black"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
        />
      ) : (
        <a href={item.url} target="_blank" rel="noreferrer" className="text-[13px] text-accent">
          {t("Open the video", "Ouvrir la vidéo")}
        </a>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- shared

function RemoveButton({ clientId, item, label, onMedia }: { clientId: string; item: InspirationItem; label: string; onMedia?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={() => start(async () => void (await removeInspiration(clientId, item.id)))}
      className={cx(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-40 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100",
        onMedia ? "bg-black/40 text-white backdrop-blur-md hover:bg-black/60" : "text-muted hover:bg-white/10 hover:text-ink",
      )}
    >
      {pending ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <X size={15} aria-hidden />}
    </button>
  );
}

// A short note, saved when the field is left.
function NoteField({ clientId, item, placeholder }: { clientId: string; item: InspirationItem; placeholder: string }) {
  const t = useT();
  const [value, setValue] = useState(item.note ?? "");
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  const save = () => {
    const next = value.replace(/\s+/g, " ").trim();
    if (next === (item.note ?? "")) return;
    start(async () => setFailed(!(await noteInspiration(clientId, item.id, next)).ok));
  };
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      maxLength={300}
      placeholder={placeholder}
      aria-label={t(`Note on ${item.handle ? `@${item.handle}` : "this video"}`, `Note sur ${item.handle ? `@${item.handle}` : "cette vidéo"}`)}
      className={cx(
        "mt-1 w-full rounded-[8px] bg-transparent px-1 py-0.5 text-[12px] text-ink-2 placeholder:text-muted/60 focus:bg-white/[0.06] focus:outline-none",
        failed && "text-danger",
      )}
    />
  );
}
