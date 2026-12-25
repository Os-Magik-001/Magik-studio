"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Role } from "@/lib/auth";
import { useDesktop } from "@/components/desktop/context";
import type { MotchiMove, MotchiScene } from "./scene";
import { MotchiChat, MotchiFace } from "./chat";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";

// Motchi, the assistant of Magik OS, in the bottom-right corner: he peeks over the screen's edge,
// follows the pointer with his eyes, and now and then comes up to check on things (a hop, a look
// around, a tip). Click him and he asks how he can help. His 3D scene (./scene) loads on its own,
// after the desktop; without WebGL he's drawn flat.

type Mode = "rest" | "visit" | "chat";

const RIGHT_CLICK = l("Right-click an app in the Dock to see all its windows.", "Clic droit sur une app du Dock : toutes ses fenêtres apparaissent.");
const KEYS = l("Option-W closes the window in front, Option-M puts it in the Dock.", "Option-W ferme la fenêtre de devant, Option-M la range dans le Dock.");
const NEW_CLIENT = l("Onboarding, then New client: details, pack, invoice, contract, then send the link.", "Accueil client, puis Nouveau client : coordonnées, forfait, facture, contrat, puis envoyez le lien.");

const TIPS: Record<"all" | Role, L[]> = {
  all: [
    l("⌘K opens Search: any app, client, video or event.", "⌘K ouvre la recherche : une app, un client, une vidéo ou un événement."),
    l("Drag a window to the left or right edge to fill half the screen.", "Glissez une fenêtre vers le bord gauche ou droit pour remplir la moitié de l'écran."),
    l("F3 shows every open window side by side.", "F3 montre toutes les fenêtres ouvertes côte à côte."),
    l("Settings, Appearance has more wallpapers, including one that follows the time of day.", "Réglages, puis Apparence : d'autres fonds d'écran, dont un qui suit l'heure du jour."),
    l("⌘-click a link to open it in a new window.", "⌘-clic sur un lien l'ouvre dans une nouvelle fenêtre."),
  ],
  client: [
    l("In Your videos, comment right on the moment you want changed.", "Dans Vos vidéos, commentez le moment précis que vous voulez changer."),
    l("Posting dates are in gold in your Calendar.", "Les dates de publication sont en doré dans votre calendrier."),
    l("Share your referral link from Referrals and earn credits.", "Partagez votre lien de parrainage et gagnez des crédits."),
  ],
  admin: [RIGHT_CLICK, KEYS],
  editor: [RIGHT_CLICK, KEYS],
  videographer: [l("Your shoots are orange in the Calendar.", "Vos tournages sont en orange dans le calendrier.")],
  seller: [NEW_CLIENT],
  support: [
    l("Client service lists who to call first, the longest wait at the top.", "Service client montre qui appeler d'abord : l'attente la plus longue en haut."),
    l("In Client service, Videos shows every client's videos and scripts.", "Dans Service client, Vidéos montre les vidéos et les scripts de chaque client."),
    NEW_CLIENT,
  ],
};

const WINDOWS = l("How do windows work?", "Comment marchent les fenêtres\u00a0?");
const START_CLIENT = l("How do I start a new client?", "Comment commencer un nouveau client\u00a0?");
const ASK: Record<Role, L[]> = {
  client: [l("Where are my videos?", "Où sont mes vidéos\u00a0?"), l("How do I ask for a change?", "Comment demander un changement\u00a0?"), l("When will my videos be posted?", "Quand mes vidéos seront-elles publiées\u00a0?")],
  admin: [START_CLIENT, l("How do I pause someone's account?", "Comment mettre un compte en pause\u00a0?"), WINDOWS],
  editor: [l("Where do I start my day?", "Par où commencer ma journée\u00a0?"), l("How do I set a posting date?", "Comment fixer une date de publication\u00a0?"), WINDOWS],
  videographer: [l("Where are my shoots?", "Où sont mes tournages\u00a0?"), l("How do I send the footage?", "Comment envoyer les images\u00a0?"), WINDOWS],
  seller: [START_CLIENT, l("How do referrals work?", "Comment marche le parrainage\u00a0?"), WINDOWS],
  support: [l("Who do I call first?", "Qui appeler en premier\u00a0?"), l("How do I hear a call again?", "Comment réécouter un appel\u00a0?"), WINDOWS],
};

const QUIET_KEY = "magik.motchi.quiet";
const GREETED_KEY = "magik.motchi.greeted";
const today = () => new Date().toDateString();
const read = (store: () => Storage, key: string) => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};
const write = (store: () => Storage, key: string, value: string) => {
  try {
    store().setItem(key, value);
  } catch {}
};

