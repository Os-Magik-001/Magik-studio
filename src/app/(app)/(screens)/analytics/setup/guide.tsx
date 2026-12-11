"use client";

import { useState, type ReactNode } from "react";
import { Check, CircleCheck, Copy, ExternalLink } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, LinkButton } from "@/components/ui";
import { removeKeys, saveKeys } from "@/app/actions/analytics";
import { ConnectButton } from "../tools";

// The set-up guide: numbered steps, one line each. A step either opens the right screen at Meta
// or Google, gives something to copy, or takes something pasted. The last one checks the keys
// with Meta or Google and saves them.

type Provider = "meta" | "google";

const GOOGLE_SERVICES = "analyticsdata.googleapis.com,analyticsadmin.googleapis.com,searchconsole.googleapis.com,youtube.googleapis.com,youtubeanalytics.googleapis.com";

function Open({ href, children, off }: { href: string; children: ReactNode; off?: boolean }) {
  if (off) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 text-[13px] font-medium text-muted" title="Paste the App ID first">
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

function CopyBox({ value, label }: { value: string; label: string }) {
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
        {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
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

const Hint = ({ children }: { children: ReactNode }) => <p className="text-[13px] leading-relaxed text-muted">{children}</p>;
const Click = ({ children }: { children: ReactNode }) => <span className="rounded-[6px] bg-white/[0.09] px-1.5 py-0.5 text-[12.5px] font-medium whitespace-nowrap text-ink">{children}</span>;

const Ask = ({ children }: { children: ReactNode }) => <span className="font-medium text-ink-2">{children}</span>;

// What stops a sign-in at Meta, and what to do about it: one line each. Meta only lets people
// with a role on the app sign in until it has reviewed the app, and shows them its own "App not
// active" page without coming back here. `shared`: the keys are the server's, not the studio's.
function MetaHelp({ appId, shared }: { appId: string; shared?: boolean }) {
  if (shared) {
    return (
      <p className="text-[12.5px] leading-relaxed text-muted">
        <Ask>Facebook says “App not active”?</Ask> Your Facebook account isn&apos;t on the app yet. Ask the person who set up the keys to add it.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-muted">
      <li>
        <Ask>Facebook says “App not active”?</Ask> You&apos;re signed in to Facebook with an account that isn&apos;t on your app. Use the one that made the app, or add yours under <Click>App roles</Click> › <Click>Roles</Click>.{" "}
        {appId.length >= 8 && (
          <a href={`https://developers.facebook.com/apps/${appId}/roles/roles/`} target="_blank" rel="noreferrer" className="text-ink underline decoration-white/30 underline-offset-2">
            Open App roles
          </a>
        )}
      </li>
      <li>
        <Ask>A client&apos;s pages?</Ask> They give your Facebook account access to their Page. Then connect here, and tick that Page when Facebook asks.
      </li>
      <li>
        <Ask>Clients connecting on their own?</Ask> Add each one as <Click>Tester</Click>. Or ask Meta to approve the app: <Click>App Review</Click> › <Click>Permissions and Features</Click> › <Click>Get Advanced Access</Click> (verified business needed), then switch it to <Click>Live</Click> if it has that switch.
      </li>
    </ul>
  );
}

function Field({ name, label, value, onChange, secret, placeholder }: { name: string; label: string; value?: string; onChange?: (v: string) => void; secret?: boolean; placeholder?: string }) {
  return (
    <label className="flex max-w-[420px] flex-col gap-1.5">
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <Input name={name} type={secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={placeholder} className="font-mono text-[13px]" {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : {})} />
    </label>
  );
}

export function SetupGuide({ provider, scope, address, savedId, fromServer }: { provider: Provider; scope: string; address: string; savedId: string | null; fromServer: boolean }) {
  const [id, setId] = useState("");
  const [saved, setSaved] = useState(false);
  const [again, setAgain] = useState(false);
  const meta = provider === "meta";
  const name = meta ? "Facebook" : "Google";
  const appId = id.replace(/\D/g, "");
  const metaLink = (path: string) => `https://developers.facebook.com/apps/${appId}/${path}`;

  // Already done: say so, offer to connect, to replace the keys or to remove them.
  if ((savedId || fromServer || saved) && !again) {
    return (
      <section className="frost flex max-w-[760px] flex-col gap-4 rounded-[20px] p-6">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
          <CircleCheck size={20} aria-hidden className="text-success" /> {saved ? "Saved. The keys work." : "The keys are in."}
        </p>
        {savedId && <p className="font-mono text-[12.5px] text-muted">{meta ? "App ID" : "Client ID"}: {savedId}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <ConnectButton provider={provider} scope={scope}>
            Connect with {name}
          </ConnectButton>
          <LinkButton href={`/analytics/pages?for=${scope}`} variant="secondary">
            Back to Pages
          </LinkButton>
          {!fromServer && (
            <Button variant="ghost" onClick={() => setAgain(true)}>
              Replace the keys
            </Button>
          )}
        </div>
        {meta && <MetaHelp appId={savedId ?? appId} shared={fromServer} />}
        {savedId && (
          <ActionForm action={removeKeys} className="[&>p]:text-left">
            <input type="hidden" name="provider" value={provider} />
            <SubmitButton variant="ghost" size="sm" pendingText="Removing…">
              Remove the keys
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
          <Step n={1} title="Create your app at Meta">
            <Hint>
              Name and email, then <Click>Next</Click>. Use case: <Click>Other</Click>. Type: <Click>Business</Click>. Then <Click>Create app</Click>.
            </Hint>
            <div>
              <Open href="https://developers.facebook.com/apps/creation/">Open Meta for Developers</Open>
            </div>
          </Step>
          <Step n={2} title="Paste the App ID">
            <Hint>The number in the top bar of your app.</Hint>
            <Field name="id" label="App ID" value={id} onChange={setId} placeholder="1234567890123456" />
          </Step>
          <Step n={3} title="Paste the App secret">
            <Hint>
              <Click>App settings</Click> › <Click>Basic</Click> › <Click>Show</Click>. Meta asks for your Facebook password.
            </Hint>
            <div>
              <Open href={metaLink("settings/basic/")} off={appId.length < 8}>
                Open App settings
              </Open>
            </div>
            <Field name="secret" label="App secret" secret />
          </Step>
          <Step n={4} title="Give Meta this address">
            <Hint>
              <Click>Add product</Click> › <Click>Facebook Login for Business</Click> › <Click>Set up</Click>. Then <Click>Settings</Click> › <Click>Valid OAuth Redirect URIs</Click>: paste, <Click>Save changes</Click>.
            </Hint>
            <CopyBox value={address} label="The address to give Meta" />
            <div>
              <Open href={metaLink("business-login/settings/")} off={appId.length < 8}>
                Open the login settings
              </Open>
            </div>
          </Step>
          <Step n={5} title="Use the same Facebook account">
            <Hint>
              Connect while signed in to Facebook as the person who made the app. Someone else connects? Add them under <Click>App roles</Click> › <Click>Roles</Click> as <Click>Tester</Click>. They accept Meta&apos;s invitation first.
            </Hint>
            <div>
              <Open href={metaLink("roles/roles/")} off={appId.length < 8}>
                Open App roles
              </Open>
            </div>
          </Step>
          <Step n={6} title="Check and save">
            <div>
              <SubmitButton pendingText="Checking with Meta…">Check and save</SubmitButton>
            </div>
          </Step>
        </ol>
      ) : (
        <ol className="flex flex-col gap-6">
          <Step n={1} title="Create a project at Google">
            <Hint>Any name.</Hint>
            <div>
              <Open href="https://console.cloud.google.com/projectcreate">Open Google Cloud</Open>
            </div>
          </Step>
          <Step n={2} title="Turn on the 5 services">
            <Hint>
              Press <Click>Enable</Click>.
            </Hint>
            <div>
              <Open href={`https://console.cloud.google.com/apis/enableflow?apiid=${GOOGLE_SERVICES}`}>Open the 5 services</Open>
            </div>
          </Step>
          <Step n={3} title="Describe your app">
            <Hint>
              <Click>Get started</Click>: app name, your email. Audience: <Click>External</Click> (not Personal). Then <Click>Create</Click>.
            </Hint>
            <div>
              <Open href="https://console.cloud.google.com/auth/overview">Open Google Auth Platform</Open>
            </div>
          </Step>
          <Step n={4} title="Publish it">
            <Hint>
              <Click>Audience</Click> › <Click>Publish app</Click>. Without this, access stops after 7 days.
            </Hint>
            <div>
              <Open href="https://console.cloud.google.com/auth/audience">Open Audience</Open>
            </div>
          </Step>
          <Step n={5} title="Create the client, and give Google this address">
            <Hint>
              <Click>Create client</Click> › <Click>Web application</Click>. Paste the address under <Click>Authorized redirect URIs</Click>, then <Click>Create</Click>.
            </Hint>
            <CopyBox value={address} label="The address to give Google" />
            <div>
              <Open href="https://console.cloud.google.com/auth/clients">Open Clients</Open>
            </div>
          </Step>
          <Step n={6} title="Paste the Client ID and the Client secret">
            <Hint>Google shows the secret only once: copy it right away.</Hint>
            <Field name="id" label="Client ID" placeholder="…apps.googleusercontent.com" />
            <Field name="secret" label="Client secret" secret />
          </Step>
          <Step n={7} title="Check and save">
            <div>
              <SubmitButton pendingText="Checking with Google…">Check and save</SubmitButton>
            </div>
          </Step>
        </ol>
      )}
    </ActionForm>
      <div className="mt-6 border-t border-white/[0.07] pt-4">
        {meta ? <MetaHelp appId={appId} /> : <p className="text-[12.5px] leading-relaxed text-muted">The first time, Google may warn that the app isn&apos;t verified: continue anyway.</p>}
      </div>
    </section>
  );
}
