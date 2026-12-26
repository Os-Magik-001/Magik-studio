import { appsFor } from "@/lib/apps";
import type { Role } from "@/lib/auth";
import { brandText, type Brand } from "@/lib/brand";
import { translator, type Lang } from "@/lib/i18n";

// What the app says about itself to the people using it: the questions people ask most (the Help
// window) and the guide Motchi answers from. Only what a user needs to know: nothing about how the
// app is built or run. Clients' answers never mention how the studio works inside.

export type QA = [string, string];
// "shoots": only where the studio works with videographers.
type Entry = [string, string, "shoots"?];

const FAQ: Record<Role, Entry[]> = {
  client: [
    ["Where do I see my videos?", "Open Your videos in the Dock. Each video shows its latest cut; click it to watch, comment on the exact moment you'd like changed, then approve it or ask for changes."],
    ["How do I follow where each video is?", "Open Pipeline: every video is in a column, from the script to the shoot, the edit, your review and posting. Anything waiting for you is marked."],
    ["How do I approve a script?", "In Pipeline or Your videos, open the video: its script is at the top. Read it, then approve it or ask for changes in a few words."],
    ["When will my videos be posted?", "Open Calendar: posting dates are in gold, shoots in orange. You can also add your own events and share them with the studio."],
    ["How do I book my shoot?", "Pipeline, then Book a shoot: pick a day and a free time with your videographer, tick the videos to film, add the address, and book. Your videographer gets a notification right away. You can cancel it there until the notice your videographer set.", "shoots"],
    ["How do I rate my shoot?", "Right after a shoot, {short} asks you how it went: on time or not, then a few stars. Press Later to answer another day. Only the studio's managers read it.", "shoots"],
    ["How do I see how my pages are doing?", "Open Analytics and connect your pages: one sign-in with Facebook for Instagram and Facebook, one with Google for your website, Google Search and YouTube. It only reads; nothing is ever posted. Your numbers then update every day."],
    ["How do I see how one video did?", "Analytics, then Content: press the video's picture. You see its views since the day it came out, its reach, likes, comments, shares, saves, how long people watched, and how it did next to your usual post."],
    ["Where is my monthly report?", "Open Report in the Dock, or its panel on your desktop: your leads and where each one stands, your Meta campaigns, your videos and reels, every number against the month before, and what to do next month. The arrows go to the other months."],
    ["What should I post, and when?", "Analytics, then Plan: the week's posts with the day, the time and the format, taken from what works on your own pages. Add this week to my calendar puts them in Calendar."],
    ["How do I film my own clips?", "Open Director and press New film: pick the story and up to three places you can film in. It gives you nine short shots, one at a time. Film each one with your phone, hand the clip back, and it tells you to keep it or what to fix (step back, more light, hold it longer). Your kept clips go straight to the studio, sorted."],
    ["How do I talk to someone at the studio?", "Open Client service in the Dock (or its panel on your desktop) and press what it's about, when to call you and Call me. The studio's phone number is there too, to call right away. You then see when the call is coming, and you can change it or cancel it."],
    ["Where are my invoices and my contract?", "In Settings, under Documents. Your card is there too."],
    ["How do I pay?", "Settings, then Documents. Add my card opens Stripe's secure page, where you type it: your invoices are then paid for you, and you see each one here. You can also press Pay on one invoice and use any card. Change card and Remove are in the same place."],
    ["I don't have a logo. Can I get one?", "Yes. Open Brand and describe your idea in a sentence: one logo is drawn for you. If it isn't what you want, press Ask the design team and a designer takes over."],
    ["How do referrals work?", "Open Referrals: share your link with a business that needs videos. When they sign with {short}, you earn credits."],
  ],
  admin: [
    ["How do I start a new client?", "Onboarding, then New client: their details, the pack, the invoice, the contract, then send them their link. They finish their setup on their own."],
    ["How do I charge a client's card?", "Onboarding, then Payments. The first time, link your Stripe account: the page shows each step. Your clients then put in their card (new ones during their setup, the others when you press Ask for the card), and you press Charge on an invoice. If the bank refuses, you both see why. Charge every month does it on its own for a monthly pack: pick the first day."],
    ["How do I plan a client's month of videos?", "Clients: open the client, then Continue on the Production card. One page per step: their brand, how many videos this month, the scripts, the shoot, the edit. Each page has one button and says who does what; the arrows at the top move between steps, and you can leave while the agents work."],
    ["Where do new leads come from?", "Sales: copy your quiz link and share it. Each business that finishes it gets its growth map (its level, its brake, its next three moves) and shows up there with a score worked out against your packs; open one to follow it up, then press Start onboarding."],
    ["How do I see how one video did?", "Analytics, then Content: every post is there with its picture and its views. Press it to see its views since the day it came out, its reach, likes, comments, shares, saves, how long people watched, and how it did next to the usual post."],
    ["Where is the monthly report?", "Open Report in the Dock, or its panel on the desktop. Pick the studio or a client at the top right, and the month with the arrows: the leads with where each one stands, the Meta campaigns with their cost per lead and per meeting, the reels, every number against the month before, then goals and what to do next month."],
    ["How do I see each client's leads and where they stand?", "On the desktop, the Leads panel: press a client, then a state (New, Contacted, Won...). To say whose leads a Facebook Page brings: CRM, then More, then Meta ads, and pick the client beside the Page. They then see their own leads on their desktop, with each one's state."],
    ["Where do I see every client at a glance?", "On the desktop: Social media (or Instagram & Facebook) has each client's numbers (press their circle), and Each client's pipeline shows where their videos are and what comes next."],
    ["How do I follow a client's Instagram, website or YouTube numbers?", "Analytics: pick the client at the top left, then Pages. Either the client connects their pages from their own account, or you sign in with an account that manages them and tick the right pages. The studio's own pages are under The studio's pages."],
    ["Analytics says Set up. What do I do?", "Press Set up once for Instagram and Facebook, once for Google. The guide opens the right screen at Meta or Google for each step, gives you the address to paste there, and takes the two values to paste back (App ID and App secret, or Client ID and Client secret). It checks them and saves them; after that everyone in the studio just presses Connect."],
    ["How do I post a trial reel?", "Trial reels, then the plus at the top: pick an approved video, its starts, its caption and cover, and its hour. Instagram shows it to people who don't follow the account, and its views come in by themselves. The first time, press the @ at the top to allow posting on that Instagram account."],
    ["Can trial reels go out on their own?", "Yes. Trial reels, press the client's picture, then Automatic mode: pick the days and the hour. The next approved videos go out one by one, and you can change or take out any of them before its hour."],
    ["How do I know which start of a video works best?", "Make the trial with two or three starts: play the video, pause where it should begin, and press Start here or Show this moment first. They go out together, and after 24 hours the trial says which one does better."],
    ["How do we support our clients by phone?", "Client service: the list shows who waits for your call, the longest wait first (they asked for a call, they called and nobody picked up, or they sent a question), then the planned calls, then the clients worth a word: a video waiting for their OK, a shoot coming up, an overdue invoice, a month without news. Press Call: what to say and what's going on with them is on screen. After the call, one tap says how it went, and To follow up sets the next call; the client sees when."],
    ["How does a client ask us for a call?", "From Client service in their own {product}: what it's about, when, and their number. The client service, the managers and the sellers get a notification, and a banner drops at the top of their screen with a Call button."],
    ["How do we call from the app?", "CRM, then More, then Phone: open a Twilio account, buy a number, paste its two keys, and pick the phone that rings when people call back. About 10 minutes, once for the whole team. After that, Call in the CRM places the call right there."],
    ["Where are the copies of our calls?", "In the file of the contact (CRM) or of the client (Client service): each call placed or answered with the studio's number has its copy, to play or to download with the arrow. The other person hears that the call is recorded. It is on for every studio; the switch is in CRM, then More, then Phone. A second switch there writes a short summary of each call. A call placed with your own phone can't be copied."],
    ["Can new leads get a text on their own?", "Yes: CRM, then More, then Text agent. Write what you offer in a sentence and switch it on. Each new lead of your Meta ads or your quiz then gets a hello, and up to three reminders over a week, during the day only. It stops as soon as they answer, write STOP, or someone of your team talks to them; their replies arrive in Texts and the seller is told. It needs the studio's phone."],
    ["How do I give someone access to the client service only?", "Team, then Add someone: pick Client service. They call the clients, take new ones through Onboarding and follow each client's videos and scripts, all from Client service and Onboarding. They never see the CRM, the leads, the statistics or the team."],
    ["A client has no logo. What happens?", "During their onboarding they describe their idea and one logo is drawn for them. If they don't like it, or want one made by a person, they press Ask the design team: managers and editors get a notification, and the request shows on the client's page until you add a logo there."],
    ["How do quotes go to Zoho?", "CRM, then More, then Zoho: make a client at Zoho's API console, paste its two values, and sign in at Zoho once. After that, a contact moved to Quote goes to Zoho as a contact and a deal, with a note of the calls. Send to Zoho on a contact sends it again."],
    ["How do we see emails in the CRM?", "CRM, then More, then Emails: a Microsoft 365 administrator registers an app once (about 10 minutes, the steps are on screen). Then each person presses Connect my Outlook. Emails with a contact show up in their file, and you can write to them from there."],
    ["Where do my sellers work?", "CRM. Call lists who to call: the leads that just came in, the call-backs that are due, then the other new contacts. Each call is one tap, then how it went, and the next person is already there. Pipeline shows every deal by stage. My calendar gives each seller a booking link: people pick a free time and it lands in the seller's calendar. The call log, under More, shows the week's numbers per person."],
    ["Where do the leads of our Meta ads go?", "Straight into CRM, at the top of Call, with the ad they came from and their answers. A banner drops down at the top of the screen for managers and sellers, with a Call button. Connect the Pages once in CRM, then More, then Meta ads."],
    ["A client can't get in. Why?", "Clients use {product} once their onboarding is finished. In their client folder you can open their setup, or mark them onboarded if they started before onboarding existed."],
    ["How do I give a client their profile picture?", "Clients: open the client and press the circle at the top left, type their Instagram and press Use their picture. It then shows everywhere the client does, and is looked up again every week. Without an Instagram, the circle shows their initials."],
    ["How do I delete a client or a video?", "Clients: the bin on a client's card, or Delete this client at the bottom of their folder. Type their name to confirm. For several at once: Select, above the list, tick them, then Delete. Their videos, files, invoices, contract and sign-ins go for good, so download the invoices first if you need them. For one video: the bin beside it in the client's folder, or Delete this video at the bottom of its page. Files in Google Drive stay there."],
    ["How do I pause or remove someone?", "Team, then Manage on their row: pause stops them signing in until you resume them; delete removes their account for good (their work stays)."],
    ["How do posting dates reach clients?", "Set the posting date on a video's page, or drag it in Calendar. The client sees it in their calendar."],
    ["What do clients say about our videographers?", "Clients are asked right after each shoot, and you get a notification for each answer: press it to read them all, with each videographer's average and how often they are on time. In Team, a videographer's stars open them too.", "shoots"],
    ["Where do referral credits come from?", "Referrals: when you mark a referral signed, its referrer gets the credits set in Settings, Studio."],
    ["How do I turn a long video into many clips?", "Mass clipping, then Give a video: pick who it's for, paste the link of the long video (Google Drive, YouTube or Vimeo) or choose footage already here, then say how many clips and which look. You're told when they're ready. Press the check on the ones you keep, then download them or send them to production."],
    ["How do I change one of the clips?", "Mass clipping: open the video, then press the clip. Its words are on the page: press a word to start, stop or cut there, or to correct how it's written. The title, the look and the framing change there too, then the clip is cut again."],
    ["How do I make a video quickly, without the client steps?", "Open Make a video: name it, choose the client (or the studio), add the footage and press Make the video. It comes out in the client's brand; to dress it differently, open Styles, Fonts or Colors. Clients never see these videos."],
    ["How do I choose the fonts and colors of an edit?", "Every video wears the client's brand, and keeps it from one video to the next. To change it, use the Style picker before you launch, or the Style tab of a finished video: 59 ready-made styles, or your own fonts, colors and gradients. It counts for that video only, unless you switch it to all of the client's videos."],
    ["How do I change something in a finished video?", "Open the editor from the video's page. Play it, or step frame by frame with the arrow keys, stop on a frame and write what to change; Draw lets you mark the picture. Whole video is for a change that covers everything. Then press Make the changes: a new version comes back, and the old one stays."],
    ["How do I get the cover (thumbnail) of a video?", "In the editor, tab Cover: a few options are ready with the first version. Pick one, rewrite its words, ask for more, or make one from the frame you're on, then download it."],
  ],
  editor: [
    ["How do I call a client?", "Client service, then Clients, or Call on the client's page. What's going on with them is on screen during the call; after it, one tap says how it went and when to call again."],
    ["A client asked for a logo. What do I do?", "You get a notification; the request, with their idea, is on the client's page. Upload the logo there: the request closes and the client is told."],
    ["Where do I start my day?", "Pipeline shows every video by phase and what it's waiting on; your videos have your initials."],
    ["How do I know what works for a client?", "Analytics: pick the client at the top left. Content shows what each format brings and their best days and hours; Plan gives the week's posts and the tips behind them."],
    ["How do I post a trial reel?", "Trial reels, then the plus at the top: pick an approved video, its starts, its caption and cover, and its hour. Instagram shows it to people who don't follow the account, and its views come in by themselves. A manager allows posting on the account first."],
    ["How do I know which start of a video works best?", "Make the trial with two or three starts: play the video, pause where it should begin, and press Start here or Show this moment first. They go out together, and after 24 hours the trial says which one does better."],
    ["How do posting dates reach clients?", "Set the posting date on a video's page, or drag it in Calendar. The client sees it in their calendar."],
    ["How do I invite someone to a meeting?", "Calendar, Create: add a title and a time, then Invite the team."],
    ["How do I turn a long video into many clips?", "Mass clipping, then Give a video: pick who it's for, paste the link of the long video (Google Drive, YouTube or Vimeo) or choose footage already here, then say how many clips and which look. You're told when they're ready. Press the check on the ones you keep, then download them or send them to production."],
    ["How do I change one of the clips?", "Mass clipping: open the video, then press the clip. Its words are on the page: press a word to start, stop or cut there, or to correct how it's written. The title, the look and the framing change there too, then the clip is cut again."],
    ["How do I make a video quickly, without the client steps?", "Open Make a video: name it, choose the client (or the studio), add the footage and press Make the video. It comes out in the client's brand; to dress it differently, open Styles, Fonts or Colors. Clients never see these videos."],
    ["How do I choose the fonts and colors of an edit?", "Every video wears the client's brand, and keeps it from one video to the next. To change it, use the Style picker before you launch, or the Style tab of a finished video: 59 ready-made styles, or your own fonts, colors and gradients. It counts for that video only, unless you switch it to all of the client's videos."],
    ["How do I change something in a finished video?", "Open the editor from the video's page. Play it, or step frame by frame with the arrow keys, stop on a frame and write what to change; Draw lets you mark the picture. Whole video is for a change that covers everything. Then press Make the changes: a new version comes back, and the old one stays."],
    ["How do I get the cover (thumbnail) of a video?", "In the editor, tab Cover: a few options are ready with the first version. Pick one, rewrite its words, ask for more, or make one from the frame you're on, then download it."],
  ],
  videographer: [
    ["Where are my shoots?", "Shoots lists them: first the ones whose footage is still expected, then the next ones. Press a video for its script and shot list. Calendar shows them in orange."],
    ["How do I hand over the footage?", "Shoots, then Hand over the footage on the shoot. Each video has its own page: paste the link of its Drive folder or drop its files, then press That's all for this video, and the next one opens. If the whole day is in one Drive folder with one folder per video, choose One folder for the whole day: each folder is matched to its video and you check before anything is added."],
    ["I put a file in the wrong video. How do I fix it?", "Shoots, then Hand over the footage. Open the video, press the three dots beside the file, then pick the right video under Move to, or Remove. It works until the edit of that video starts."],
    ["How do clients book a shoot with me?", "Shoots, then My availability: switch it on, set how long a shoot is, your days and hours and how much notice you need. Clients pick a free time for their videos; you get a notification and the shoot lands in Shoots and your Calendar. Your other shoots and events are never offered."],
  ],
  seller: [
    ["Who do I call today?", "Open CRM: Call shows who is next, the newest leads first, then your call-backs that are due. Press the green button, read what to say on screen, hang up, tap how it went, and Save: the next person is already there."],
    ["How do people book a call with me?", "CRM, then More, then My calendar: switch your link on, set your days and hours, and share the link. People pick a free time; it lands in your calendar and they become a contact."],
    ["How do I get contacts' texts on my cell?", "CRM, then Texts: under On your cell, enter your cell number. Contacts' replies come to your cell, and what you answer from there goes to the contact from the studio's number."],
    ["How do I hear a call again?", "Open the contact: under What happened, each recorded call has its copy to play or download and, when the studio turned summaries on, a short summary and Read the conversation."],
    ["Who texts the new leads?", "The Text agent, when a manager has switched it on (CRM, then More): a hello right away, then up to three reminders. It stops as soon as they answer or you talk to them, and it never answers for you: their replies arrive in Texts. Its texts are marked Text agent in the conversation, and you can stop it for one contact on their page."],
    ["How do I see my emails with a contact?", "CRM, then More, then Emails: press Connect my Outlook once. Your emails with each contact then show up in their file, under Emails, where you can also write to them."],
    ["How do I help a client by phone?", "Client service: Call lists the clients waiting for a call, the longest wait first. Press the green button, then say how it went in one tap. Clients has everyone, and History keeps every call."],
    ["How do I start a new client?", "Onboarding, then New client: details, pack, invoice, contract, then send the link."],
    ["Where do new leads come from?", "Sales: copy your quiz link and share it. Each business that finishes it gets its growth map and shows up there with its level, its brake and a score; open one to follow it up, then press Start onboarding."],
    ["What makes a lead qualified?", "Their monthly budget covers the smallest monthly pack, and that pack stays under a quarter of what their business brings in. The lead's page lists the reasons behind its score."],
    ["Where do referrals come in?", "Referrals: every business referred to {short}, with who referred it. Follow them up and mark them signed."],
  ],
  support: [
    ["Who do I call first?", "Client service opens on the list: whoever waits for a call is at the top, the longest wait first. Below are the calls planned for later, then the clients worth a word. The number in red is late."],
    ["How does a call go, from start to finish?", "Press a client, then the green button. What they asked, what to say and what is going on with them are on screen. When it's over, tap how it went: Solved closes it; To follow up asks when to call again, and the client sees when. Then Save the call."],
    ["Nobody answers. What do I do?", "Tap No answer and pick when to try again: the client gets a message saying you called and when you'll call back."],
    ["How do I call any client?", "Client service, then Clients: search a name or a number, press the client, then the green button. No number yet? Type it on their card."],
    ["How do I hear a call again?", "Client service, then History: press a call to read its notes, play its copy or download it with the arrow. Only calls made with the studio's number have one."],
    ["Can I use my own phone?", "Yes: My phone, on the client's card. That call can't be copied, so write down what was said in the note."],
    ["How do I start a new client?", "Onboarding, then New client: their details, the pack, the invoice, the contract, then send them their link. They finish on their own, and you see each step as it is done."],
    ["How do I follow a client's videos and scripts?", "Client service, then Videos. What waits for a client is at the top, with since when. Press a video to see its step, read its script and watch the version the client has."],
    ["A client wants something changed. What do I do?", "Client service, then Videos: open the video, write what they said and press Ask for the changes. It goes to the team at once. The client approves from their own account."],
    ["What do I see, and not see?", "Your clients, their calls, their onboarding, their videos and their scripts as they have them. A script or a version the studio hasn't sent yet doesn't show. The CRM, the leads and the statistics belong to the rest of the team."],
    ["How do I see it explained?", "Client service, then the play button at the top: a one-minute video shows the whole thing."],
  ],
};

