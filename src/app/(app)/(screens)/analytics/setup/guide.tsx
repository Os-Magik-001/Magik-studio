"use client";

import { useState, type ReactNode } from "react";
import { Check, CircleCheck, Copy } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, LinkButton } from "@/components/ui";
import { Click, Field, Hint, Open, Step } from "@/components/setup-steps";
import { useT } from "@/components/i18n";
import { removeKeys, saveKeys } from "@/app/actions/analytics";
import { ConnectButton } from "../tools";

// The set-up guide: numbered steps, one line each. A step either opens the right screen at Meta
// or Google, gives something to copy, or takes something pasted. The last one checks the keys
// with Meta or Google and saves them. Buttons and screens at Meta and Google are named as they
// show them in English; in French, their French name follows in brackets where they have one.

type Provider = "meta" | "google";

const GOOGLE_SERVICES = "analyticsdata.googleapis.com,analyticsadmin.googleapis.com,searchconsole.googleapis.com,youtube.googleapis.com,youtubeanalytics.googleapis.com,calendar-json.googleapis.com";

function CopyBox({ value, label }: { value: string; label: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex max-w-[620px] gap-2">
      <Input readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[12.5px]" />
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
      </Button>
    </div>
  );
}

// What the Statistics sign-in asks Meta for (SCOPES in src/lib/analytics/meta.ts): each one must be
// on one of the app's use cases, or Meta refuses the whole sign-in with "Invalid Scopes".
const META_PERMISSIONS = ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management"];

const Ask = ({ children }: { children: ReactNode }) => <span className="font-medium text-ink-2">{children}</span>;

