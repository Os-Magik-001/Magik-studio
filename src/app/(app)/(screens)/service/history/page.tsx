import type { Metadata } from "next";
import { getT } from "@/lib/i18n-server";
import { loadHistory, serviceViewer } from "@/lib/service/data";
import { WindowPage } from "@/components/desktop/window-page";
import { SummaryWatch } from "@/components/phone/call-record";
import { Lines } from "../lines";
import { ServiceShell } from "../shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Client service", "Service client") };
}

// Every call with a client: who called, how it went, and the recording when there is one.
export default async function ServiceHistory() {
  const [{ viewer }, t] = await Promise.all([serviceViewer(), getT()]);
  const lines = await loadHistory(viewer);
  return (
    <WindowPage>
      <ServiceShell active="history">
        {lines.some((x) => x.record?.state === "waiting" || x.record?.state === "working") && <SummaryWatch />}
        <div className="mx-auto w-full max-w-[1080px]">
          {lines.length ? (
            <div className="lg crm-group [&>ul>li+li_.crm-line-in]:shadow-[inset_0_0.5px_0_rgba(255,255,255,0.13)]">
              <Lines lines={lines} named />
            </div>
          ) : (
            <div className="lg rounded-[30px] px-6 py-16 text-center">
              <p className="text-[24px] font-bold tracking-[-0.025em] text-ink">{t("No calls yet", "Aucun appel pour l'instant")}</p>
              <p className="mt-1.5 text-[17px] text-ink-2">{t("Your calls with clients are kept here.", "Vos appels avec les clients sont gardés ici.")}</p>
            </div>
          )}
        </div>
      </ServiceShell>
    </WindowPage>
  );
}