// The same questions in French, in the same order, for the Help window (Motchi reads the English).
const FAQ_FR: Record<Role, Entry[]> = {
  client: [
    ["Où voir mes vidéos ?", "Ouvrez Vos vidéos dans le Dock. Chaque vidéo montre son dernier montage; cliquez pour la regarder, commentez le moment exact à changer, puis approuvez-la ou demandez des changements."],
    ["Comment suivre où en est chaque vidéo ?", "Ouvrez Production : chaque vidéo est dans une colonne, du script au tournage, au montage, à votre révision et à la publication. Ce qui vous attend est signalé."],
    ["Comment approuver un script ?", "Dans Production ou Vos vidéos, ouvrez la vidéo : son script est en haut. Lisez-le, puis approuvez-le ou demandez des changements en quelques mots."],
    ["Quand mes vidéos seront-elles publiées ?", "Ouvrez Calendrier : les dates de publication sont en or, les tournages en orange. Vous pouvez aussi ajouter vos propres événements et les partager avec le studio."],
    ["Comment réserver mon tournage ?", "Production, puis Réserver un tournage : choisissez un jour et une heure libre avec votre vidéaste, cochez les vidéos à filmer, ajoutez l'adresse et réservez. Votre vidéaste reçoit une notification tout de suite. Vous pouvez l'annuler au même endroit jusqu'au délai fixé par votre vidéaste.", "shoots"],
    ["Comment évaluer mon tournage ?", "Juste après un tournage, {short} vous demande comment ça s'est passé : à l'heure ou non, puis quelques étoiles. Appuyez sur Plus tard pour répondre un autre jour. Seuls les gestionnaires du studio lisent vos réponses.", "shoots"],
    ["Comment voir les résultats de mes pages ?", "Ouvrez Statistiques et connectez vos pages : une connexion avec Facebook pour Instagram et Facebook, une avec Google pour votre site web, la recherche Google et YouTube. C'est en lecture seule : rien n'est jamais publié. Vos chiffres se mettent ensuite à jour chaque jour."],
    ["Comment voir les résultats d'une vidéo ?", "Statistiques, puis Contenu : cliquez sur l'image de la vidéo. Vous voyez ses vues depuis sa sortie, sa portée, ses j'aime, commentaires, partages et enregistrements, le temps de visionnage, et sa place face à votre publication habituelle."],
    ["Où est mon rapport du mois ?", "Ouvrez Rapport dans le Dock, ou son panneau sur votre bureau : vos leads et où en est chacun, vos campagnes Meta, vos vidéos et reels, tous vos chiffres comparés au mois d'avant, et quoi faire le mois prochain. Les flèches mènent aux autres mois."],
    ["Quoi publier, et quand ?", "Statistiques, puis Plan : les publications de la semaine avec le jour, l'heure et le format, d'après ce qui fonctionne sur vos propres pages. Ajouter cette semaine à mon calendrier les place dans Calendrier."],
    ["Comment filmer mes propres clips ?", "Ouvrez Réalisateur et cliquez sur Nouveau tournage : choisissez l'histoire et jusqu'à trois lieux où filmer. Vous recevez neuf plans courts, un à la fois. Filmez chacun avec votre téléphone, remettez le clip, et on vous dit de le garder ou quoi corriger (reculez, plus de lumière, tenez plus longtemps). Vos clips gardés vont directement au studio, triés."],
    ["Comment parler à quelqu'un du studio ?", "Ouvrez Service client dans le Dock (ou son panneau sur votre bureau), choisissez le sujet et le moment, puis Appelez-moi. Le numéro du studio y est aussi, pour appeler tout de suite. Vous voyez ensuite quand l'appel arrive, et vous pouvez le modifier ou l'annuler."],
    ["Où sont mes factures et mon contrat ?", "Dans Réglages, sous Documents. Votre carte y est aussi."],
    ["Comment payer ?", "Réglages, puis Documents. Ajouter ma carte ouvre la page sécurisée de Stripe, où vous la tapez : vos factures se paient ensuite toutes seules, et vous voyez chacune ici. Vous pouvez aussi appuyer sur Payer sur une facture et utiliser n'importe quelle carte. Changer de carte et Retirer sont au même endroit."],
    ["Je n'ai pas de logo. Puis-je en avoir un ?", "Oui. Ouvrez Marque et décrivez votre idée en une phrase : un logo est dessiné pour vous. S'il ne vous convient pas, appuyez sur Demander à l'équipe design et un designer prend le relais."],
    ["Comment fonctionne le parrainage ?", "Ouvrez Parrainage : partagez votre lien avec une entreprise qui a besoin de vidéos. Quand elle signe avec {short}, vous gagnez des crédits."],
  ],
  admin: [
    ["Comment commencer avec un nouveau client ?", "Accueil client, puis Nouveau client : ses coordonnées, le forfait, la facture, le contrat, puis envoyez-lui son lien. Il termine sa configuration lui-même."],
    ["Comment prélever la carte d'un client ?", "Accueil client, puis Paiements. La première fois, reliez votre compte Stripe : la page montre chaque étape. Vos clients mettent ensuite leur carte (les nouveaux pendant leur configuration, les autres quand vous appuyez sur Demander la carte), et vous appuyez sur Prélever sur une facture. Si la banque refuse, vous voyez tous les deux pourquoi. Prélever chaque mois le fait tout seul pour un forfait mensuel : choisissez le premier jour."],
    ["Comment planifier le mois de vidéos d'un client ?", "Clients : ouvrez le client, puis Continuer sur la carte Production. Une page par étape : sa marque, combien de vidéos ce mois-ci, les scripts, le tournage, le montage. Chaque page a un seul bouton et dit qui fait quoi; les flèches en haut passent d'une étape à l'autre, et vous pouvez partir pendant que les agents travaillent."],
    ["D'où viennent les nouveaux prospects ?", "Ventes : copiez le lien de votre quiz et partagez-le. Chaque entreprise qui le termine reçoit sa carte de croissance (son niveau, son frein, ses trois prochains gestes) et apparaît là avec une note calculée selon vos forfaits; ouvrez-en une pour faire le suivi, puis cliquez sur Commencer l'accueil."],
    ["Comment voir les résultats d'une vidéo ?", "Statistiques, puis Contenu : chaque publication y est avec son image et ses vues. Cliquez dessus pour voir ses vues depuis sa sortie, sa portée, ses j'aime, commentaires, partages et enregistrements, le temps de visionnage, et sa place face à une publication habituelle."],
    ["Où est le rapport du mois ?", "Ouvrez Rapport dans le Dock, ou son panneau sur le bureau. Choisissez le studio ou un client en haut à droite, et le mois avec les flèches : les leads et où en est chacun, les campagnes Meta avec leur coût par lead et par rendez-vous, les reels, tous les chiffres comparés au mois d'avant, puis les objectifs et quoi faire le mois prochain."],
    ["Comment voir les leads de chaque client et leur état ?", "Sur le bureau, le panneau Leads : cliquez sur un client, puis sur un état (Nouveau, Contacté, Gagné...). Pour dire à qui sont les leads d'une Page Facebook : CRM, puis Plus, puis Pubs Meta, et choisissez le client à côté de la Page. Il voit alors ses propres leads sur son bureau, avec leur état."],
    ["Où voir tous mes clients d'un coup d'œil ?", "Sur le bureau : Réseaux sociaux (ou Instagram & Facebook) montre les chiffres de chaque client (cliquez sur son cercle), et Production par client montre où en sont ses vidéos et la suite."],
    ["Comment suivre les chiffres Instagram, site web ou YouTube d'un client ?", "Statistiques : choisissez le client en haut à gauche, puis Pages. Soit le client connecte ses pages depuis son propre compte, soit vous vous connectez avec un compte qui les gère et cochez les bonnes pages. Les pages du studio sont sous Les pages du studio."],
    ["Statistiques affiche Configurer. Que faire ?", "Cliquez sur Configurer une fois pour Instagram et Facebook, une fois pour Google. Le guide ouvre le bon écran chez Meta ou Google à chaque étape, vous donne l'adresse à y coller et reprend les deux valeurs à recoller ici (App ID et App secret, ou Client ID et Client secret). Il les vérifie et les enregistre; ensuite, tout le monde au studio n'a qu'à cliquer sur Connecter."],
    ["Comment publier un reel d'essai ?", "Reels d'essai, puis le plus en haut : choisissez une vidéo approuvée, ses débuts, sa légende, sa couverture et son heure. Instagram le montre à des gens qui ne suivent pas le compte, et ses vues arrivent toutes seules. La première fois, appuyez sur le @ en haut pour autoriser la publication sur ce compte Instagram."],
    ["Les reels d'essai peuvent-ils partir tout seuls ?", "Oui. Reels d'essai, appuyez sur la photo du client, puis Mode automatique : choisissez les jours et l'heure. Les prochaines vidéos approuvées partent une à une, et vous pouvez modifier ou retirer chacune avant son heure."],
    ["Comment savoir quel début de vidéo marche le mieux ?", "Faites l'essai avec deux ou trois débuts : lancez la vidéo, mettez pause là où elle devrait commencer, et appuyez sur Commencer ici ou Montrer ce moment en premier. Ils partent ensemble, et après 24 heures l'essai dit lequel fait mieux."],
    ["Comment servir nos clients par téléphone ?", "Service client : la liste montre qui attend votre appel, le plus ancien en premier (il a demandé un appel, il a appelé sans réponse ou il a posé une question), puis les appels prévus, puis les clients à qui donner des nouvelles : une vidéo à approuver, un tournage bientôt, une facture en retard, un mois sans nouvelles. Appuyez sur Appeler : quoi dire et où en est le client sont à l'écran. Après l'appel, un seul geste dit comment ça s'est passé, et À suivre fixe le prochain appel; le client voit quand."],
    ["Comment un client demande-t-il un appel ?", "Dans Service client, sur son propre {product} : le sujet, le moment et son numéro. Le service client, les gestionnaires et les vendeurs reçoivent une notification, et une bannière descend en haut de leur écran avec un bouton Appeler."],
    ["Comment appeler depuis l'app ?", "CRM, puis Plus, puis Téléphone : ouvrez un compte Twilio, achetez un numéro, collez ses deux clés et choisissez le téléphone qui sonne quand on vous rappelle. Environ 10 minutes, une fois pour toute l'équipe. Ensuite, Appeler dans le CRM lance l'appel sur place."],
    ["Où sont les copies de nos appels ?", "Dans la fiche du contact (CRM) ou du client (Service client) : chaque appel fait ou reçu avec le numéro du studio a sa copie, à réécouter ou à télécharger avec la flèche. L'autre personne entend que l'appel est enregistré. C'est activé pour tous les studios; l'interrupteur est dans CRM, puis Plus, puis Téléphone. Un deuxième interrupteur y ajoute un court résumé de chaque appel. Un appel fait avec votre propre téléphone ne peut pas être copié."],
    ["Les nouveaux leads peuvent-ils recevoir un texto automatiquement ?", "Oui : CRM, puis Plus, puis Agent de textos. Écrivez ce que vous offrez en une phrase et activez-le. Chaque nouveau lead de vos pubs Meta ou de votre quiz reçoit alors un bonjour, puis jusqu'à trois rappels en une semaine, seulement le jour. Il s'arrête dès que la personne répond, écrit STOP ou parle à quelqu'un de votre équipe; ses réponses arrivent dans Textos et le vendeur est averti. Il faut le téléphone du studio."],
    ["Comment donner accès au service client seulement ?", "Équipe, puis Ajouter quelqu'un : choisissez Service client. La personne appelle les clients, accueille les nouveaux et suit les vidéos et les scripts de chacun, dans Service client et Accueil client. Elle ne voit jamais le CRM, les leads, les statistiques ni l'équipe."],
    ["Un client n'a pas de logo. Que se passe-t-il ?", "Pendant son accueil, il décrit son idée et un logo est dessiné pour lui. S'il ne l'aime pas, ou s'il en veut un fait par une personne, il appuie sur Demander à l'équipe design : les gestionnaires et les monteurs reçoivent une notification, et la demande reste sur la page du client jusqu'à ce que vous y ajoutiez un logo."],
    ["Comment les soumissions passent-elles dans Zoho ?", "CRM, puis Plus, puis Zoho : créez un client dans la console API de Zoho, collez ses deux valeurs et connectez-vous une fois chez Zoho. Ensuite, un contact placé à Soumission passe dans Zoho comme contact et affaire, avec une note des appels. Envoyer dans Zoho sur un contact le renvoie."],
    ["Comment voir les courriels dans le CRM ?", "CRM, puis Plus, puis Courriels : un administrateur Microsoft 365 inscrit une app une fois (environ 10 minutes, les étapes sont à l'écran). Ensuite, chaque personne appuie sur Connecter mon Outlook. Les courriels avec un contact s'affichent dans son dossier, et vous pouvez lui écrire de là."],
    ["Où travaillent mes vendeurs ?", "CRM. Appeler liste qui appeler : les leads qui viennent d'arriver, les rappels prévus, puis les autres nouveaux contacts. Chaque appel se fait en un geste, on note comment ça s'est passé, et la personne suivante est déjà là. Pipeline montre chaque affaire par étape. Mon calendrier donne à chaque vendeur un lien de réservation : les gens choisissent un moment libre et il arrive dans le calendrier du vendeur. Le journal des appels, sous Plus, montre les chiffres de la semaine par personne."],
    ["Où vont les leads de nos pubs Meta ?", "Directement dans le CRM, en haut d'Appeler, avec la pub d'où ils viennent et leurs réponses. Une bannière descend en haut de l'écran des gestionnaires et des vendeurs, avec le bouton Appeler. Connectez les Pages une fois dans CRM, puis Plus, puis Pubs Meta."],
    ["Un client n'arrive pas à entrer. Pourquoi ?", "Les clients utilisent {product} une fois leur accueil terminé. Dans son dossier client, vous pouvez ouvrir sa configuration, ou le marquer comme accueilli s'il a commencé avant que l'accueil client existe."],
    ["Comment donner sa photo de profil à un client ?", "Clients : ouvrez le client et appuyez sur le cercle en haut à gauche, tapez son Instagram, puis Utiliser sa photo. Elle s'affiche ensuite partout où le client apparaît, et elle est revérifiée chaque semaine. Sans Instagram, le cercle montre ses initiales."],
    ["Comment supprimer un client ou une vidéo ?", "Clients : la corbeille sur la carte du client, ou Supprimer ce client au bas de son dossier. Tapez son nom pour confirmer. Ses vidéos, fichiers, factures, contrat et accès sont supprimés pour de bon : téléchargez d'abord les factures si vous en avez besoin. Pour une seule vidéo : la corbeille à côté d'elle dans le dossier du client, ou Supprimer cette vidéo au bas de sa page. Les fichiers dans Google Drive y restent."],
    ["Comment mettre quelqu'un en pause ou le retirer ?", "Équipe, puis Gérer sur sa ligne : la pause l'empêche de se connecter jusqu'à sa réactivation; la suppression retire son compte pour de bon (son travail reste)."],
    ["Comment les dates de publication arrivent-elles aux clients ?", "Indiquez la date de publication sur la page de la vidéo, ou glissez-la dans Calendrier. Le client la voit dans son calendrier."],
    ["Que disent les clients de nos vidéastes ?", "Les clients sont invités à répondre juste après chaque tournage, et vous recevez une notification à chaque réponse : appuyez dessus pour toutes les lire, avec la moyenne et la ponctualité de chaque vidéaste. Dans Équipe, les étoiles d'un vidéaste les ouvrent aussi.", "shoots"],
    ["D'où viennent les crédits de parrainage ?", "Parrainage : quand vous marquez un parrainage comme signé, son parrain reçoit les crédits définis dans Réglages, Studio."],
    ["Comment tirer plein de clips d'une longue vidéo ?", "Clips en masse, puis Donner une vidéo : choisissez pour qui, collez le lien de la longue vidéo (Google Drive, YouTube ou Vimeo) ou prenez des images déjà ici, puis dites combien de clips et quel style. On vous prévient quand ils sont prêts. Appuyez sur le crochet de ceux que vous gardez, puis téléchargez-les ou envoyez-les en production."],
    ["Comment modifier un des clips ?", "Clips en masse : ouvrez la vidéo, puis appuyez sur le clip. Ses paroles sont sur la page : appuyez sur un mot pour commencer, arrêter ou couper là, ou pour corriger comment il s'écrit. Le titre, le style et le cadrage se changent là aussi, puis le clip est refait."],
    ["Comment faire une vidéo rapidement, sans les étapes client ?", "Ouvrez Créer une vidéo : nommez-la, choisissez un client ou le studio, ajoutez les images, dites ce qu'elle doit être, choisissez les polices et les couleurs et cliquez sur Faire la vidéo. Le moteur la fait; regardez-la, téléchargez-la ou demandez des changements sur la même page. Les clients ne voient jamais ces vidéos."],
    ["Comment choisir les polices et les couleurs d'un montage ?", "Sur la page de la vidéo, étape Montage : avant Lancer le montage, choisissez un point de départ (l'identité de marque du client ou un préréglage), puis les trois polices (titres, mots d'accent, texte) et les cinq couleurs. L'aperçu montre le titre de la vidéo avec ces choix. Les corrections et les changements du client gardent le même choix."],
    ["Comment changer quelque chose dans une vidéo terminée ?", "Ouvrez l'éditeur depuis la page de la vidéo. Lisez-la, ou avancez image par image avec les flèches du clavier, arrêtez-vous sur une image et écrivez quoi changer; Dessiner permet de marquer l'image. Toute la vidéo sert à un changement qui touche tout. Appuyez ensuite sur Faire les changements : une nouvelle version arrive, et l'ancienne reste."],
    ["Comment obtenir la miniature d'une vidéo ?", "Dans l'éditeur, onglet Miniature : quelques options sont prêtes avec la première version. Choisissez-en une, réécrivez ses mots, demandez-en d'autres ou faites-en une avec l'image à l'écran, puis téléchargez-la."],
  ],
  editor: [
    ["Comment appeler un client ?", "Service client, puis Clients, ou Appeler sur la page du client. Où il en est s'affiche pendant l'appel; ensuite, un seul geste dit comment ça s'est passé et quand rappeler."],
    ["Un client demande un logo. Que faire ?", "Vous recevez une notification; la demande, avec son idée, est sur la page du client. Déposez-y le logo : la demande se ferme et le client est averti."],
    ["Par où commencer ma journée ?", "Production montre chaque vidéo par étape et ce qu'elle attend; vos vidéos portent vos initiales."],
    ["Comment savoir ce qui fonctionne pour un client ?", "Statistiques : choisissez le client en haut à gauche. Contenu montre ce que rapporte chaque format et ses meilleurs jours et heures; Plan donne les publications de la semaine et les conseils qui les appuient."],
    ["Comment publier un reel d'essai ?", "Reels d'essai, puis le plus en haut : choisissez une vidéo approuvée, ses débuts, sa légende, sa couverture et son heure. Instagram le montre à des gens qui ne suivent pas le compte, et ses vues arrivent toutes seules. Un gestionnaire autorise d'abord la publication sur le compte."],
    ["Comment savoir quel début de vidéo marche le mieux ?", "Faites l'essai avec deux ou trois débuts : lancez la vidéo, mettez pause là où elle devrait commencer, et appuyez sur Commencer ici ou Montrer ce moment en premier. Ils partent ensemble, et après 24 heures l'essai dit lequel fait mieux."],
    ["Comment les dates de publication arrivent-elles aux clients ?", "Indiquez la date de publication sur la page de la vidéo, ou glissez-la dans Calendrier. Le client la voit dans son calendrier."],
    ["Comment inviter quelqu'un à une réunion ?", "Calendrier, Créer : ajoutez un titre et une heure, puis Inviter l'équipe."],
    ["Comment tirer plein de clips d'une longue vidéo ?", "Clips en masse, puis Donner une vidéo : choisissez pour qui, collez le lien de la longue vidéo (Google Drive, YouTube ou Vimeo) ou prenez des images déjà ici, puis dites combien de clips et quel style. On vous prévient quand ils sont prêts. Appuyez sur le crochet de ceux que vous gardez, puis téléchargez-les ou envoyez-les en production."],
    ["Comment modifier un des clips ?", "Clips en masse : ouvrez la vidéo, puis appuyez sur le clip. Ses paroles sont sur la page : appuyez sur un mot pour commencer, arrêter ou couper là, ou pour corriger comment il s'écrit. Le titre, le style et le cadrage se changent là aussi, puis le clip est refait."],
    ["Comment faire une vidéo rapidement, sans les étapes client ?", "Ouvrez Créer une vidéo : nommez-la, choisissez un client ou le studio, ajoutez les images, dites ce qu'elle doit être, choisissez les polices et les couleurs et cliquez sur Faire la vidéo. Le moteur la fait; regardez-la, téléchargez-la ou demandez des changements sur la même page. Les clients ne voient jamais ces vidéos."],
    ["Comment choisir les polices et les couleurs d'un montage ?", "Sur la page de la vidéo, étape Montage : avant Lancer le montage, choisissez un point de départ (l'identité de marque du client ou un préréglage), puis les trois polices (titres, mots d'accent, texte) et les cinq couleurs. L'aperçu montre le titre de la vidéo avec ces choix. Les corrections et les changements du client gardent le même choix."],
    ["Comment changer quelque chose dans une vidéo terminée ?", "Ouvrez l'éditeur depuis la page de la vidéo. Lisez-la, ou avancez image par image avec les flèches du clavier, arrêtez-vous sur une image et écrivez quoi changer; Dessiner permet de marquer l'image. Toute la vidéo sert à un changement qui touche tout. Appuyez ensuite sur Faire les changements : une nouvelle version arrive, et l'ancienne reste."],
    ["Comment obtenir la miniature d'une vidéo ?", "Dans l'éditeur, onglet Miniature : quelques options sont prêtes avec la première version. Choisissez-en une, réécrivez ses mots, demandez-en d'autres ou faites-en une avec l'image à l'écran, puis téléchargez-la."],
  ],
  videographer: [
    ["Où sont mes tournages ?", "Tournages les liste : d'abord ceux dont les images sont encore attendues, puis les prochains. Appuyez sur une vidéo pour son script et sa liste de plans. Calendrier les montre en orange."],
    ["Comment remettre les images ?", "Tournages, puis Remettre les images sur le tournage. Chaque vidéo a sa page : collez le lien de son dossier Drive ou déposez ses fichiers, puis appuyez sur C'est tout pour cette vidéo, et la suivante s'ouvre. Si toute la journée est dans un seul dossier Drive avec un dossier par vidéo, choisissez Un dossier pour toute la journée : chaque dossier est associé à sa vidéo et vous vérifiez avant que quoi que ce soit soit ajouté."],
    ["J'ai mis un fichier dans la mauvaise vidéo. Que faire ?", "Tournages, puis Remettre les images. Ouvrez la vidéo, appuyez sur les trois points à côté du fichier, puis choisissez la bonne vidéo sous Déplacer vers, ou Retirer. C'est possible jusqu'au début du montage de cette vidéo."],
    ["Comment les clients réservent-ils un tournage avec moi ?", "Tournages, puis Mes disponibilités : activez-les, choisissez la durée d'un tournage, vos jours et vos heures, et le délai dont vous avez besoin. Les clients choisissent une heure libre pour leurs vidéos; vous recevez une notification et le tournage s'ajoute à Tournages et à votre Calendrier. Vos autres tournages et événements ne sont jamais proposés."],
  ],
  seller: [
    ["Qui appeler aujourd'hui ?", "Ouvrez CRM : Appeler montre la prochaine personne, les leads les plus récents d'abord, puis vos rappels prévus. Appuyez sur le bouton vert, lisez quoi dire à l'écran, raccrochez, touchez comment ça s'est passé, puis Enregistrer : la personne suivante est déjà là."],
    ["Comment les gens réservent-ils un appel avec moi ?", "CRM, puis Plus, puis Mon calendrier : activez votre lien, choisissez vos jours et vos heures, et partagez le lien. Les gens choisissent un moment libre; il arrive dans votre calendrier et ils deviennent un contact."],
    ["Comment recevoir les textos des contacts sur mon cell ?", "CRM, puis Textos : sous Sur votre cell, entrez votre numéro de cell. Les réponses des contacts arrivent sur votre cell, et ce que vous répondez de là part vers le contact depuis le numéro du studio."],
    ["Comment réécouter un appel ?", "Ouvrez le contact : sous Historique, chaque appel enregistré a sa copie à écouter ou à télécharger et, si le studio a activé les résumés, un court résumé et Lire la conversation."],
    ["Qui texte les nouveaux leads ?", "L'agent de textos, quand un gestionnaire l'a activé (CRM, puis Plus) : un bonjour tout de suite, puis jusqu'à trois rappels. Il s'arrête dès que la personne répond ou que vous lui parlez, et il ne répond jamais à votre place : les réponses arrivent dans Textos. Ses textos portent la mention Agent de textos dans la conversation, et vous pouvez l'arrêter pour un contact sur sa fiche."],
    ["Comment voir mes courriels avec un contact ?", "CRM, puis Plus, puis Courriels : appuyez une fois sur Connecter mon Outlook. Vos courriels avec chaque contact s'affichent ensuite dans son dossier, sous Courriels, où vous pouvez aussi lui écrire."],
    ["Comment aider un client par téléphone ?", "Service client : Appeler liste les clients qui attendent un appel, le plus ancien en premier. Appuyez sur le bouton vert, puis dites comment ça s'est passé en un seul geste. Clients les montre tous, et Historique garde chaque appel."],
    ["Comment commencer avec un nouveau client ?", "Accueil client, puis Nouveau client : coordonnées, forfait, facture, contrat, puis envoyez le lien."],
    ["D'où viennent les nouveaux prospects ?", "Ventes : copiez le lien de votre quiz et partagez-le. Chaque entreprise qui le termine reçoit sa carte de croissance et apparaît là avec son niveau, son frein et une note; ouvrez-en une pour faire le suivi, puis cliquez sur Commencer l'accueil."],
    ["Qu'est-ce qui rend un prospect qualifié ?", "Son budget mensuel couvre le plus petit forfait mensuel, et ce forfait reste sous le quart de ce que rapporte son entreprise. La page du prospect liste les raisons de sa note."],
    ["Où arrivent les parrainages ?", "Parrainage : chaque entreprise recommandée à {short}, avec qui l'a recommandée. Faites le suivi et marquez-les comme signées."],
  ],
  support: [
    ["Qui appeler en premier ?", "Service client s'ouvre sur la liste : ceux qui attendent un appel sont en haut, le plus ancien en premier. En dessous, les appels prévus plus tard, puis les clients à qui donner des nouvelles. Un temps en rouge est en retard."],
    ["Comment se passe un appel, du début à la fin ?", "Appuyez sur un client, puis sur le bouton vert. Ce qu'il a demandé, quoi dire et où il en est sont à l'écran. Quand c'est fini, touchez comment ça s'est passé : Réglé le ferme; À suivre demande quand rappeler, et le client voit quand. Puis Enregistrer l'appel."],
    ["Personne ne répond. Que faire ?", "Touchez Pas de réponse et choisissez quand réessayer : le client reçoit un message qui dit que vous avez appelé et quand vous rappellerez."],
    ["Comment appeler n'importe quel client ?", "Service client, puis Clients : cherchez un nom ou un numéro, appuyez sur le client, puis sur le bouton vert. Pas de numéro ? Tapez-le sur sa carte."],
    ["Comment réécouter un appel ?", "Service client, puis Historique : appuyez sur un appel pour lire ses notes, écouter sa copie ou la télécharger avec la flèche. Seuls les appels faits avec le numéro du studio en ont une."],
    ["Puis-je utiliser mon propre téléphone ?", "Oui : Mon tél., sur la carte du client. Cet appel ne peut pas être copié : écrivez ce qui s'est dit dans la note."],
    ["Comment commencer avec un nouveau client ?", "Accueil client, puis Nouveau client : coordonnées, forfait, facture, contrat, puis envoyez le lien. Le client termine seul, et vous voyez chaque étape se cocher."],
    ["Comment suivre les vidéos et les scripts d'un client ?", "Service client, puis Vidéos. Ce qui attend un client est en haut, avec depuis quand. Appuyez sur une vidéo pour voir son étape, lire son script et regarder la version que le client a reçue."],
    ["Un client veut un changement. Que faire ?", "Service client, puis Vidéos : ouvrez la vidéo, écrivez ce qu'il a dit et appuyez sur Demander les changements. L'équipe le reçoit tout de suite. Le client approuve dans son propre compte."],
    ["Qu'est-ce que je vois, et ne vois pas ?", "Vos clients, leurs appels, leur accueil, leurs vidéos et leurs scripts tels qu'ils les ont reçus. Un script ou une version pas encore envoyés n'apparaissent pas. Le CRM, les leads et les statistiques sont au reste de l'équipe."],
    ["Où revoir les explications ?", "Service client, puis le bouton lecture en haut : une vidéo d'une minute montre tout."],
  ],
};