export function Motchi() {
  const { viewer } = useDesktop();
  const brand = useBrand();
  const t = useT();
  const firstName = viewer.name.includes("@") ? null : viewer.name.split(" ")[0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<MotchiScene | null>(null);
  const [flat, setFlat] = useState(false);
  const [mode, setMode] = useState<Mode>("rest");
  const [hover, setHover] = useState(false);
  const [bubble, setBubble] = useState<string | null>(null);
  const modeRef = useRef(mode);
  const lastActive = useRef(0);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const play = useCallback((move: MotchiMove) => scene.current?.play(move), []);

  // The 3D scene, once the desktop has painted.
  useEffect(() => {
    let gone = false;
    const el = canvas.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = window.setTimeout(() => {
      import("./scene")
        .then(({ createMotchi }) => {
          if (gone || !el) return;
          scene.current = createMotchi(el, { reducedMotion: reduced });
        })
        .catch(() => !gone && setFlat(true));
    }, 600);
    const onResize = () => el && scene.current?.resize(el.clientWidth, el.clientHeight);
    window.addEventListener("resize", onResize);
    return () => {
      gone = true;
      window.clearTimeout(start);
      window.removeEventListener("resize", onResize);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  // A visit: he comes up, hops, looks around and says one thing, then goes back down.
  const visit = useCallback(
    (say: string) => {
      if (modeRef.current !== "rest") return;
      setMode("visit");
      setBubble(say);
      window.setTimeout(() => play("hop"), 450);
      window.setTimeout(() => play("look"), 1300);
      window.setTimeout(() => {
        if (modeRef.current !== "visit") return;
        setBubble(null);
        setMode("rest");
      }, 7500);
    },
    [play],
  );

  // He says hello once per visit to the app, then checks in every few minutes while someone is
  // working, unless he was asked to be quiet today.
  useEffect(() => {
    const onActive = () => {
      lastActive.current = Date.now();
    };
    window.addEventListener("pointermove", onActive, { passive: true });
    window.addEventListener("keydown", onActive);
    const tips = [...TIPS.all, ...TIPS[viewer.role]];
    const quiet = () => read(() => localStorage, QUIET_KEY) === today();
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        const busy = Date.now() - lastActive.current > 90_000 || document.visibilityState !== "visible";
        if (!busy && !quiet()) visit(t(tips[Math.floor(Math.random() * tips.length)]));
        next();
      }, (4 + Math.random() * 3) * 60_000);
    };
    const hello = window.setTimeout(() => {
      if (read(() => sessionStorage, GREETED_KEY) || quiet()) return;
      write(() => sessionStorage, GREETED_KEY, "1");
      visit(t(`Hi${firstName ? ` ${firstName}` : ""}! I'm Motchi. Click me if you need a hand.`, `Bonjour${firstName ? ` ${firstName}` : ""}\u00a0! Je suis Motchi. Cliquez sur moi si vous avez besoin d'aide.`));
    }, 4000);
    next();
    return () => {
      window.removeEventListener("pointermove", onActive);
      window.removeEventListener("keydown", onActive);
      window.clearTimeout(timer);
      window.clearTimeout(hello);
    };
  }, [firstName, viewer.role, visit, t]);

  const openChat = () => {
    setBubble(null);
    setMode("chat");
    play("happy");
  };
  const closeChat = () => {
    setMode("rest");
    scene.current?.think(false);
  };

  const up = mode !== "rest";
  const lift = up ? "0%" : hover ? "16%" : "27%";
  return (
    <>
      <div
        className="motchi pointer-events-none fixed right-1 bottom-0 h-[140px] w-[124px] sm:right-3 sm:h-[156px] sm:w-[138px]"
        style={{ zIndex: up ? 8955 : 8850, transform: `translateY(${lift})` }}
      >
        <canvas ref={canvas} className={flat ? "hidden" : "h-full w-full"} aria-hidden />
        {flat && (
          <span className="flex h-full w-full items-start justify-center pt-4">
            <MotchiFace size={96} />
          </span>
        )}
        <button
          type="button"
          onClick={mode === "chat" ? closeChat : openChat}
          onPointerEnter={() => {
            setHover(true);
            if (mode === "rest") play("wiggle");
          }}
          onPointerLeave={() => setHover(false)}
          aria-label={mode === "chat" ? t("Close Motchi", "Fermer Motchi") : t(`Motchi, the ${brand.product} assistant: ask a question`, `Motchi, l'assistant de ${brand.product} : posez une question`)}
          aria-expanded={mode === "chat"}
          className="pointer-events-auto absolute top-[14%] left-[16%] h-[62%] w-[68%] cursor-pointer rounded-[45%] focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>
      {bubble && mode === "visit" && (
        <button
          type="button"
          onClick={openChat}
          className="glass-pop motchi-bubble fixed right-[118px] bottom-[96px] z-[8956] max-w-[240px] rounded-[16px] rounded-br-[6px] px-3.5 py-2.5 text-left text-[13px] leading-snug text-ink sm:right-[136px] sm:bottom-[108px]"
        >
          {bubble}
        </button>
      )}
      {mode === "chat" && (
        <MotchiChat
          firstName={firstName}
          suggestions={ASK[viewer.role].map((question) => t(question))}
          onClose={closeChat}
          onThinking={(on) => scene.current?.think(on)}
          onQuiet={() => {
            write(() => localStorage, QUIET_KEY, today());
            closeChat();
          }}
        />
      )}
    </>
  );
}
