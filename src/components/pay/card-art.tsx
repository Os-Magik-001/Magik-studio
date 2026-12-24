import { cx } from "@/components/ui";
import type { CardLook } from "@/lib/pay/shape";

// A bank card, drawn: the client's own (its brand, last four digits and date), or an empty one
// waiting to be filled. Tinted with the studio's accent colour.

function Mark({ brand }: { brand: string | null }) {
  if (brand === "mastercard") {
    return (
      <span className="flex" aria-hidden>
        <span className="h-[1.9em] w-[1.9em] rounded-full bg-[#eb001b]" />
        <span className="-ml-[0.75em] h-[1.9em] w-[1.9em] rounded-full bg-[#f79e1b] mix-blend-screen" />
      </span>
    );
  }
  const word = brand === "visa" ? "VISA" : brand === "amex" ? "AMEX" : brand === "discover" ? "DISCOVER" : brand === "interac" ? "Interac" : null;
  return word ? (
    <span aria-hidden className={cx("text-[1.45em] leading-none font-black tracking-[-0.02em] text-white", brand === "visa" && "italic")}>
      {word}
    </span>
  ) : null;
}

// Everything is measured in em, so the card keeps its proportions at any width.
export function CardArt({ card, name, className, width = 340 }: { card: CardLook | null; name: string; className?: string; width?: number }) {
  return (
    <div aria-hidden className={cx("pay-card relative isolate overflow-hidden select-none", !card && "pay-card-empty", className)} style={{ width, maxWidth: "100%", aspectRatio: "1.586", fontSize: `clamp(10px, ${width / 24}px, 5cqw)` }}>
      <div className="absolute inset-0 flex flex-col justify-between p-[1.5em]">
        <div className="flex items-start justify-between">
          <span className="pay-chip block h-[2em] w-[2.7em] rounded-[0.45em]" />
          <Mark brand={card?.brand ?? null} />
        </div>
        <p className="flex items-center gap-[0.9em] text-[1.35em] leading-none font-medium tracking-[0.1em] whitespace-nowrap text-white tabular-nums">
          <span className="opacity-60">••••</span>
          <span className="opacity-60">••••</span>
          <span className="opacity-60">••••</span>
          <span>{card?.last4 ?? <span className="opacity-60">••••</span>}</span>
        </p>
        <div className="flex items-end justify-between gap-[1em] text-[0.95em] leading-none font-medium text-white/85">
          <span className="min-w-0 truncate pb-[0.1em]">{name}</span>
          {card?.exp_month && card.exp_year && (
            <span className="tabular-nums">
              {String(card.exp_month).padStart(2, "0")}/{String(card.exp_year).slice(2)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