export const TIPS = {
  windows: "Every app opens in its own window. Drag a window by its top bar, resize it from any edge, double-click the bar to fill the screen. Drag it to the left or right edge to fill half.",
  mission: "The grid button in the menu bar (or F3) shows every open window side by side; click one to bring it forward. Yellow puts a window in the Dock, red closes it.",
  search: "⌘K finds an app, a client, a video or an event. ⌘-click a link to open it in a new window.",
};

const TIPS_FR: typeof TIPS = {
  windows: "Chaque app s'ouvre dans sa propre fenêtre. Déplacez une fenêtre par sa barre du haut, redimensionnez-la par n'importe quel bord, double-cliquez sur la barre pour remplir l'écran. Glissez-la vers le bord gauche ou droit pour remplir la moitié.",
  mission: "Le bouton grille de la barre des menus (ou F3) affiche toutes les fenêtres ouvertes côte à côte; cliquez sur l'une pour l'amener devant. Le jaune place une fenêtre dans le Dock, le rouge la ferme.",
  search: "⌘K trouve une app, un client, une vidéo ou un événement. ⌘-clic sur un lien l'ouvre dans une nouvelle fenêtre.",
};

// The Help window's tips in the viewer's language.
export const tipsFor = (lang: Lang) => (lang === "fr" ? TIPS_FR : TIPS);

