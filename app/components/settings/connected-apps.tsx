import { PlugSocketIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { CopyBlock } from "~/components/ui/copy-block";
import { Segmented } from "~/components/ui/segmented";
import { shortDate } from "~/components/ui/terminal";
import { RevokeButton } from "./revoke-button";

export interface ConnectedApp {
  id: string;
  clientName: string;
  clientDomain: string | null;
  access: "read" | "write";
  createdAt: string;
}

interface Setup {
  label: string;
  snippet: (url: string) => string;
  steps: string;
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

const CLIENTS = {
  claude: {
    label: "Claude Code",
    snippet: (url) => `claude mcp add --transport http j0b ${url} && claude mcp login j0b`,
    steps: "Paste it in a terminal in your project. Your browser opens to sign in and approve. Add --scope user after add to use it in every project.",
  },
  claudeApp: {
    label: "Claude app",
    snippet: (url) => url,
    steps: "In claude.ai or Claude desktop, open Settings → Connectors, add a custom connector with this URL, then connect and sign in.",
  },
  cursor: {
    label: "Cursor",
    snippet: (url) => json({ mcpServers: { j0b: { url } } }),
    steps: "Add it to ~/.cursor/mcp.json (or .cursor/mcp.json for one project), then enable j0b in Cursor's MCP settings and sign in.",
  },
  vscode: {
    label: "VS Code",
    snippet: (url) => json({ servers: { j0b: { type: "http", url } } }),
    steps: "Add it to .vscode/mcp.json, run MCP: List Servers from the Command Palette, start j0b and sign in.",
  },
  codex: {
    label: "Codex",
    snippet: (url) => `[mcp_servers.j0b]\nurl = "${url}"`,
    steps: "Add it to ~/.codex/config.toml, then run codex mcp login j0b and sign in.",
  },
  other: {
    label: "Other apps",
    snippet: (url) => url,
    steps: "Any app that supports remote MCP servers with OAuth: add this URL and sign in when it asks.",
  },
} satisfies Record<string, Setup>;

type Client = keyof typeof CLIENTS;

function HowToConnect({ origin }: { origin: string }) {
  const [client, setClient] = useState<Client>("claude");
  const setup = CLIENTS[client];
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <Segmented label="Connect from" value={client} onChange={setClient} options={Object.entries(CLIENTS).map(([value, c]) => ({ value: value as Client, label: c.label }))} />
      </div>
      <CopyBlock value={setup.snippet(`${origin}/mcp`)} />
      <p className="text-[12.5px] leading-relaxed text-text-tertiary">{setup.steps}</p>
    </div>
  );
}

export function ConnectedApps({ apps, origin }: { apps: ConnectedApp[]; origin: string }) {
  return (
    <div className="flex flex-col gap-5">
      <HowToConnect origin={origin} />
      {apps.length ? (
        <ul className="flex flex-col divide-y divide-stroke-secondary border-t border-stroke-secondary">
          {apps.map((app) => (
            <li key={app.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <HugeiconsIcon icon={PlugSocketIcon} size={18} strokeWidth={1.5} className="shrink-0 text-text-tertiary" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-text-primary">
                    {app.clientName}
                    {app.clientDomain && <span className="ml-2 text-[12.5px] font-normal text-text-tertiary">{app.clientDomain}</span>}
                  </p>
                  <p className="mt-0.5 text-[13px] text-text-tertiary">
                    {app.access === "write" ? "Can read and make changes" : "Read only"} · connected {shortDate(app.createdAt)}
                  </p>
                </div>
              </div>
              <RevokeButton
                title={`Disconnect ${app.clientName}?`}
                description="It loses access straight away and has to ask again to reconnect."
                action="Disconnect"
                fields={{ intent: "revoke-grant", id: app.id }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-text-tertiary">No apps connected yet.</p>
      )}
    </div>
  );
}
