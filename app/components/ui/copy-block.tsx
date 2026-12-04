import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { Button } from "./button";

export function CopyBlock({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {});
  return (
    <div className="relative border border-stroke-secondary bg-ink/[0.03]">
      <pre className="overflow-x-auto whitespace-pre px-3 py-2.5 pr-20 font-mono text-[12px] leading-relaxed text-text-primary">{value}</pre>
      <Button type="button" variant="ghost" size="tiny" className="absolute right-1.5 top-1.5" onClick={copy}>
        <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} size={14} strokeWidth={1.5} />
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
