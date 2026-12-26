import type { Database } from "@/lib/database.types";
import { l, type L, type T } from "@/lib/i18n";

// The desktop's apps: every feature is an app in the Dock, and opens in its own
// window. Shared by the server (which apps a role gets) and the browser (the Dock, the windows'
// titles, Spotlight).

type Role = Database["public"]["Enums"]["user_role"];

export type AppIconName =
  | "home"
  | "finance"
  | "pipeline"
  | "clients"
  | "onboarding"
  | "agents"
  | "library"
  | "sound"
  | "prompts"
  | "shoots"
  | "team"
  | "bell"
  | "settings"
  | "videos"
  | "brand"
  | "documents"
  | "video"
  | "make"
  | "calendar"
  | "website"
  | "sales"
  | "analytics"
  | "report"
  | "referral"
  | "director"
  | "crm"
  | "service"
  | "franchises"
  | "trials"
  | "clips"
  | "help";

export type AppDef = {
  id: string;
  name: L;
  // Where the app opens.
  href: string;
  // The paths it owns: its pages open in its window, and the Dock lights it up there.
  match: string[];
  // Its icon (src/components/shell/app-icon.tsx).
  icon: AppIconName;
  roles: Role[];
  // Roles whose work isn't there: they don't see the app, but its pages still open for them from a
  // link (a manager reading what a client said of a shoot).
  quiet?: Role[];
  // Only for the platform's owner (the franchises they run), or only in a franchise.
  only?: "platform" | "franchise";
  // One line for Spotlight.
  hint: L;
  // A shorter name under the Dock's icon, when the name doesn't fit there.
  short?: L;
  // The window's size when it first opens, in pixels.
  size: [number, number];
  // Opened from the menu bar instead of the Dock.
  dock?: false;
};

const EVERYONE: Role[] = ["admin", "editor", "videographer", "client", "seller", "support"];

