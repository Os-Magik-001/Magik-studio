import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { BellRing, BookOpen, CalendarDays, CircleCheck, Eye, Lightbulb, ListChecks, MessageCircle, Palette, PenLine, Play, Scissors, Smartphone, ThumbsUp, Upload, type LucideIcon } from "lucide-react";
import { ProductionStage, BackToStep, NextStep } from "@/components/production/stage";
import { CtaLink, Progress, Split, Trouble, quietClass, type Head, type How, type Who } from "@/components/production/frame";
import { Redo, ResearchForm, StartButton } from "@/components/production/brand-forms";
import { PlanStep } from "@/components/production/plan-step";
import { ScriptButtons, ScriptReader, type ScriptItem } from "@/components/production/scripts-step";
import { BookMore, ShootStep } from "@/components/production/shoot-step";
import { BrandScene, MonthGrid, SheetsScene, TicketScene } from "@/components/production/scenes";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { ScriptPdfLink } from "@/components/scripts/pdf-link";
import { ScriptDocument } from "@/components/scripts/script-document";
import { typeFontStyle } from "@/components/typography/type-fonts";
import { cx } from "@/components/ui";
import { getT } from "@/lib/i18n-server";
import { localeOf } from "@/lib/i18n";
import { STEP_STATE, type StepKey } from "@/lib/production-steps";
import type { Production, ScriptMark } from "@/lib/production-view";
import { readBeats } from "@/lib/script-view";
import { SCRIPT_STATUS_LABEL, VIDEO_STATUSES, videoStatusIndex } from "@/lib/workflow";
import { progressText } from "@/lib/progress";

// What each page of a client's production says, from where it stands (@/lib/production-view):
// one sentence, one button, a picture, and who does what.

const DOT: Record<ScriptMark, string> = { none: "rgba(255,255,255,0.35)", writing: "var(--accent)", failed: "var(--danger)", draft: "#ffffff", client_review: "#6aa8ff", changes_requested: "var(--warning)", approved: "var(--success)" };

