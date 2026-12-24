import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer } from "@/lib/crm/data";
import { checkAccount, isReady, ownNumbers, phoneLine } from "@/lib/phone/line";
import { readable } from "@/lib/phone/number";
import { getT } from "@/lib/i18n-server";
import { CrmShell } from "../shell";
import { PhoneAccount, PhoneNumber, PhoneReady } from "./guide";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Phone", "Téléphone") };
}

// The studio's phone line, set up once by a studio manager: the account, then the number. After
// that every seller calls from the CRM.
export default async function PhonePage({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  const [{ viewer, db }, t, q] = await Promise.all([crmViewer(), getT(), searchParams]);
  if (viewer.role !== "admin") redirect("/crm");
  const line = await phoneLine(viewer.agencyId);
  const ready = isReady(line);
  const change = q.change === "number" || q.change === "keys" ? q.change : null;
  // Upgraded since the keys were pasted? Asked again as long as it was a trial account.
  const account = line?.trial ? await checkAccount(line) : null;
  const trial = !!line?.trial && !(account && "trial" in account && !account.trial);
  const { count: kept } = await db.from("phone_calls").select("id", { count: "exact", head: true }).not("recording_path", "is", null);
  const numbers = line && (!ready || change === "number") ? await ownNumbers(line) : null;

  return (
    <WindowPage>
      <CrmShell active="phone">
        {!line || change === "keys" ? (
          <PhoneAccount replacing={!!line} />
        ) : numbers ? (
          <PhoneNumber
            key={line.accountSid}
            numbers={"numbers" in numbers ? numbers.numbers.map((n) => ({ sid: n.sid, label: readable(n.number) })) : []}
            problem={"problem" in numbers ? t(numbers.problem) : null}
            picked={line.numberSid}
            forward={line.forwardTo ? readable(line.forwardTo) : ""}
            trial={trial}
            back={ready}
          />
        ) : (
          <PhoneReady number={readable(line.number!)} forward={line.forwardTo ? readable(line.forwardTo) : null} trial={trial} copies={line.recordCalls} words={line.transcribeCalls} kept={kept ?? 0} />
        )}
      </CrmShell>
    </WindowPage>
  );
}