export const APPS: AppDef[] = [
  {
    id: "pipeline",
    name: l("Pipeline", "Production"),
    href: "/pipeline",
    // A video and its review room belong to production for the studio.
    match: ["/pipeline", "/videos", "/review"],
    icon: "pipeline",
    roles: ["admin", "editor"],
    hint: l("Every video, by phase, and what's next", "Chaque vidéo, par étape, et la suite"),
    size: [1320, 860],
  },
  {
    id: "client-pipeline",
    name: l("Pipeline", "Production"),
    href: "/pipeline",
    match: ["/pipeline"],
    icon: "pipeline",
    roles: ["client"],
    hint: l("Where each of your videos is: script, shoot, edit, review", "Où en est chaque vidéo : script, tournage, montage, révision"),
    size: [1240, 840],
  },
  {
    id: "videos",
    name: l("Your videos", "Vos vidéos"),
    href: "/review",
    match: ["/review"],
    icon: "videos",
    roles: ["client"],
    hint: l("Watch, download, comment and approve your videos", "Regardez, téléchargez, commentez et approuvez vos vidéos"),
    size: [1240, 840],
  },
  {
    id: "make",
    name: l("Make a video", "Créer une vidéo"),
    short: l("Make", "Créer"),
    href: "/make",
    match: ["/make"],
    icon: "make",
    roles: ["admin", "editor"],
    hint: l("Footage in, finished video out: the edit engine, without the client steps", "Des images à la vidéo finie, sans les étapes client"),
    size: [1220, 880],
  },
  {
    id: "clients",
    name: l("Clients", "Clients"),
    href: "/clients",
    match: ["/clients"],
    icon: "clients",
    roles: ["admin", "editor"],
    hint: l("Client folders, brand kits and references", "Dossiers clients, marques et références"),
    size: [1180, 820],
  },
  {
    id: "onboarding",
    name: l("Onboarding", "Accueil client"),
    short: l("Onboarding", "Accueil"),
    href: "/onboarding",
    match: ["/onboarding"],
    icon: "onboarding",
    roles: ["admin", "seller", "support"],
    hint: l("Set up a new client, then send them their link", "Créez un client, puis envoyez-lui son lien"),
    size: [1180, 840],
  },
  {
    id: "sales",
    name: l("Sales", "Ventes"),
    href: "/sales",
    match: ["/sales"],
    icon: "sales",
    roles: ["admin", "seller"],
    hint: l("Leads from your quiz, scored, and where each one stands", "Les prospects de votre quiz, notés, et où ils en sont"),
    size: [1100, 760],
  },
  {
    id: "crm",
    name: l("CRM", "CRM"),
    href: "/crm",
    match: ["/crm"],
    icon: "crm",
    roles: ["admin", "seller"],
    hint: l("Your contacts, your call list, your pipeline and your booking calendar", "Contacts, appels, pipeline et rendez-vous"),
    size: [1260, 860],
  },
  {
    id: "service",
    name: l("Client service", "Service client"),
    short: l("Service", "Service"),
    href: "/service",
    match: ["/service"],
    icon: "service",
    roles: ["admin", "seller", "editor", "support", "client"],
    hint: l("Your clients: their calls, their videos and their scripts", "Vos clients : leurs appels, leurs vidéos et leurs scripts"),
    size: [1240, 880],
  },
  {
    id: "analytics",
    name: l("Analytics", "Statistiques"),
    href: "/analytics",
    match: ["/analytics"],
    icon: "analytics",
    roles: ["admin", "editor", "client"],
    hint: l("How your pages are doing, what to do next, and your posting plan", "Vos pages, quoi faire ensuite et votre plan de publication"),
    size: [1320, 900],
  },
  {
    id: "clips",
    name: l("Mass clipping", "Clips en masse"),
    short: l("Clips", "Clips"),
    href: "/clips",
    match: ["/clips"],
    icon: "clips",
    roles: ["admin", "editor"],
    hint: l("One long video in, many reels and shorts out", "Une longue vidéo entre, plein de reels et de shorts sortent"),
    size: [1280, 900],
  },
  {
    id: "trials",
    name: l("Trial reels", "Reels d'essai"),
    short: l("Trials", "Essais"),
    href: "/trials",
    match: ["/trials"],
    icon: "trials",
    roles: ["admin", "editor"],
    hint: l("Try a reel on people who don't follow the account, and see which start works", "Essayez un reel auprès de gens qui ne suivent pas le compte, et voyez quel début marche"),
    size: [1240, 900],
  },
  {
    id: "report",
    name: l("Report", "Rapport"),
    href: "/report",
    match: ["/report"],
    icon: "report",
    roles: ["admin", "client"],
    hint: l("Your month: leads, Meta campaigns, reels, every number, and what to do next month", "Votre mois : leads, campagnes Meta, reels, tous les chiffres et quoi faire le mois prochain"),
    size: [1180, 900],
  },
  {
    id: "calendar",
    name: l("Calendar", "Calendrier"),
    href: "/calendar",
    match: ["/calendar"],
    icon: "calendar",
    roles: EVERYONE,
    hint: l("Your events, shoots, deadlines and posting dates", "Événements, tournages, échéances et publications"),
    size: [1280, 860],
  },
  {
    id: "agents",
    name: l("Agents", "Agents"),
    href: "/agents",
    match: ["/agents"],
    icon: "agents",
    roles: ["admin", "editor"],
    hint: l("Mission control for the studio's agents", "Le centre de contrôle des agents du studio"),
    size: [1320, 880],
  },
  {
    id: "library",
    name: l("Library", "Bibliothèque"),
    href: "/library",
    match: ["/library"],
    icon: "library",
    roles: ["admin", "editor"],
    quiet: ["admin"],
    hint: l("Reference videos clients pick from", "Les vidéos de référence que les clients choisissent"),
    size: [1120, 800],
  },
  {
    id: "sounds",
    name: l("Sound", "Son"),
    href: "/sounds",
    match: ["/sounds"],
    icon: "sound",
    roles: ["admin", "editor"],
    quiet: ["admin"],
    hint: l("Music and sound-effect libraries", "Musiques et effets sonores"),
    size: [1100, 780],
  },
  {
    id: "prompts",
    name: l("Motion", "Animation"),
    href: "/prompts",
    match: ["/prompts"],
    icon: "prompts",
    roles: ["admin", "editor"],
    quiet: ["admin"],
    hint: l("Motion prompt library", "Bibliothèque d'animations"),
    size: [1120, 800],
  },
  {
    id: "shoots",
    name: l("Shoots", "Tournages"),
    href: "/shoots",
    match: ["/shoots"],
    icon: "shoots",
    roles: ["admin", "videographer"],
    quiet: ["admin"],
    hint: l("Shoot calendar, shot lists and footage", "Calendrier des tournages, plans et images"),
    size: [1120, 800],
  },
  {
    id: "director",
    name: l("Director", "Réalisateur"),
    href: "/director",
    match: ["/director"],
    icon: "director",
    roles: ["admin", "editor", "videographer", "client"],
    quiet: ["admin"],
    hint: l("Film b-roll shot by shot: what to film, a check of every take, clips sorted for the edit", "Filmez plan par plan, chaque prise vérifiée, les clips triés pour le montage"),
    size: [1180, 880],
  },
  {
    id: "brand",
    name: l("Your brand", "Votre marque"),
    short: l("Brand", "Marque"),
    href: "/brand",
    match: ["/brand"],
    icon: "brand",
    roles: ["client"],
    hint: l("Your logo, colors and brand questions", "Votre logo, vos couleurs et vos questions de marque"),
    size: [1040, 800],
  },
  {
    id: "website",
    name: l("Website", "Site web"),
    href: "/website",
    match: ["/website"],
    icon: "website",
    roles: ["client"],
    hint: l("Your website made by the studio", "Votre site web fait par le studio"),
    size: [1220, 840],
  },
  {
    id: "franchises",
    name: l("Franchises", "Franchises"),
    href: "/franchises",
    match: ["/franchises"],
    icon: "franchises",
    roles: ["admin"],
    only: "platform",
    hint: l("Your franchises: what they do, what they bring in and your share", "Vos franchises : leur activité, leurs revenus et votre part"),
    size: [1240, 880],
  },
  {
    id: "franchise",
    name: l("My franchise", "Ma franchise"),
    short: l("Franchise", "Franchise"),
    href: "/franchise",
    match: ["/franchise"],
    icon: "franchises",
    roles: ["admin"],
    only: "franchise",
    hint: l("Your steps, your month and your royalties", "Vos étapes, votre mois et vos redevances"),
    size: [1180, 880],
  },
  {
    id: "team",
    name: l("Team", "Équipe"),
    href: "/team",
    match: ["/team"],
    icon: "team",
    roles: ["admin"],
    hint: l("People, roles, passwords, paused and deleted accounts", "Personnes, rôles, mots de passe et comptes"),
    size: [1080, 760],
  },
  {
    id: "referrals",
    name: l("Referrals", "Parrainage"),
    href: "/referrals",
    match: ["/referrals"],
    icon: "referral",
    roles: EVERYONE,
    hint: l("Your referral link and your credits", "Votre lien de parrainage et vos crédits"),
    size: [1060, 780],
  },
  {
    id: "settings",
    name: l("Settings", "Réglages"),
    href: "/account",
    match: ["/account"],
    icon: "settings",
    roles: EVERYONE,
    hint: l("Account, appearance, notifications, calendar, security and documents", "Compte, apparence, notifications, calendrier, sécurité et documents"),
    size: [1080, 760],
  },
  {
    id: "notifications",
    name: l("Notifications", "Notifications"),
    href: "/notifications",
    match: ["/notifications"],
    icon: "bell",
    roles: EVERYONE,
    hint: l("New versions, comments and approvals", "Nouvelles versions, commentaires et approbations"),
    size: [760, 720],
    dock: false,
  },
  {
    id: "help",
    name: l("Help", "Aide"),
    href: "/help",
    match: ["/help"],
    icon: "help",
    roles: EVERYONE,
    hint: l("How everything works, and a question for the studio", "Comment tout fonctionne, et une question au studio"),
    size: [960, 780],
    dock: false,
  },
];