export async function ProductionPages({ p, face, start }: { p: Production; face: string | null; start: StepKey | null }) {
  const t = await getT();
  const videos = (n: number) => t(`${n} ${n === 1 ? "video" : "videos"}`, `${n} ${n <= 1 ? "vidéo" : "vidéos"}`);
  const WHO: Record<Who, string> = { you: t("You", "Vous"), agents: t("The agents", "Les agents"), client: t("The client", "Le client"), crew: t("The videographer", "Le vidéaste"), editor: t("The editor", "Le monteur") };
  const how = (items: [LucideIcon, string, Who][]): How => items.map(([Icon, text, who]) => ({ icon: <Icon size={23} strokeWidth={2} />, text, who, name: WHO[who] }));
  const howLabel = t("How it works", "Comment ça marche");
  const head = (key: StepKey): Head => {
    const i = p.steps.findIndex((s) => s.key === key);
    const { state } = p.steps[i];
    return { step: t(`Step ${i + 1} of ${p.steps.length}`, `Étape ${i + 1} sur ${p.steps.length}`), state, label: t(STEP_STATE[state]) };
  };
  const leave = t("You can close this page. You'll be told when it's ready.", "Vous pouvez fermer cette page. On vous avertit quand c'est prêt.");
  const brandPage = `/clients/${p.client.id}/brand`;
  const off = p.connected ? null : t("The agents are off for now.", "Les agents sont arrêtés pour l'instant.");
  const offline = off && <Trouble>{off}</Trouble>;

  // ------------------------------------------------------------ 1. the brand
  const brandPageOf = () => {
    const h = head("brand");
    const steps = how([
      [MessageCircle, t("Answers a few questions", "Répond à quelques questions"), "client"],
      [Palette, t("Choose colours, fonts, tone", "Choisissent couleurs, polices, ton"), "agents"],
      [Smartphone, t("Study the best reels", "Étudient les meilleurs reels"), "agents"],
    ]);
    const type = p.type;
    const scene = (mode: "answers" | "clear" | "busy" | "full") => (
      <BrandScene
        mode={mode}
        count={`${p.answered}/4`}
        colors={p.colors}
        reels={p.research.reels}
        words={{ colors: t("Colours", "Couleurs"), fonts: t("Fonts", "Polices"), reels: t("Reels studied", "Reels étudiés") }}
        title={type ? typeFontStyle("title", type.fonts.title) : undefined}
        accent={type ? typeFontStyle("accent", type.fonts.accent) : undefined}
      />
    );
    const shared = { head: h, how: steps, howLabel };
    if (p.strategist.busy)
      return (
        <Split {...shared} title={t("Their brand is taking shape.", "Sa marque prend forme.")} line={leave} scene={scene("busy")}>
          <Progress>{progressText(p.strategist.progress, t.lang) ?? t("The brand strategist is starting", "Le stratège de marque démarre")}…</Progress>
        </Split>
      );
    if (!p.strategy && p.answered < 4)
      return (
        <Split {...shared} title={t("First, their answers.", "D'abord, ses réponses.")} line={t("Four answers are enough to start. They fill them in, or you do.", "Quatre réponses suffisent pour commencer. Le client les remplit, ou vous.")} scene={scene("answers")}>
          <CtaLink href={brandPage}>{t("Open the questions", "Ouvrir les questions")}</CtaLink>
        </Split>
      );
    if (!p.strategy)
      return (
        <Split {...shared} title={t("Let's build their brand.", "Créons sa marque.")} line={t("One press. The agents read the answers and do the rest.", "Un clic. Les agents lisent les réponses et font le reste.")} scene={scene("clear")}>
          {offline || (p.strategist.error && <Trouble>{p.strategist.error}</Trouble>)}
          <StartButton clientId={p.client.id} />
          <Link href={brandPage} className={quietClass}>
            {t("See the answers", "Voir les réponses")}
          </Link>
        </Split>
      );
    if (p.research.busy)
      return (
        <Split {...shared} title={t("Finding what works.", "On cherche ce qui marche.")} line={t("The brand is ready. The top reels of their field are being watched.", "La marque est prête. Les meilleurs reels de son domaine sont visionnés.")} scene={scene("full")}>
          <Progress>{p.research.queued ? t("Waiting for the edit engine", "En attente du moteur de montage") : (progressText(p.research.progress, t.lang) ?? t("Watching the reels", "Visionnage des reels"))}…</Progress>
          <NextStep quiet />
        </Split>
      );
    if (!p.research.done)
      return (
        <Split {...shared} title={p.research.error ? t("The research stopped.", "La recherche s'est arrêtée.") : t("What works in their field?", "Qu'est-ce qui marche chez eux ?")} line={t("We watch the top reels, then use what works in their videos.", "On regarde les meilleurs reels, puis on s'en sert dans ses vidéos.")} scene={scene("full")}>
          {p.research.error && <Trouble>{p.research.error}</Trouble>}
          <ResearchForm clientId={p.client.id} hashtags={p.strategy.hashtags} accounts={p.strategy.accounts} main />
          <NextStep quiet />
        </Split>
      );
    return (
      <Split {...shared} title={t("Their brand is ready.", "Sa marque est prête.")} line={p.strategy.niche} scene={scene("full")}>
        {p.strategist.error && (
          <Trouble>
            {p.strategist.error} {t("The earlier brand is kept.", "La marque précédente est conservée.")}
          </Trouble>
        )}
        <NextStep />
        <div className="flex w-full flex-wrap gap-1">
          <Link href={brandPage} className={quietClass}>
            <Eye size={16} aria-hidden /> {t("See it", "La voir")}
          </Link>
          {p.connected && <Redo clientId={p.client.id} hashtags={p.strategy.hashtags} accounts={p.strategy.accounts} />}
        </div>
      </Split>
    );
  };

  // ------------------------------------------------------------ 2. the month
  const planPageOf = () => {
    const h = head("plan");
    const steps = how([
      [CalendarDays, t("Say how many", "Choisissez combien"), "you"],
      [Lightbulb, t("Find an idea for each", "Trouvent une idée pour chacune"), "agents"],
      [CircleCheck, t("Keep the best ones", "Gardez les meilleures"), "you"],
    ]);
    const month = <MonthGrid year={p.month.year} month={p.month.month} locale={localeOf(t.lang)} videos={p.packCount ?? 4} busy={p.planner.busy} />;
    if (p.planner.busy)
      return (
        <Split head={h} how={steps} howLabel={howLabel} title={t("The month is filling up.", "Le mois se remplit.")} line={t("About a minute.", "Environ une minute.")} scene={month}>
          <Progress>{progressText(p.planner.progress, t.lang) ?? t("The content planner is starting", "Le planificateur de contenu démarre")}…</Progress>
        </Split>
      );
    if (!p.strategy && h.state === "todo")
      return (
        <Split head={h} how={steps} howLabel={howLabel} title={t("The brand comes first.", "La marque d'abord.")} line={t("The ideas come from it.", "Les idées viennent d'elle.")} scene={<div className="opacity-50">{month}</div>}>
          <BackToStep to="brand" />
        </Split>
      );
    const due = new Date();
    due.setDate(due.getDate() + 21);
    return (
      <PlanStep
        head={h}
        how={steps}
        howLabel={howLabel}
        clientId={p.client.id}
        month={p.month}
        plan={p.plan}
        total={p.all.length}
        packCount={p.packCount}
        canPlan={p.connected && !!p.strategy}
        error={p.planner.error ?? off}
        hint={p.research.busy ? t("The research is still running. Wait a few minutes for sharper ideas, or plan now.", "La recherche est en cours. Attendez quelques minutes pour de meilleures idées, ou planifiez maintenant.") : null}
        people={p.isAdmin ? { editors: p.editors, videographers: p.videographers, editor: p.defaultEditor, videographer: p.defaultVideographer, dueOn: due.toISOString().slice(0, 10) } : null}
      />
    );
  };

  // ------------------------------------------------------------ 3. the scripts
  const scriptsPageOf = async () => {
    const h = head("scripts");
    const steps = how([
      [PenLine, t("Write each script", "Écrivent chaque script"), "agents"],
      [BookOpen, t("Read and send them", "Lisez et envoyez"), "you"],
      [ThumbsUp, t("Approves", "Approuve"), "client"],
    ]);
    const shared = { head: h, how: steps, howLabel };
    const counts = { write: p.toWrite, revise: p.toRevise, send: p.toSend, approve: p.toApprove };
    const written = p.scripts.filter((s) => s.video.scripts?.body.trim());
    if (!p.scripts.length)
      return p.later.length ? (
        <Split {...shared} title={t("Every script is approved.", "Tous les scripts sont approuvés.")} scene={<SheetsScene title={p.later[0].title} done={p.later.length} of={p.later.length} />}>
          <NextStep />
        </Split>
      ) : (
        <Split {...shared} title={t("The videos come first.", "Les vidéos d'abord.")} line={t("Plan the month, then each video gets its script.", "Planifiez le mois, puis chaque vidéo reçoit son script.")} scene={<div className="opacity-50"><SheetsScene /></div>}>
          <BackToStep to="plan" />
        </Split>
      );
    if (!written.length) {
      const first = p.scripts[0].video;
      const failed = p.scripts.find((s) => s.mark === "failed");
      if (p.writing)
        return (
          <Split {...shared} title={t("The scripts are being written.", "Les scripts s'écrivent.")} line={leave} scene={<SheetsScene title={(p.scripts.find((s) => s.mark === "writing" && !s.queued) ?? p.scripts[0]).video.title} writing done={0} of={p.scripts.length} />}>
            <Progress>{t(`${p.writing} left to write`, `Encore ${p.writing} à écrire`)}…</Progress>
          </Split>
        );
      return (
        <Split {...shared} title={t("Let's write the scripts.", "Écrivons les scripts.")} line={p.toWrite ? t(`${videos(p.scripts.length)}, one script each.`, `${videos(p.scripts.length)}, un script chacune.`) : t("Tell what each video is about first, on its page.", "Dites d'abord de quoi parle chaque vidéo, sur sa page.")} scene={<SheetsScene title={first.title} done={0} of={p.scripts.length} />}>
          {offline || (failed?.error && <Trouble>{failed.error}</Trouble>)}
          {p.toWrite ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <ScriptButtons clientId={p.client.id} counts={counts} />
            </div>
          ) : (
            <CtaLink href={`/videos/${first.id}`}>{t("Open the video", "Ouvrir la vidéo")}</CtaLink>
          )}
        </Split>
      );
    }
    const items: ScriptItem[] = p.scripts.map((s) => {
      const body = s.video.scripts?.body ?? "";
      return {
        id: s.video.id,
        title: s.video.title,
        dot: DOT[s.mark],
        busy: s.mark === "writing",
        status:
          s.mark === "writing"
            ? s.queued
              ? t("In line", "En file")
              : t("Being written", "En écriture")
            : s.mark === "failed"
              ? t("To try again", "À reprendre")
              : s.mark === "none"
                ? t("No script yet", "Pas encore de script")
                : s.mark === "draft"
                  ? t("To read", "À lire")
                  : t(SCRIPT_STATUS_LABEL[s.mark]),
        doc:
          body.trim() && s.mark !== "writing" ? (
            <ScriptDocument
              beats={readBeats(s.video.scripts!.beats, body)}
              body={body}
              actions={
                <>
                  <ScriptPdfLink videoId={s.video.id} label="PDF" className="h-9 px-4 text-[14px]" />
                  <Link href={`/videos/${s.video.id}#script`} className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium text-accent hover:bg-white/[0.06]">
                    <PenLine size={15} aria-hidden /> {t("Change it", "Le modifier")}
                  </Link>
                </>
              }
            />
          ) : (
            <div className="flex flex-col items-start gap-4 py-10">
              {s.mark === "writing" ? <Progress>{s.queued ? t("In line", "En file") : (progressText(s.progress, t.lang) ?? t("Being written", "En écriture"))}…</Progress> : s.mark === "failed" && s.error ? <Trouble>{s.error}</Trouble> : <p className="text-[17px] text-ink-2">{t("No script yet.", "Pas encore de script.")}</p>}
              <Link href={`/videos/${s.video.id}#script`} className={quietClass}>
                {t("Open the video", "Ouvrir la vidéo")}
              </Link>
            </div>
          ),
      };
    });
    const [title, line] = p.writing
      ? [t("The scripts are being written.", "Les scripts s'écrivent."), t(`${written.length} of ${p.scripts.length} written.`, `${written.length} sur ${p.scripts.length} écrits.`)]
      : p.toRevise
        ? [t("They asked for changes.", "Le client veut des changements."), t("One press and the scripts are redone the way they asked.", "Un clic et les scripts sont refaits comme demandé.")]
        : p.toWrite
          ? [t("Some scripts are missing.", "Il manque des scripts."), t(`${written.length} of ${p.scripts.length} written.`, `${written.length} sur ${p.scripts.length} écrits.`)]
          : p.toSend
            ? [t("Read them, then send.", "Lisez, puis envoyez."), t("The client gets one message for all of them.", "Le client reçoit un seul message pour tous.")]
            : p.withClient
              ? [t("With the client.", "Chez le client."), t(`${p.withClient} waiting for a yes. Got it another way? Approve for them.`, `${p.withClient} en attente d'un oui. Vous l'avez eu autrement ? Approuvez à sa place.`)]
              : [t("Every script is approved.", "Tous les scripts sont approuvés."), t(`${p.approved} of ${p.scripts.length} approved.`, `${p.approved} sur ${p.scripts.length} approuvés.`)];
    return <ScriptReader head={h} title={title} line={line} clientId={p.client.id} counts={counts} items={items} />;
  };

  // ------------------------------------------------------------ 4. the shoot
  const shootPageOf = () => {
    const h = head("shoot");
    const steps = how([
      [CalendarDays, t("Choose the day", "Choisissez le jour"), "you"],
      [BellRing, t("Is told right away", "Est averti tout de suite"), "crew"],
      [ListChecks, t("Follows the script and the shots", "Suit le script et les plans"), "crew"],
    ]);
    const next = p.upcoming[0];
    const left = p.toShoot.length;
    const booked = next && (
      <Split
        head={{ ...h, state: "done" }}
        how={steps}
        howLabel={howLabel}
        title={t("The shoot is booked.", "Le tournage est réservé.")}
        line={next.who ? t(`${next.who} has the scripts and the shots.`, `${next.who} a les scripts et les plans.`) : undefined}
        scene={<TicketScene day={<LocalDate value={next.at} preset="dayOnly" />} month={<LocalDate value={next.at} preset="monthOnly" />} time={<LocalDate value={next.at} preset="time" />} place={next.place} who={next.who} videos={videos(p.upcoming.filter((u) => u.at === next.at).length)} />}
      >
        <NextStep />
        <div className="flex flex-wrap gap-1">
          {left > 0 && <BookMore>{t(`Film ${left} more`, `${left} ${left === 1 ? "autre à filmer" : "autres à filmer"}`)}</BookMore>}
          <Link href={`/videos/${next.id}#shoot`} className={quietClass}>
            {t("Change it", "Le modifier")}
          </Link>
        </div>
      </Split>
    );
    if (left)
      return (
        <ShootStep
          key={p.toShoot.map((v) => v.id).join()}
          head={h}
          how={steps}
          howLabel={howLabel}
          clientId={p.client.id}
          videos={p.toShoot}
          videographers={p.videographers}
          isAdmin={p.isAdmin}
          defaultVideographer={p.toShoot.every((v) => v.videographer) ? "" : p.defaultVideographer}
          booked={booked}
        />
      );
    if (booked) return booked;
    const filmed = h.state === "done";
    return (
      <Split
        head={h}
        how={steps}
        howLabel={howLabel}
        title={filmed ? t("Everything is filmed.", "Tout est filmé.") : t("The scripts come first.", "Les scripts d'abord.")}
        line={filmed ? undefined : t("Once a script is approved, choose its shoot day here.", "Dès qu'un script est approuvé, choisissez son jour de tournage ici.")}
        scene={
          <div className={cx(!filmed && "opacity-50")}>
            <MonthGrid year={p.month.year} month={p.month.month} locale={localeOf(t.lang)} />
          </div>
        }
      >
        {filmed ? <NextStep /> : <BackToStep to="scripts" />}
      </Split>
    );
  };

  // ------------------------------------------------------------ 5. the edit
  const editPageOf = () => {
    const h = head("edit");
    const steps = how([
      [Upload, t("Adds the footage", "Ajoute les images"), p.crew ? "crew" : "you"],
      [Scissors, t("Cut, caption and score it", "Coupent, sous-titrent, sonorisent"), "agents"],
      [Eye, t("Checks before the client", "Vérifie avant le client"), "editor"],
    ]);
    if (!p.crew) steps[0].text = t("Add the footage", "Ajoutez les images");
    const shown = [...p.toFilm, ...p.later];
    const delivered = p.later.filter((v) => v.status === "delivered").length;
    const first = VIDEO_STATUSES.findIndex((s) => s.value === "footage_in");
    if (!shown.length)
      return (
        <Split head={h} how={steps} howLabel={howLabel} title={t("Soon, the videos.", "Bientôt, les vidéos.")} line={t("The edit starts by itself once the footage is in.", "Le montage démarre tout seul dès que les images arrivent.")} scene={<Phones items={[null, null, null]} />}>
          <BackToStep to={p.next === "edit" ? "scripts" : p.next} />
        </Split>
      );
    const items = shown.slice(0, 6).map((v) => {
      const i = videoStatusIndex(v.status);
      return { id: v.id, title: v.title, label: v.status === "shoot" ? t("Footage to add", "Images à ajouter") : t(VIDEO_STATUSES[i].label), done: v.status === "delivered", at: Math.max(0, i - first + 1), of: VIDEO_STATUSES.length - first };
    });
    const all = delivered === p.all.length;
    return (
      <Split
        head={h}
        how={steps}
        howLabel={howLabel}
        title={all ? t("Everything is delivered.", "Tout est livré.") : p.toFilm.length ? t("Add the footage.", "Ajoutez les images.") : t("The videos are being made.", "Les vidéos se montent.")}
        line={t(`Delivered: ${delivered} of ${p.all.length}.`, `Livrées : ${delivered} sur ${p.all.length}.`)}
        scene={<Phones items={items} more={shown.length - items.length} />}
      >
        {p.toFilm.length ? <CtaLink href={`/videos/${p.toFilm[0].id}#shoot`}>{t("Add the footage", "Ajouter les images")}</CtaLink> : <CtaLink href="/pipeline">{t("Follow them", "Les suivre")}</CtaLink>}
      </Split>
    );
  };

  const pages: Partial<Record<StepKey, ReactNode>> = { brand: brandPageOf(), plan: planPageOf(), scripts: await scriptsPageOf(), ...(p.crew ? { shoot: shootPageOf() } : {}), edit: editPageOf() };
  const open = start && p.steps.some((s) => s.key === start) ? start : p.next;
  return (
    <>
      {p.live && <AutoRefresh seconds={5} />}
      <ProductionStage client={p.client} face={face} steps={p.steps} start={open} colors={p.colors} pages={pages} />
    </>
  );
}