// More about each app than its one-line hint, for Motchi.
const DETAILS: Record<string, string> = {
  pipeline: "The board groups every video by phase and shows its next step and who it's waiting on. Open a video for its page: the script, the shoot, the footage, every version and its comments, the review and the posting date.",
  "client-pipeline": "Each of your videos sits in a column, from the script to the shoot, the edit, your review and posting; anything waiting for you is marked. Open one to read its script, watch its cuts, approve or ask for changes.",
  videos: "Watch each cut, comment right on the moment you want changed, approve it, or download it.",
  make: "Make a video without the client steps: name it, choose the client or the studio, add the footage (small files, or a Google Drive link) and press Make the video. It comes out in the client's brand unless another style is picked. A finished video opens in the editor: step through it frame by frame, write what to change on a frame or on the whole video, change the style, pick the cover, and press Make the changes for a new version. Clients never see these videos.",
  clients: "One folder per client: their videos, scripts, footage, every version and their brand kit. A client's folder also holds their access, their website and their Production card: it opens the whole process one page at a time (brand, plan the month, scripts, shoot, edit), with one button per page.",
  onboarding: "New client: their details, the pack, the invoice and the contract, then send them their link; they finish their setup on their own. The packs the studio sells are listed here; a pack sets the price on the invoice and the client's revision rounds. A manager's Payments tab links the studio's Stripe account, shows each client's card, charges an invoice to it, and can charge a monthly pack on its own.",
  sales: "Your quiz and the leads it brings. Copy the quiz link and put it in your bio, your ads and your messages: a business answers ten one-tap questions and gets its growth map, with its level (one of seven, from Spark to Network), the one of its five engines that brakes it (offer, visibility, sales, loyalty, organisation), three moves for the next 90 days and what to leave for later. Each lead arrives here with its level, its brake and a score out of 100 worked out against your packs: Qualified when their monthly budget covers your smallest monthly pack and that pack stays under a quarter of what the business brings in. Open a lead to see its five engines, why it scored what it did, its answers and how to reach it, note where it stands, and press Start onboarding to make it a client with its details filled in.",
  analytics: "How your pages are doing, in one place: Instagram, Facebook, YouTube, your website and how it shows in Google. Connect them once from Pages (two sign-ins, read only: nothing is ever posted or changed), and the numbers update every day on their own. Every page can be looked at alone or with the others: pick it under the tabs. Overview has the headline numbers (press one to see its curve), the most viewed posts and the three things to do first; Content shows every post with its picture and its views, as a grid or a table you can sort and filter by format, then what each format brings and your best days and hours. Press a post to see all its numbers: views since the day it came out, reach, likes, comments, shares, saves, how long people watched, and how it did next to your usual post; Audience shows who follows you; Website shows visits, where they come from and what people search; Plan gives the week's posts (day, time, format, what about) and every tip with the figure behind it, and adds the week to your calendar in one click. Pick 7, 28 or 90 days at the top; every chart has its numbers as a table.",
  trials: "Trial reels: Instagram shows a reel to people who don't follow the account, for three days, before the followers see it. The plus makes one from an approved video: its starts (the whole video, or up to three others cut from it), its caption, its cover, its hour, and what comes after (Instagram shows it to everyone if it does well, or you decide and share it in the Instagram app). The page shows what goes out next, what is on trial, and the views of each, side by side. A manager can turn on Automatic mode for a client: the days and the hour, and the approved videos go out one by one.",
  clips: "Mass clipping: a long video goes in (a podcast, an interview, a talk, raw footage), many vertical clips come out, each with its title, its captions and the text of its post. The plus starts one: who it's for, the video, how many clips, the look (the client's fonts and colours, or five others), names to spell and things to avoid. It works in the background and a notification says when the clips are ready. On the video's page, the check keeps a clip and the cross skips it; the kept ones are downloaded or sent to production, where they follow the usual path to the client. Pressing a clip opens its room: watch it, read why it was chosen, change its words, its title, its look or its framing. A video online needs the box saying it's ours or that we have permission.",
  report: "The month on one page: the leads and where each one stands, how many were called and booked, the Meta campaigns ad by ad with their cost per lead and per meeting, the videos and reels that went out, every page's numbers against the month before, and next month's goals with what to do. The arrows change the month; a manager picks the studio or a client. A client reads their own, without what the ads cost.",
  calendar: "Month, week and day views. Create an event with a title and a time, choose its colour or make it all-day, invite people, drag it to move it. Posting dates are gold and shoots orange. Settings, Calendar gives you a private link to see it in Google Calendar or on your iPhone.",
  agents: "What each of the studio's agents is working on and what it produced.",
  crm: "The sellers' side. It has five tabs: Call, Contacts, Pipeline, Texts and More (call log, My calendar, Meta ads, Emails, Phone, Zoho). Call is the call list: the leads that came in within a day first, then the call-backs that are due, the older Meta leads, and the other new contacts. A lead from a Meta ad arrives by itself, with the ad and their answers, and a banner with a Call button drops down on the managers' and sellers' screens. Press the green button: once the studio manager has linked a phone number (CRM, More, Phone: a Twilio account, about 10 minutes), the call is placed right in the app, with mute, a keypad and the time talked, and it goes on while other windows are used; without a linked number, or with My phone, the phone or the computer dials it. Then say how it went (no answer, voicemail, call back, talked, booked a meeting, not interested), when to call again and what was said. That writes the call down, moves the contact along, plans the next call and brings up the next person. Pipeline shows every deal by stage (New, Contacted, Meeting booked, Quote, Won, Lost, Not qualified): drag a card to move it; a contact moved to Quote goes to the studio's Zoho CRM once a manager has linked it (CRM, More, Zoho). Each call placed or answered with the studio's number leaves a copy in the contact's file, to play or download; a switch in CRM, More, Phone adds a short summary of what was said. The Text agent (CRM, More) can write to each new lead of the ads or the quiz on its own, once a manager switches it on: a hello, then up to three reminders over a week, by day only, until they answer, write STOP or someone of the team talks to them. With Outlook linked (CRM, More, Emails), the emails with a contact show up in their file and can be written from there. Contacts holds everyone: the quiz's leads, people who booked, and the contacts added by hand. What to say gives five short lines, one at a time in large type, written for that contact from what is known about them (their quiz result, the last call, a meeting ahead), in English or French, with a voicemail line. The call log, under More, has every call and the numbers. The studio manager sees every caller there (calls, share reached, meetings booked, talk time, how the calls ended) for today, 7 days or 30 days, opens one caller's calls, and comments on any call; the caller gets a notification and answers on the same call. A seller sees only their own calls. My calendar is each seller's own booking link: they set the days and hours they take calls and the length of a call, share the link, and people pick a free time themselves; it goes into the seller's calendar and the person becomes a contact.",
  service: "The studio and its clients. A client says what it's about, when to call and at which number, and sees when the call is coming. The team has these tabs: Call (who waits for a call, the planned calls, then the clients worth a word, each with what to say and what's going on with them), Clients (everyone, to call any of them), Videos (for the managers, the client service and the editors: every client's videos and scripts, what waits for the client first, each with its step, its script, the version the client has, and a box to pass on what they say) and History (every call, how it went, its notes, and the copy of the call, to play or download). Calls go through the app when the studio's phone is linked in CRM, More, Phone; otherwise through the person's own phone. Notes and recordings stay with the team.",
  director: "A film is nine short shots in three beats (for example struggle, work, win), planned from the story you pick and the places you can film in. The director gives one shot at a time, aloud and on screen: what to do, the feeling, how to hold the phone, how long. You film it with your phone and hand the clip back; it is checked on the spot, on your device, for framing, room above the head for text, light, steadiness and length, and you hear to keep it or what to fix. Kept clips are saved and sorted by beat and by place, each named for the edit. You can ask for another shot, film one again, or keep a take anyway.",
  library: "The reference videos clients can pick from.",
  sounds: "The studio's music and sound-effect libraries.",
  prompts: "The team's library of motion prompts.",
  shoots: "Every shoot with its date, place and videos; press a video for its script and shot list. Hand over the footage opens one page per video: its Drive folder link or its files, then That's all for this video. A Drive folder of the whole day, with one folder per video, can be sorted in one go. After a shoot, the client is asked how it went (on time or not, then stars); managers read the answers in Shoots, Ratings.",
  brand: "Your logo, your colours and fonts, and your answers to the brand questions. No logo yet? Describe your idea: one logo is drawn for you, and Ask the design team hands it to a designer.",
  website: "Your website made with {short} opens right here when it's live. While it's being built you'll see that; if you don't have one with {short} yet, ask the studio from Help.",
  franchises: "Every franchise on one page: what it was paid this month, {short}'s share, its clients, its videos and when its people were last in, with what needs you first. New franchise makes one in a few minutes (its name, its contact, its share and its web address), and a studio that is already here can become one. Open a franchise to follow its set-up step by step (the file, the contract, the web address, the link; then its account, its signature, its business, its packs, its payments and its team), hand it clients or take one back, read its month and its latest activity, and see its statements: each month that ends makes one with {short}'s share, press Received once the money is in. Its settings hold the share, the look, the contract and Pause its access. End the franchise is there too, once the clients you gave it are back.",
  franchise: "Your franchise on one page. Until it is launched, it shows your next step with one button. After that, it shows what your clients paid this month, Magik's share, and one statement for each month that ended: open it to print it, pay it, then press I paid it. The clients Magik gave you are listed there, and your contract stays there.",
  team: "Everyone who uses {product}, with their role. Manage on a row lets you set a new password, pause the account (they can't sign in until you resume it) or delete it for good (their work stays).",
  referrals: "Your referral link and your credits: share the link with a business that needs videos; when they sign with {short}, you earn credits.",
  notifications: "The bell in the menu bar: new versions, comments, approvals and answers from the studio. Click one to open it, or mark everything as read.",
  help: "The question mark in the menu bar: how {product} works, the questions people ask most, and a message to the studio (they answer in your notifications, usually the same day).",
};

