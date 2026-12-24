"use client";

import { useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { useT } from "@/components/i18n";

// The client service explained in a minute, for the person who makes the calls (in French, made
// from the app's own screens with made-up clients). A small button on the Service app, a wider
// one on their desktop; the video opens over everything and loads only then.
const VIDEO = "/guide/service-client.mp4";
const POSTER = "/guide/service-client.jpg";

export function GuideVideo({ wide }: { wide?: boolean }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => {
    setOpen(true);
    box.current?.showModal();
  };
  const label = t("How it works, in French", "Comment ça marche");
  return (
    <>
      {wide ? (
        <button type="button" onClick={show} className="group flex w-full items-center gap-4 rounded-[20px] p-2.5 text-left transition-colors hover:bg-white/[0.05]">
          <span className="relative block aspect-video w-[150px] shrink-0 overflow-hidden rounded-[14px] shadow-[0_0_0_1px_rgba(255,255,255,0.12)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={POSTER} alt="" className="h-full w-full object-cover" loading="lazy" />
            <span aria-hidden className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-transform group-hover:scale-105">
                <Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" />
              </span>
            </span>
          </span>
          <span className="min-w-0">
            <span className="block text-[17px] font-semibold tracking-[-0.015em] text-ink">{label}</span>
            <span className="mt-0.5 block text-[14.5px] text-ink-2">{t("One minute", "Une minute")}</span>
          </span>
        </button>
      ) : (
        <button type="button" onClick={show} aria-label={label} title={label} className="guide-play">
          <Play size={17} fill="currentColor" strokeWidth={0} className="ml-0.5" aria-hidden />
        </button>
      )}
      <dialog ref={box} className="guide-box" aria-label={label} onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current?.close()}>
        {open && (
          <video src={VIDEO} poster={POSTER} controls autoPlay playsInline onEnded={() => box.current?.close()} />
        )}
        <button type="button" onClick={() => box.current?.close()} aria-label={t("Close", "Fermer")} className="guide-close">
          <X size={20} aria-hidden />
        </button>
      </dialog>
    </>
  );
}