// The videos as phones; an empty one stands for a video still to come.
function Phones({ items, more = 0 }: { items: ({ id: string; title: string; label: string; done: boolean; at: number; of: number } | null)[]; more?: number }) {
  return (
    <div className={cx("mx-auto grid justify-center gap-5", items.length > 1 ? "grid-cols-2 @min-[40rem]:grid-cols-3" : "grid-cols-1", items.length > 3 ? "max-w-[480px]" : items.length > 1 ? "max-w-[560px]" : "max-w-[230px]")}>
      {items.map((v, i) =>
        v ? (
          <Link key={v.id} href={`/videos/${v.id}`} className="prod-phone p-3.5">
            <span className="absolute top-3 right-3 left-3 flex items-center gap-1.5 truncate text-[12.5px] font-semibold text-white">
              <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", v.done ? "bg-success" : "bg-accent")} /> <span className="truncate">{v.label}</span>
            </span>
            <span className="line-clamp-4 text-[15.5px] leading-tight font-semibold tracking-[-0.012em] text-white">{v.title}</span>
            <span aria-hidden className="mt-3 flex gap-[3px]">
              {Array.from({ length: v.of }, (_, k) => (
                <span key={k} className="h-[4px] flex-1 rounded-full" style={{ background: k < v.at ? (v.done ? "var(--success)" : "var(--accent)") : "rgba(255,255,255,0.22)" } as CSSProperties} />
              ))}
            </span>
          </Link>
        ) : (
          <div key={i} aria-hidden className={cx("prod-phone items-center justify-center", i !== 1 && "opacity-55")}>
            <Play size={30} fill="currentColor" strokeWidth={0} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white/55" />
          </div>
        ),
      )}
      {more > 0 && <p className="col-span-full text-center text-[15px] font-medium text-ink-2">+{more}</p>}
    </div>
  );
}
