import { Add01Icon, Key01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { CopyBlock } from "~/components/ui/copy-block";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { shortDate } from "~/components/ui/terminal";
import { RevokeButton } from "./revoke-button";

type Scope = "read" | "write";
export interface ApiKeyView {
  id: string;
  name: string;
  hint: string;
  scope: Scope;
  lastUsedAt: string | null;
  createdAt: string;
}

const ACCESS = { read: "Read only", write: "Read and write" };
const label = "text-[12.5px] text-text-tertiary";

function NewKey({ origin }: { origin: string }) {
  const fetcher = useFetcher<{ token?: string; error?: string }>();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const busy = fetcher.state !== "idle";
  const token = open ? fetcher.data?.token : undefined;
  const close = () => {
    setOpen(false);
    setName("");
    setScope("read");
    fetcher.reset();
  };

  return (
    <>
      <Button type="button" variant="secondary" size="small" onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={Add01Icon} size={15} strokeWidth={1.5} />
        New key
      </Button>
      <Dialog open={open} onOpenChange={(next) => !next && close()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{token ? "Your new key" : "New API key"}</DialogTitle>
            <DialogDescription>{token ? "Copy it now. It's only shown once, and j*b stores just a fingerprint of it." : "For your own scripts on the REST API. To connect an AI app, use Connected apps instead: there's no key to copy."}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {token ? (
              <>
                <CopyBlock value={token} />
                <div className="flex flex-col gap-1.5">
                  <span className={label}>Try it</span>
                  <CopyBlock value={`curl ${origin}/api/v1/applications \\\n  -H "Authorization: Bearer ${token}"`} />
                </div>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className={label}>Name</span>
                  <Input value={name} maxLength={60} placeholder="Weekly report script" onChange={(e) => setName(e.target.value)} className="h-9 text-[13.5px]" />
                </label>
                <div className="flex flex-col gap-1.5">
                  <span className={label}>Access</span>
                  <Segmented label="Access" value={scope} onChange={setScope} options={[{ value: "read", label: ACCESS.read }, { value: "write", label: ACCESS.write }]} />
                  <p className="text-[12.5px] leading-relaxed text-text-tertiary">
                    {scope === "read"
                      ? "Can look up your applications, stats and CVs. Can't change anything."
                      : "Can also track jobs, change status, star and edit notes, and score with Jev within your monthly budget. It can't delete anything."}
                  </p>
                </div>
                {fetcher.data?.error && <p role="alert" className="text-[12.5px] text-red-primary">{fetcher.data.error}</p>}
              </>
            )}
          </DialogBody>
          <DialogFooter>
            {token ? (
              <Button type="button" onClick={close}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={close}>
                  Cancel
                </Button>
                <Button type="button" disabled={busy} onClick={() => fetcher.submit({ intent: "create-key", name, scope }, { method: "post" })}>
                  {busy ? "Creating…" : "Create key"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function KeyRow({ apiKey }: { apiKey: ApiKeyView }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <HugeiconsIcon icon={Key01Icon} size={18} strokeWidth={1.5} className="shrink-0 text-text-tertiary" />
        <div className="min-w-0">
          <p className="truncate font-medium text-text-primary">
            {apiKey.name}
            <span className="ml-2 font-mono text-[12px] font-normal text-text-tertiary">{apiKey.hint}</span>
          </p>
          <p className="mt-0.5 text-[13px] text-text-tertiary">
            {ACCESS[apiKey.scope]} · created {shortDate(apiKey.createdAt)} · {apiKey.lastUsedAt ? `last used ${shortDate(apiKey.lastUsedAt)}` : "never used"}
          </p>
        </div>
      </div>
      <RevokeButton
        title={`Revoke ${apiKey.name}?`}
        description="Anything using this key stops working straight away. This can't be undone."
        action="Revoke key"
        fields={{ intent: "revoke-key", id: apiKey.id }}
      />
    </li>
  );
}

export function ApiKeys({ keys, origin }: { keys: ApiKeyView[]; origin: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-lg text-[13.5px] leading-relaxed text-text-secondary">
          For your own scripts on the REST API at <span className="font-mono text-[12.5px]">{origin}/api/v1</span>. Keys don't work with MCP: AI apps connect above,
          without a key.
        </p>
        <NewKey origin={origin} />
      </div>
      {keys.length ? (
        <ul className="flex flex-col divide-y divide-stroke-secondary border-t border-stroke-secondary">
          {keys.map((k) => (
            <KeyRow key={k.id} apiKey={k} />
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-text-tertiary">No keys yet.</p>
      )}
    </div>
  );
}