// What stops a sign-in at Meta, and what to do about it: one line each. Meta only lets people
// with a role on the app sign in until it has reviewed the app, and shows them its own "App not
// active" page without coming back here. `shared`: the keys are the server's, not the studio's.
function MetaHelp({ appId, shared }: { appId: string; shared?: boolean }) {
  const t = useT();
  const fr = t.lang === "fr";
  const notActive = <Ask>{t("Facebook says “App not active”?", "Facebook affiche « App not active » ?")}</Ask>;
  if (shared) {
    return (
      <p className="text-[12.5px] leading-relaxed text-muted">
        {notActive} {t("Your Facebook account isn't on the app yet. Ask the person who set up the keys to add it.", "Votre compte Facebook n'est pas encore sur l'app. Demandez à la personne qui a ajouté les clés de l'ajouter.")}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-muted">
      <li>
        {notActive}{" "}
        {fr ? "Vous êtes connecté à Facebook avec un compte qui n'est pas sur votre app. Utilisez celui qui a créé l'app, ou ajoutez le vôtre sous" : "You're signed in to Facebook with an account that isn't on your app. Use the one that made the app, or add yours under"}{" "}
        <Click>App roles</Click> › <Click fr="Rôles">Roles</Click>.{" "}
        {appId.length >= 8 && (
          <a href={`https://developers.facebook.com/apps/${appId}/roles/roles/`} target="_blank" rel="noreferrer" className="text-ink underline decoration-white/30 underline-offset-2">
            {t("Open App roles", "Ouvrir App roles")}
          </a>
        )}
      </li>
      <li>
        <Ask>{t("A client's pages?", "Les pages d'un client ?")}</Ask> {t("They give your Facebook account access to their Page. Then connect here, and tick that Page when Facebook asks.", "Le client donne à votre compte Facebook l'accès à sa Page. Puis connectez-vous ici, et cochez cette Page quand Facebook le demande.")}
      </li>
      <li>
        <Ask>{t("Clients connecting on their own?", "Des clients se connectent eux-mêmes ?")}</Ask> {fr ? "Ajoutez chacun comme" : "Add each one as"} <Click fr="Testeur">Tester</Click>. {fr ? "Ou demandez à Meta d'approuver l'app :" : "Or ask Meta to approve the app:"} <Click>App Review</Click> › <Click fr="Autorisations et fonctionnalités">Permissions and Features</Click> › <Click fr="Obtenir l'accès avancé">Get Advanced Access</Click>{" "}
        {fr ? "(entreprise vérifiée requise), puis passez-la en" : "(verified business needed), then switch it to"} <Click>Live</Click> {fr ? "si elle a ce bouton." : "if it has that switch."}
      </li>
    </ul>
  );
}

export function SetupGuide({ provider, scope, address, savedId, fromServer }: { provider: Provider; scope: string; address: string; savedId: string | null; fromServer: boolean }) {
  const t = useT();
  const fr = t.lang === "fr";
  const [id, setId] = useState("");
  const [saved, setSaved] = useState(false);
  const [again, setAgain] = useState(false);
  const meta = provider === "meta";
  const name = meta ? "Facebook" : "Google";
  const appId = id.replace(/\D/g, "");
  const noId = t("Paste the App ID first", "Collez d'abord l'App ID");
  const metaLink = (path: string) => `https://developers.facebook.com/apps/${appId}/${path}`;

  // Already done: say so, offer to connect, to replace the keys or to remove them.
  if ((savedId || fromServer || saved) && !again) {
    return (
      <section className="frost flex max-w-[760px] flex-col gap-4 rounded-[20px] p-6">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
          <CircleCheck size={20} aria-hidden className="text-success" /> {saved ? t("Saved. The keys work.", "Enregistré. Les clés fonctionnent.") : t("The keys are in.", "Les clés sont en place.")}
        </p>
        {savedId && <p className="font-mono text-[12.5px] text-muted">{meta ? "App ID" : "Client ID"}{fr ? " :" : ":"} {savedId}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <ConnectButton provider={provider} scope={scope}>
            {t(`Connect with ${name}`, `Se connecter avec ${name}`)}
          </ConnectButton>
          <LinkButton href={`/analytics/pages?for=${scope}`} variant="secondary">
            {t("Back to Pages", "Retour aux pages")}
          </LinkButton>
          {!fromServer && (
            <Button variant="ghost" onClick={() => setAgain(true)}>
              {t("Replace the keys", "Remplacer les clés")}
            </Button>
          )}
        </div>
        {meta && <MetaHelp appId={savedId ?? appId} shared={fromServer} />}
        {savedId && (
          <ActionForm action={removeKeys} className="[&>p]:text-left">
            <input type="hidden" name="provider" value={provider} />
            <SubmitButton variant="ghost" size="sm" pendingText={t("Removing…", "Retrait…")}>
              {t("Remove the keys", "Retirer les clés")}
            </SubmitButton>
          </ActionForm>
        )}
      </section>
    );
  }

  return (
    <section className="frost max-w-[820px] rounded-[20px] p-6">
    <ActionForm
      action={saveKeys}
      onSuccess={() => {
        setSaved(true);
        setAgain(false);
      }}
      className="[&>p[role=alert]]:ml-11 [&>p[role=alert]]:text-[13.5px]"
    >
      <input type="hidden" name="provider" value={provider} />
      {meta ? (
        <ol className="flex flex-col gap-6">
          <Step n={1} title={t("Create your app at Meta", "Créez votre app chez Meta")}>
            <Hint>
              {fr ? "Nom et courriel, puis" : "Name and email, then"} <Click fr="Suivant">Next</Click>. {fr ? "Cas d'utilisation :" : "Use case:"} <Click fr="Autre">Other</Click>. {fr ? "Type :" : "Type:"} <Click fr="Entreprise">Business</Click>. {fr ? "Puis" : "Then"} <Click fr="Créer une app">Create app</Click>.
            </Hint>
            <div>
              <Open href="https://developers.facebook.com/apps/creation/">{t("Open Meta for Developers", "Ouvrir Meta for Developers")}</Open>
            </div>
          </Step>
          <Step n={2} title={t("Paste the App ID", "Collez l'App ID")}>
            <Hint>{t("The number in the top bar of your app.", "Le numéro dans la barre du haut de votre app.")}</Hint>
            <Field name="id" label="App ID" value={id} onChange={setId} placeholder="1234567890123456" />
          </Step>
          <Step n={3} title={t("Paste the App secret", "Collez l'App secret")}>
            <Hint>
              <Click>App settings</Click> › <Click>Basic</Click> › <Click fr="Afficher">Show</Click>. {t("Meta asks for your Facebook password.", "Meta demande votre mot de passe Facebook.")}
            </Hint>
            <div>
              <Open href={metaLink("settings/basic/")} off={appId.length < 8 && noId}>
                {t("Open App settings", "Ouvrir App settings")}
              </Open>
            </div>
            <Field name="secret" label="App secret" secret />
          </Step>
          <Step n={4} title={t("Give Meta this address", "Donnez cette adresse à Meta")}>
            <Hint>
              <Click fr="Ajouter un produit">Add product</Click> › <Click>Facebook Login for Business</Click> › <Click fr="Configurer">Set up</Click>. {fr ? "Puis" : "Then"} <Click fr="Paramètres">Settings</Click> › <Click fr="URI de redirection OAuth valides">Valid OAuth Redirect URIs</Click>
              {fr ? " : collez, puis " : ": paste, "}
              <Click fr="Enregistrer les modifications">Save changes</Click>.
            </Hint>
            <CopyBox value={address} label={t("The address to give Meta", "L'adresse à donner à Meta")} />
            <div>
              <Open href={metaLink("business-login/settings/")} off={appId.length < 8 && noId}>
                {t("Open the login settings", "Ouvrir les réglages de connexion")}
              </Open>
            </div>
          </Step>
          <Step n={5} title={t("Allow the permissions", "Autorisez les permissions")}>
            <Hint>
              {fr ? "Dans l'app :" : "In the app:"} <Click fr="Cas d'utilisation">Use cases</Click> › <Click fr="Personnaliser">Customize</Click>.{" "}
              {fr ? "Chacune de ces permissions doit dire « Prête pour le test » ; appuyez sur « + Ajouter » pour celles qui ne le disent pas. Sinon Facebook affiche « Invalid Scopes »." : "Each of these must say “Ready for testing”; press “+ Add” on any that doesn't. Otherwise Facebook shows “Invalid Scopes”."}
            </Hint>
            <p className="flex flex-wrap gap-1.5">
              {META_PERMISSIONS.map((p) => (
                <span key={p} className="rounded-[8px] bg-white/[0.07] px-2 py-0.5 font-mono text-[12px] text-ink">
                  {p}
                </span>
              ))}
            </p>
            <Hint>
              {fr ? "Pour Instagram :" : "For Instagram:"} <Click fr="Ajouter un cas d'utilisation">Add use case</Click> › <Click fr="Gérer la messagerie et le contenu sur Instagram">Manage messaging & content on Instagram</Click> › <Click fr="Personnaliser">Customize</Click> ›{" "}
              <Click fr="Configuration de l'API avec Facebook Login">API setup with Facebook login</Click> › <Click fr="Ajouter toutes les autorisations requises">Add all required permissions</Click>. {fr ? "Puis « Ajouter » sur" : "Then “Add” on"} <span className="font-mono text-[12px] text-ink">instagram_manage_insights</span>.
            </Hint>
            <div>
              <Open href={metaLink("")} off={appId.length < 8 && noId}>
                {t("Open your app", "Ouvrir votre app")}
              </Open>
            </div>
          </Step>
          <Step n={6} title={t("Use the same Facebook account", "Utilisez le même compte Facebook")}>
            <Hint>
              {fr ? "Connectez-vous à Facebook avec le compte qui a créé l'app. Quelqu'un d'autre se connecte ? Ajoutez cette personne sous" : "Connect while signed in to Facebook as the person who made the app. Someone else connects? Add them under"} <Click>App roles</Click> › <Click fr="Rôles">Roles</Click> {fr ? "comme" : "as"} <Click fr="Testeur">Tester</Click>. {t("They accept Meta's invitation first.", "Elle accepte d'abord l'invitation de Meta.")}
            </Hint>
            <div>
              <Open href={metaLink("roles/roles/")} off={appId.length < 8 && noId}>
                {t("Open App roles", "Ouvrir App roles")}
              </Open>
            </div>
          </Step>
          <Step n={7} title={t("Check and save", "Vérifiez et enregistrez")}>
            <div>
              <SubmitButton pendingText={t("Checking with Meta…", "Vérification avec Meta…")}>{t("Check and save", "Vérifier et enregistrer")}</SubmitButton>
            </div>
          </Step>
        </ol>
      ) : (
        <ol className="flex flex-col gap-6">
          <Step n={1} title={t("Create a project at Google", "Créez un projet chez Google")}>
            <Hint>{t("Any name.", "N'importe quel nom.")}</Hint>
            <div>
              <Open href="https://console.cloud.google.com/projectcreate">{t("Open Google Cloud", "Ouvrir Google Cloud")}</Open>
            </div>
          </Step>
          <Step n={2} title={t("Turn on the 6 services", "Activez les 6 services")}>
            <Hint>
              {fr ? "Appuyez sur" : "Press"} <Click fr="Activer">Enable</Click>.
            </Hint>
            <div>
              <Open href={`https://console.cloud.google.com/apis/enableflow?apiid=${GOOGLE_SERVICES}`}>{t("Open the 6 services", "Ouvrir les 6 services")}</Open>
            </div>
          </Step>
          <Step n={3} title={t("Describe your app", "Décrivez votre app")}>
            <Hint>
              <Click fr="Commencer">Get started</Click>
              {fr ? " : nom de l'app, votre courriel. Audience : " : ": app name, your email. Audience: "}
              <Click fr="Externe">External</Click> {fr ? "(pas Personal). Puis" : "(not Personal). Then"} <Click fr="Créer">Create</Click>.
            </Hint>
            <div>
              <Open href="https://console.cloud.google.com/auth/overview">{t("Open Google Auth Platform", "Ouvrir Google Auth Platform")}</Open>
            </div>
          </Step>
          <Step n={4} title={t("Publish it", "Publiez-la")}>
            <Hint>
              <Click>Audience</Click> › <Click fr="Publier l'application">Publish app</Click>. {t("Without this, access stops after 7 days.", "Sans ça, l'accès s'arrête après 7 jours.")}
            </Hint>
            <div>
              <Open href="https://console.cloud.google.com/auth/audience">{t("Open Audience", "Ouvrir Audience")}</Open>
            </div>
          </Step>
          <Step n={5} title={t("Create the client, and give Google this address", "Créez le client et donnez cette adresse à Google")}>
            <Hint>
              <Click fr="Créer un client">Create client</Click> › <Click fr="Application Web">Web application</Click>. {fr ? "Collez l'adresse sous" : "Paste the address under"} <Click fr="URI de redirection autorisés">Authorized redirect URIs</Click>, {fr ? "puis" : "then"} <Click fr="Créer">Create</Click>.
            </Hint>
            <CopyBox value={address} label={t("The address to give Google", "L'adresse à donner à Google")} />
            <div>
              <Open href="https://console.cloud.google.com/auth/clients">{t("Open Clients", "Ouvrir Clients")}</Open>
            </div>
          </Step>
          <Step n={6} title={t("Paste the Client ID and the Client secret", "Collez le Client ID et le Client secret")}>
            <Hint>{t("Google shows the secret only once: copy it right away.", "Google n'affiche le secret qu'une fois : copiez-le tout de suite.")}</Hint>
            <Field name="id" label="Client ID" placeholder="…apps.googleusercontent.com" />
            <Field name="secret" label="Client secret" secret />
          </Step>
          <Step n={7} title={t("Check and save", "Vérifiez et enregistrez")}>
            <div>
              <SubmitButton pendingText={t("Checking with Google…", "Vérification avec Google…")}>{t("Check and save", "Vérifier et enregistrer")}</SubmitButton>
            </div>
          </Step>
        </ol>
      )}
    </ActionForm>
      <div className="mt-6 border-t border-white/[0.07] pt-4">
        {meta ? <MetaHelp appId={appId} /> : <p className="text-[12.5px] leading-relaxed text-muted">{t("The first time, Google may warn that the app isn't verified: continue anyway.", "La première fois, Google peut avertir que l'app n'est pas validée : continuez quand même.")}</p>}
      </div>
    </section>
  );
}
