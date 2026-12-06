import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useFetcher } from "react-router";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { SideBlock } from "~/components/ui/side-block";
import { categoryIcon } from "./category";

type CvOption = { id: string; name: string; category: string | null; isDefault: boolean };

function CvRow({ cv }: { cv: CvOption }) {
  return (
    <>
      <span className="grid size-8 shrink-0 place-items-center bg-ink/[0.05] text-text-secondary">
        <HugeiconsIcon icon={categoryIcon(cv.category)} size={17} strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[14px] font-medium text-text-primary">{cv.name}</span>
        <span className="block truncate text-[12.5px] text-text-tertiary">{[cv.category ?? "No category", cv.isDefault && "Default"].filter(Boolean).join(" · ")}</span>
      </span>
    </>
  );
}

export function SourcePicker({ cvs, value }: { cvs: CvOption[]; value: string | null }) {
  const fetcher = useFetcher();
  if (cvs.length < 2) return null;
  const chosen = String(fetcher.formData?.get("cvId") ?? value ?? "");
  const current = cvs.find((cv) => cv.id === chosen) ?? cvs[0];
  return (
    <SideBlock title="Tailor from">
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full cursor-pointer items-center gap-3 border border-stroke-secondary px-2.5 py-2 transition-colors hover:border-stroke-primary">
          <CvRow cv={current} />
          <HugeiconsIcon icon={ArrowDown01Icon} size={16} strokeWidth={1.5} className="shrink-0 text-text-tertiary" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
          {cvs.map((cv) => (
            <DropdownMenuItem key={cv.id} onSelect={() => cv.id !== current.id && fetcher.submit({ intent: "cv", cvId: cv.id }, { method: "post" })} className="gap-3 py-1.5">
              <CvRow cv={cv} />
              {cv.id === current.id && <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={1.5} />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-[12.5px] text-text-tertiary">The next tailoring run rewrites this CV.</p>
    </SideBlock>
  );
}
