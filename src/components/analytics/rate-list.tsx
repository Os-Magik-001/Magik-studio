import type { ReactNode } from "react";
import { Bookmark, Heart, MessageCircle, Repeat2, Send, TimerReset } from "lucide-react";
import { Rate } from "@/components/analytics/sheet";
import { numbers } from "@/lib/analytics/format";
import { against, type RateKey } from "@/lib/analytics/rates";
import { l, type L, type T } from "@/lib/i18n";

const LOOK: Record<RateKey, { label: L; icon: ReactNode }> = {
  skip_rate: { label: l("Skip rate", "Partis avant 3 s"), icon: <TimerReset /> },
  shares: { label: l("Share rate", "Taux de partage"), icon: <Send /> },
  likes: { label: l("Like rate", "Taux de J'aime"), icon: <Heart /> },
  saves: { label: l("Save rate", "Taux d'enregistrement"), icon: <Bookmark /> },
  reposts: { label: l("Repost rate", "Taux de republication"), icon: <Repeat2 /> },
  comments: { label: l("Comment rate", "Taux de commentaire"), icon: <MessageCircle /> },
};

export function RateList({ rates, t }: { rates: { key: RateKey; value: number; usual: number | null }[]; t: T }) {
  const { pct } = numbers(t.lang);
  return (
    <ul>
      {rates.map((r) => {
        const { state, good } = against(r.key, r.value, r.usual);
        return <Rate key={r.key} icon={LOOK[r.key].icon} label={t(LOOK[r.key].label)} value={pct(r.value, 1)} against={state} good={good} />;
      })}
    </ul>
  );
}
