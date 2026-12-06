import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { data } from "react-router";
import type { Route } from "./+types/authorize";
import { BrandWord } from "~/components/shell/brand-word";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { requireUser } from "~/server/auth/session.server";
import { envContext } from "~/server/context.server";
import { finishConsent, startConsent, type ConsentView } from "~/server/oauth/consent.server";

export const meta: Route.MetaFunction = () => [{ title: "Connect an app · j*b" }, { name: "robots", content: "noindex, nofollow" }];

export const headers: Route.HeadersFunction = ({ loaderHeaders }) => loaderHeaders;

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(envContext);
  const user = await requireUser(request, env);
  const { page, headers } = await startConsent(env, request);
  return data({ ...page, email: user.email }, { status: page.error ? 400 : 200, headers });
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.get(envContext);
  const user = await requireUser(request, env);
  const result = await finishConsent(env, request, user.id);
  if (result instanceof Response) return result;
  return data({ ...result, email: user.email }, { status: 400 });
}

const ACCESS_READ = ["See your tracked jobs and their status, notes and contacts", "See your stats and your CVs"];
const ACCESS_WRITE = ["Track new jobs and change status, stars and notes", "Score with Jev, within your monthly budget"];

function Consent({ consent, email }: { consent: ConsentView; email: string }) {
  const [write, setWrite] = useState(consent.wantsWrite);
  return (
    <form method="post" className="flex flex-col gap-6">
      <input type="hidden" name="handle" value={consent.handle} />
      {write && <input type="hidden" name="write" value="on" />}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[20px] font-medium leading-snug text-text-primary">Connect {consent.clientName} to your j*b account?</h1>
        <p className="text-[13.5px] text-text-tertiary">
          {consent.clientDomain ? (
            <>
              Published by <span className="font-medium text-text-primary">{consent.clientDomain}</span>.
            </>
          ) : (
            "This app named itself, so j*b can't verify who made it."
          )}{" "}
          Signed in as {email}.
        </p>
      </div>

      <div className="flex flex-col gap-3 border-y border-stroke-secondary py-4">
        <p className="text-[12.5px] text-text-tertiary">It will be able to</p>
        <ul className="flex flex-col gap-1.5 text-[13.5px] text-text-primary">
          {[...ACCESS_READ, ...(write ? ACCESS_WRITE : [])].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Switch label="Also allow changes" checked={write} onCheckedChange={setWrite} />
        <p className="text-[12.5px] text-text-tertiary">It can never delete anything, see your emails or change your settings.</p>
      </div>

      {consent.redirectIsLoopback ? (
        <p className="flex gap-2 text-[13px] text-accent-primary">
          <HugeiconsIcon icon={Alert02Icon} size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          This sends access to an app on your computer. Only continue if you just started connecting from it.
        </p>
      ) : (
        <p className="text-[13px] text-text-tertiary">
          Access is sent to <span className="font-medium text-text-primary">{consent.redirectHost}</span>.
        </p>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex justify-end gap-2">
          <Button type="submit" name="decision" value="deny" variant="ghost">
            Cancel
          </Button>
          <Button type="submit" name="decision" value="allow">
            Connect
          </Button>
        </div>
        <p className="text-right text-[12.5px] text-text-tertiary">You can disconnect it at any time in Settings.</p>
      </div>
    </form>
  );
}

export default function AuthorizePage({ loaderData, actionData }: Route.ComponentProps) {
  const page = actionData ?? loaderData;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 p-6 font-sans">
      <BrandWord word="hunt" size={36} />
      <main className="w-full max-w-[440px] border border-stroke-secondary bg-bg-primary p-6">
        {page.consent ? (
          <Consent consent={page.consent} email={page.email} />
        ) : (
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[17px] font-medium text-text-primary">Couldn't connect</h1>
            <p className="text-[13.5px] text-text-tertiary">{page.error}</p>
          </div>
        )}
      </main>
    </div>
  );
}