const DESKTOP = `- Every app opens in its own window, and several can be open at once. Drag a window by its top bar, resize it from any edge or corner, double-click the top bar to fill the screen, or drag it to the left or right edge of the screen to fill half (two windows side by side).
- The three buttons at the top left of a window: red closes it, yellow puts it in the Dock (click it there to bring it back), green fills the screen. The arrows next to them go back and forward inside the window.
- Mission Control (the grid button in the menu bar, F3, or Control and the up arrow) shows every open window side by side; click one to bring it forward.
- Search (⌘K, or the search field at the top right of the menu bar) finds an app, a client, a video or an event.
- ⌘-click a link to open it in a new window. Option-W closes the window in front, Option-M puts it in the Dock.
- Right-click an app in the Dock to see its windows, open a new one, or close them all.
- Home (the first icon in the Dock, or the {product} name at the top left) shows the desktop: your day, your numbers and what needs you. For managers it also shows Social media (each client's Instagram and Facebook numbers and most viewed posts: press a client's circle), Studio overview, and Each client's pipeline (where every client's videos are and what comes next: press a client to see each video).
- Open windows come back where you left them the next time you sign in.`;

const SETTINGS: { label: string; text: string; fr: [label: string, text: string]; roles?: Role[] }[] = [
  { label: "General", text: "your name (how you appear on comments, assignments and the calendar), your account, and what you can do in {product}", fr: ["Général", "votre nom (celui qu'on voit sur vos commentaires et dans le calendrier), votre compte et ce que vous pouvez faire dans {product}"] },
  { label: "Appearance", text: "your wallpaper (including Dynamic, which follows the time of day, and a live Matrix), the Dock's size, the app names under the icons, and solid windows; saved to your account, so they follow you to any computer", fr: ["Apparence", "votre fond d'écran, la taille du Dock, le nom des apps sous les icônes et les fenêtres opaques; tout vous suit sur vos autres ordinateurs"] },
  { label: "Notifications", text: "choose what {product} tells you about, and mark everything as read", fr: ["Notifications", "choisissez ce que {product} vous signale, et marquez tout comme lu"] },
  { label: "Calendar", text: "how your calendar looks, and a private link to see it in Google Calendar or on your iPhone", fr: ["Calendrier", "l'aspect de votre calendrier, et un lien privé pour le voir dans Google Agenda ou sur votre iPhone"] },
  { label: "Password & security", text: "change your password (at least 8 characters), or sign out everywhere if you used a computer that isn't yours", fr: ["Mot de passe et sécurité", "changez votre mot de passe (au moins 8 caractères), ou déconnectez-vous partout"] },
  { label: "Documents", text: "your card, your invoices (with Pay) and your contract", fr: ["Documents", "votre carte, vos factures (avec Payer) et votre contrat"], roles: ["client"] },
  { label: "Referrals & credits", text: "your referral link and your credits", fr: ["Parrainage et crédits", "votre lien de parrainage et vos crédits"] },
  { label: "Studio", text: "the studio's invoice details, its packs and the credits a signed referral gives", fr: ["Studio", "les détails des factures du studio, ses forfaits et les crédits d'un parrainage signé"], roles: ["admin"] },
  { label: "Branding", text: "the app's name, the studio's name, its logos, accent colour and default wallpaper, as everyone in the studio and its clients see them", fr: ["Image de marque", "le nom de l'app et du studio, les logos, la couleur et le fond d'écran que voient l'équipe et les clients"], roles: ["admin"] },
  { label: "About {product}", text: "what {product} is, Motchi, and every keyboard shortcut", fr: ["À propos de {product}", "ce qu'est {product}, Motchi et tous les raccourcis clavier"] },
];