// Home: the desktop itself, first in the Dock.
export const HOME: AppDef = {
  id: "home",
  name: l("Home", "Bureau"),
  href: "/",
  match: [],
  icon: "home",
  roles: EVERYONE,
  hint: l("Your day, your numbers, and what needs you", "Votre journée, vos chiffres et ce qui vous attend"),
  size: [0, 0],
};

// The apps a studio can turn off in Settings > Branding. The rest are what the desktop needs.
export const OPTIONAL_APPS = ["crm", "service", "director", "make", "clips", "agents", "analytics", "trials", "report", "library", "sounds", "prompts", "shoots", "website", "referrals"];

// The apps a role finds in its Dock and in the search, without the ones its studio has turned off.
export const appsFor = (role: Role, hidden: string[] = [], is: { platform?: boolean; franchise?: boolean } = {}) =>
  APPS.filter((a) => a.roles.includes(role) && !a.quiet?.includes(role) && !hidden.includes(a.id) && (!a.only || !!is[a.only]));

export const appById = (id: string) => (id === "home" ? HOME : (APPS.find((a) => a.id === id) ?? null));

// A window's title as it reads now: one that is only its app's name follows the language.
export function windowTitle(win: { appId: string | null; title: string }, t: T): string {
  const app = win.appId ? appById(win.appId) : null;
  return app && (!win.title || win.title === app.name.en || win.title === app.name.fr) ? t(app.name) : win.title;
}

