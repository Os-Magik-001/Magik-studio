"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy as CopyIcon, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui";
import { useLang, useT } from "@/components/i18n";

// The pieces of a set-up guide (Analytics: Meta and Google; CRM: the phone): numbered steps,
// one line each, that open the right screen at the provider, name what to press there as it is
// written there, and take what has to be pasted.

// Opens a screen at the provider. `off`: not yet, and why.
export function Open({ href, children, off }: { href: string; children: ReactNode; off?: string | false }) {
  if (off) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 text-[13px] font-medium text-muted" title={off}>
        {children} <ExternalLink size={13} aria-hidden />
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.15]">
      {children} <ExternalLink size={13} aria-hidden />
    </a>
  );
}

export function Step({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-[13px] font-semibold text-ink">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pb-1">
        <p className="text-[14.5px] leading-snug font-medium text-ink">{title}</p>
        {children}
      </div>
    </li>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <p className="text-[13px] leading-relaxed text-muted">{children}</p>;

// A button or a screen at the provider, as it is written there. `fr`: its name when the provider
// shows it in French, added in brackets for someone reading the guide in French.
export const Click = ({ children, fr }: { children: ReactNode; fr?: string }) => {
  const lang = useLang();
  return (
    <span className="rounded-[6px] bg-white/[0.09] box-decoration-clone px-1.5 py-0.5 text-[12.5px] font-medium text-ink">
      {children}
      {fr && lang === "fr" ? ` (${fr})` : null}
    </span>
  );
};

export function Field({ name, label, value, onChange, secret, placeholder }: { name: string; label: string; value?: string; onChange?: (v: string) => void; secret?: boolean; placeholder?: string }) {
  return (
    <label className="flex max-w-[420px] flex-col gap-1.5">
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <Input name={name} type={secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={placeholder} className="font-mono text-[13px]" {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : {})} />
    </label>
  );
}

// A value to paste at the provider (an address, a name), with a button that copies it.
export function Copy({ label, value }: { label: string; value: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex max-w-[560px] flex-col gap-1.5">
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <div className="flex items-center gap-2 rounded-[10px] bg-white/[0.06] py-1.5 pr-1.5 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">{value}</code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-white/[0.1] px-3 text-[12.5px] font-medium text-ink hover:bg-white/[0.16]"
        >
          {copied ? <Check size={13} aria-hidden /> : <CopyIcon size={13} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
        </button>
      </div>
    </div>
  );
}