const ROLE_NAMES: Record<Role, string> = {
  admin: "a studio manager (admin)",
  editor: "an editor at the studio",
  videographer: "a videographer at the studio",
  seller: "a seller for the studio",
  support: "the client service of the studio: they support its clients by phone, take new ones through onboarding and follow their videos and scripts",
  client: "a client of the studio",
};

export const roleName = (role: Role) => ROLE_NAMES[role];

// The questions for one role, in the studio's own names and the viewer's language (Help window).
// Who is asking, beyond their role: the platform's owner, or someone of a franchise.
type Is = { platform?: boolean; franchise?: boolean };

// What only they ask, before the questions of their role.
const HOUSE_FAQ: Record<Lang, QA[]> = {
  en: [
    ["How do I open a new franchise?", "Franchises, then the plus at the top: its name, who runs it, your share and its web address. Send its link: it opens its account, signs its contract and sets up its business, and you follow each step. Launch opens everything."],
    ["How do I hand a client to a franchise?", "Open the franchise, Clients, then Hand over clients. The client moves with everything (videos, brand, access) and signs in at the franchise's address with the same password. Take back undoes it, at the same place."],
    ["How do I get my share from a franchise?", "On the 1st, each franchise gets a statement for the month that ended: your share of what its clients paid, before taxes. Open the franchise, Statements, and press Received once the money is in."],
  ],
  fr: [
    ["Comment ouvrir une nouvelle franchise ?", "Franchises, puis le plus en haut : son nom, qui la dirige, votre part et son adresse web. Envoyez-lui son lien : elle ouvre son compte, signe son contrat et prépare son entreprise, et vous suivez chaque étape. Le lancement ouvre tout."],
    ["Comment confier un client à une franchise ?", "Ouvrez la franchise, Clients, puis Confier des clients. Le client part avec tout (vidéos, marque, accès) et se connecte à l'adresse de la franchise avec le même mot de passe. Reprendre le ramène, au même endroit."],
    ["Comment recevoir ma part d'une franchise ?", "Le 1er, chaque franchise reçoit un relevé du mois terminé : votre part de ce que ses clients ont payé, avant taxes. Ouvrez la franchise, Relevés, et appuyez sur Reçu quand l'argent est arrivé."],
  ],
};
const FRANCHISE_FAQ: Record<Lang, QA[]> = {
  en: [
    ["How do I pay my franchise statement?", "My franchise, Statements: each month that ended has one, with the clients' payments it counts. Open it for how to pay Magik, pay it, then press I paid it."],
    ["Which clients count in Magik's share?", "All of them: yours and those Magik gave you. The share is on what they paid during the month, before taxes."],
  ],
  fr: [
    ["Comment payer mon relevé de franchise ?", "Ma franchise, Relevés : chaque mois terminé a le sien, avec les paiements de clients qu'il compte. Ouvrez-le pour savoir comment payer Magik, payez-le, puis appuyez sur J'ai payé."],
    ["Quels clients comptent dans la part de Magik ?", "Tous : les vôtres et ceux que Magik vous a confiés. La part se calcule sur ce qu'ils ont payé pendant le mois, avant taxes."],
  ],
};