const owns = (prefix: string, path: string) => path === prefix || path.startsWith(prefix + "/");

// The app a path belongs to, for this role (the longest matching prefix wins).
export function appForPath(path: string, role: Role): AppDef | null {
  const pathname = path.split(/[?#]/)[0] || "/";
  if (pathname === "/") return HOME;
  let best: AppDef | null = null;
  let bestLength = -1;
  for (const app of APPS) {
    if (!app.roles.includes(role)) continue;
    for (const m of app.match) {
      if (owns(m, pathname) && m.length > bestLength) {
        best = app;
        bestLength = m.length;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- windows

// The window a page opens in. Each app has one main window for its lists; a video, a client
// folder or a client's onboarding opens in a window of its own, whichever page of it is shown
// (a video's page, its review room and its shoot page share one window).
export type WindowTarget = { key: string; appId: string | null; doc: boolean; size: [number, number] };

const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const DOCS: { re: RegExp; kind: string; app: (role: Role) => string; size: [number, number] }[] = [
  { re: new RegExp(`^/(?:videos|review)/${UUID}(?:/|$)`, "i"), kind: "video", app: (role) => (role === "client" ? "videos" : "pipeline"), size: [1220, 900] },
  { re: new RegExp(`^/shoots/${UUID}(?:/|$)`, "i"), kind: "video", app: () => "shoots", size: [1120, 860] },
  { re: new RegExp(`^/make/${UUID}(?:/|$)`, "i"), kind: "video", app: () => "make", size: [1240, 900] },
  { re: new RegExp(`^/clients/${UUID}(?:/|$)`, "i"), kind: "client", app: () => "clients", size: [1200, 880] },
  { re: new RegExp(`^/onboarding/${UUID}(?:/|$)`, "i"), kind: "onboarding", app: () => "onboarding", size: [1140, 880] },
  { re: new RegExp(`^/director/${UUID}(?:/|$)`, "i"), kind: "film", app: () => "director", size: [1180, 900] },
  { re: new RegExp(`^/franchises/${UUID}(?:/|$)`, "i"), kind: "franchise", app: () => "franchises", size: [1240, 900] },
];

// Pages that aren't apps: they open in a browser tab of their own, or are reached before the
// desktop (sign-in, the client's setup, a paused account).
const OUTSIDE = ["/invoices", "/statements", "/scripts", "/setup", "/login", "/join", "/auth", "/api", "/r", "/plan", "/book", "/paused"];

export const isDesktopPath = (pathname: string) => !OUTSIDE.some((p) => owns(p, pathname));

export function windowFor(path: string, role: Role): WindowTarget | null {
  const pathname = path.split(/[?#]/)[0] || "/";
  if (pathname === "/" || !isDesktopPath(pathname)) return null;
  for (const d of DOCS) {
    const m = pathname.match(d.re);
    if (!m) continue;
    const app = appById(d.app(role));
    if (app && app.roles.includes(role)) return { key: `${d.kind}:${m[1].toLowerCase()}`, appId: app.id, doc: true, size: d.size };
  }
  const app = appForPath(pathname, role);
  if (app && app.id !== "home") return { key: `app:${app.id}`, appId: app.id, doc: false, size: app.size };
  return { key: `page:${pathname}`, appId: null, doc: false, size: [1000, 760] };
}

// A page's address as the windows know it: path and query, no hash.
export function pathKey(pathname: string, search: string) {
  const q = search.startsWith("?") ? search.slice(1) : search;
  return q ? `${pathname}?${q}` : pathname;
}