const entries = (role: Role, brand: Brand, lang: Lang = "en", is: Is = {}): Entry[] => [
  ...(is.platform ? HOUSE_FAQ[lang] : []),
  ...(is.franchise && role === "admin" ? FRANCHISE_FAQ[lang] : []),
  ...(lang === "fr" ? FAQ_FR : FAQ)[role].filter(([, , about]) => about !== "shoots" || (brand.crew && !brand.hiddenApps.includes("shoots"))),
];
export const faqFor = (role: Role, brand: Brand, lang: Lang = "en", is: Is = {}): QA[] => entries(role, brand, lang, is).map(([q, a]) => [brandText(q, brand), brandText(a, brand)]);

// The apps a role has in front of them.
const seen = (role: Role, is: Is) => appsFor(role, [], is);

// Everything Motchi knows, for one role: only that role's apps and answers.
export function guideFor(role: Role, brand: Brand, is: Is = {}): string {
  return brandText(guideText(role, brand, is), brand);
}

function guideText(role: Role, brand: Brand, is: Is): string {
  const apps = seen(role, is);
  return [
    "# {product}",
    `{product} is the workspace of {studio}${brand.parent ? `, the content studio of ${brand.parent}` : ""}. Clients follow their videos from the script to the day they're posted, review and approve them; the studio team plans, shoots, edits and delivers them. It looks and works like a Mac desktop: a menu bar at the top, a Dock at the bottom, and every app in its own window.`,
    `## The apps this person has (as ${ROLE_NAMES[role]})`,
    apps.map((a) => `- ${a.name.en} (in French: ${a.name.fr}): ${a.hint.en}.${DETAILS[a.id] ? ` ${DETAILS[a.id]}` : ""}`).join("\n"),
    "## Using the desktop",
    DESKTOP,
    "## Settings (the last icon in the Dock, or the person menu at the top right)",
    SETTINGS.filter((s) => !s.roles || s.roles.includes(role))
      .map((s) => `- ${s.label} (in French: ${s.fr[0]}): ${s.text}.`)
      .join("\n"),
    "## Questions people ask",
    entries(role, brand, "en", is).map(([q, a]) => `Q: ${q}\nA: ${a}`).join("\n\n"),
  ].join("\n\n");
}

// When Motchi's model can't answer (no key, no credits, an outage), he still answers from this
// guide: the passages that share the most words with the question, in English or French.
const SAME: Record<string, string> = {
  fenetre: "window", ecran: "screen", fond: "wallpaper", wallpapers: "wallpaper", video: "video", calendrier: "calendar", agenda: "calendar",
  publication: "posting", publier: "posting", publiee: "posting", publie: "posting", poste: "posting", post: "posting", posted: "posting", quand: "when", passe: "password", facture: "invoice",
  carte: "card", payer: "pay", paiement: "pay", paiements: "pay", payment: "pay", payments: "pay", prelever: "charge", prelevement: "charge", prelevements: "charge",
  contrat: "contract", parrainage: "referral", parrain: "referral", referrals: "referral", credits: "credit", equipe: "team", supprimer: "delete",
  effacer: "delete", releve: "statement", releves: "statement", confier: "hand", approuver: "approve", valider: "approve", modification: "change", changement: "change", changer: "change", modifier: "change",
  tournage: "shoot", tournages: "shoot", rechercher: "search", recherche: "search", chercher: "search", aide: "help", reglage: "settings",
  reglages: "settings", parametre: "settings", parametres: "settings", apparence: "appearance", notification: "notification", mettre: "",
  pause: "pause", suspendre: "pause", nouveau: "new", nouvelle: "new", demarrer: "start", commencer: "start", lien: "link", logo: "logo",
  couleur: "color", couleurs: "color", colours: "color", colour: "color", marque: "brand", site: "website", web: "website", telecharger: "download",
  commentaire: "comment", commenter: "comment", fermer: "close", ouvrir: "open", reduire: "minimize", raccourci: "shortcut", clavier: "shortcut",
};
const STOP = new Set(
  "the and are can does work works working how what when where which who why with you your for from into have has this that there their them then than about over just like want need get make use using please also some any all one two".split(" ").concat(
    "les des une est sont seront ont avez vous nous elle elles ils leur leurs aux cette ces son ses puis voir demander demandez marche marchent fonctionne fonctionnent pour que qui quoi comment mon mes mes ton tes votre vos nos dans sur avec sans par pas plus moins tout tous faire peux peut veux voudrais svp merci bonjour salut ".split(" "),
  ),
);
const terms = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .map((w) => SAME[w] ?? SAME[w.replace(/s$/, "")] ?? w.replace(/(ies)$/, "y").replace(/(?<=[a-z]{3})s$/, ""))
    .filter((w) => w.length > 2 && !STOP.has(w));

// What Motchi never talks about, whatever the guide says.
const PRIVATE = /\b(api|secrets?|tokens?|database|bases? de donn\w*|env|environment|environnement|supabase|vercel|anthropic|claude|apify|servers?|serveurs?|source code|code source|cl[eé]s?)\b/i;

export function answerFromGuide(role: Role, question: string, brand: Brand, lang: Lang = "en", is: Is = {}): string {
  return brandText(answerText(role, question, brand, lang, is), brand);
}

// What he can answer with, in one language: the text, and the words that lead to it.
type Passage = { text: string; words: Set<string>; boost: Set<string> };

function passagesIn(lang: Lang, role: Role, brand: Brand, is: Is): Passage[] {
  const settings = SETTINGS.filter((s) => !s.roles || s.roles.includes(role));
  const questions = entries(role, brand, lang, is).map(([q, a]) => ({ text: a, words: new Set(terms(`${q} ${a}`)), boost: new Set(terms(q)) }));
  if (lang === "fr") {
    return [
      ...questions,
      ...seen(role, is).map((a) => ({ text: `**${a.name.fr}** : ${a.hint.fr}.`, words: new Set(terms(`${a.name.fr} ${a.hint.fr} ${a.name.en}`)), boost: new Set(terms(`${a.name.fr} ${a.name.en}`)) })),
      ...Object.values(TIPS_FR).map((text) => ({ text, words: new Set(terms(text)), boost: new Set<string>() })),
      ...settings.map(({ fr: [label, text], label: en }) => ({ text: `**Réglages, ${label}** : ${text}.`, words: new Set(terms(`réglages ${label} ${text}`)), boost: new Set(terms(`${label} ${en}`)) })),
    ];
  }
  return [
    ...questions,
    ...seen(role, is).map((a) => {
      const text = `**${a.name.en}**: ${a.hint.en}.${DETAILS[a.id] ? ` ${DETAILS[a.id]}` : ""}`;
      return { text, words: new Set(terms(`${a.name.en} ${text}`)), boost: new Set(terms(a.name.en)) };
    }),
    // What a line is about is in its first words.
    ...DESKTOP.split("\n").map((line) => ({ text: line.replace(/^- /, ""), words: new Set(terms(line)), boost: new Set(terms(line.split(/[.(:]/)[0])) })),
    ...settings.map((s) => ({ text: `**Settings, ${s.label}**: ${s.text}.`, words: new Set(terms(`settings ${s.label} ${s.text}`)), boost: new Set(terms(s.label)) })),
  ];
}

function answerText(role: Role, question: string, brand: Brand, lang: Lang, is: Is): string {
  const t = translator(lang);
  if (PRIVATE.test(question)) return t("That's private to the studio, so I can't share it. I'm here to help with how {product} works: ask me about your apps, your windows or your settings.", "C'est privé au studio, je ne peux pas le partager. Je suis là pour vous aider avec {product} : parlez-moi de vos apps, de vos fenêtres ou de vos réglages.");
  const asked = new Set(terms(question));
  const scored = passagesIn(lang, role, brand, is)
    .map((p) => ({ text: p.text, score: [...asked].reduce((n, w) => n + (p.words.has(w) ? 1 + (p.boost.has(w) ? 0.6 : 0) + (w.length > 6 ? 0.3 : 0) : 0), 0) }))
    .filter((p) => p.score >= 1)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return t("I'm not sure about that one. Help (the question mark in the menu bar) has the questions people ask most, and you can write to the studio from there.", "Je ne suis pas sûr de celle-là. L'Aide (le point d'interrogation dans la barre des menus) répond aux questions les plus fréquentes, et vous pouvez y écrire au studio.");
  const best = scored.slice(0, scored[1] && scored[1].score >= scored[0].score * 0.8 ? 2 : 1).map((p) => p.text);
  return `${best.join("\n\n")}\n\n${t("For anything else, Help (the question mark in the menu bar) reaches the studio.", "Pour le reste, l'Aide (le point d'interrogation dans la barre des menus) écrit au studio.")}`;
}
