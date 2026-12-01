import { Add01Icon, CheckmarkCircle02Icon, Copy01Icon, Delete02Icon, Edit02Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { Link, useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { shortDate } from "~/components/ui/terminal";
import { cn } from "~/lib/cn";
import { CATEGORIES, categoryIcon } from "./category";

export const MAX_CV_NAME = 60;
export const MAX_CV_CATEGORY = 40;

export type CvTab = { id: string; name: string; category: string | null; isDefault: boolean; jobs: number; updatedAt: string };

const TAB = "flex h-9 shrink-0 cursor-pointer select-none items-center gap-2 px-3 text-[13.5px] font-medium transition-colors";

const details = (cv: CvTab) =>
  [
    cv.category ?? "No category",
    cv.isDefault && "Default",
    cv.jobs > 0 ? `Tailored for ${cv.jobs} ${cv.jobs === 1 ? "job" : "jobs"}` : "Not tailored for any job yet",
    `Updated ${shortDate(cv.updatedAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");

export function CvTabs({ cvs, current }: { cvs: CvTab[]; current: CvTab | null }) {
  return (
    <div className="flex flex-col">
      <nav aria-label="Your CVs" className="flex gap-1 overflow-x-auto border-b border-stroke-secondary pb-2">
        {cvs.map((cv) => {
          const active = cv.id === current?.id;
          return (
            <Link
              key={cv.id}
              to={`?cv=${cv.id}`}
              aria-current={active ? "page" : undefined}
              className={cn(TAB, active ? "bg-ink/[0.07] text-text-primary" : "text-text-tertiary hover:bg-ink/[0.04] hover:text-text-primary")}
            >
              <HugeiconsIcon icon={categoryIcon(cv.category)} size={16} strokeWidth={1.5} />
              <span className="max-w-48 truncate">{cv.name}</span>
            </Link>
          );
        })}
        <NewCvButton current={current} />
      </nav>
      {current && (
        <div className="flex min-h-10 items-center gap-1 pt-2">
          <p className="min-w-0 truncate text-[13px] text-text-tertiary">{details(current)}</p>
          <CvMenu cv={current} />
        </div>
      )}
    </div>
  );
}

function CvMenu({ cv }: { cv: CvTab }) {
  const fetcher = useFetcher();
  const [dialog, setDialog] = useState<"rename" | "duplicate" | "delete" | null>(null);
  const close = () => setDialog(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={`Manage ${cv.name}`} className="size-8 shrink-0">
            <HugeiconsIcon icon={MoreHorizontalIcon} size={16} strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <HugeiconsIcon icon={Edit02Icon} size={16} strokeWidth={1.5} />
            Rename or change category
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("duplicate")}>
            <HugeiconsIcon icon={Copy01Icon} size={16} strokeWidth={1.5} />
            Duplicate
          </DropdownMenuItem>
          {!cv.isDefault && (
            <DropdownMenuItem onSelect={() => fetcher.submit({ intent: "default" }, { method: "post" })}>
              <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} strokeWidth={1.5} />
              Make default
            </DropdownMenuItem>
          )}
          {!cv.isDefault && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDialog("delete")} className="text-red-primary [&>svg]:text-red-primary">
                <HugeiconsIcon icon={Delete02Icon} size={16} strokeWidth={1.5} />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "rename" && <CvDialog mode="rename" cv={cv} onClose={close} />}
      {dialog === "duplicate" && <CvDialog mode="duplicate" cv={cv} onClose={close} />}
      <Dialog open={dialog === "delete"} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-[17px] font-medium">Delete {cv.name}?</DialogTitle>
            <DialogDescription className="text-[13.5px] text-text-tertiary">
              Jobs that tailor from it switch to your default CV. CVs already tailored from it stay as they are.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="button" className="bg-red-primary hover:bg-red-primary/90" onClick={() => fetcher.submit({ intent: "delete-cv" }, { method: "post" })}>
              Delete CV
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NewCvButton({ current }: { current: CvTab | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(TAB, "text-text-tertiary hover:bg-ink/[0.04] hover:text-text-primary")}>
        <HugeiconsIcon icon={Add01Icon} size={16} strokeWidth={1.5} />
        New CV
      </button>
      {open && <CvDialog mode="new" cv={current} onClose={() => setOpen(false)} />}
    </>
  );
}

const COPY = {
  new: { title: "New CV", description: "A separate CV for a different kind of job, like one for tech and one for retail.", action: "Create CV" },
  duplicate: { title: "Duplicate CV", description: "A copy with everything in it, to change for a different kind of job.", action: "Duplicate" },
  rename: { title: "Rename CV", description: "The name is only for you. The category shows which kind of job it's for.", action: "Save" },
};

function CvDialog({ mode, cv, onClose }: { mode: keyof typeof COPY; cv: CvTab | null; onClose: () => void }) {
  const fetcher = useFetcher();
  const [name, setName] = useState(mode === "rename" ? (cv?.name ?? "") : mode === "duplicate" ? `${cv?.name} copy` : "");
  const [category, setCategory] = useState(mode === "new" ? "" : (cv?.category ?? ""));
  const [copy, setCopy] = useState(mode === "duplicate");
  const busy = fetcher.state !== "idle";
  const text = COPY[mode];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <fetcher.Form method="post" onSubmit={() => mode === "rename" && onClose()}>
          <input type="hidden" name="intent" value={mode === "rename" ? "rename" : "new-cv"} />
          <input type="hidden" name="copy" value={copy ? "1" : ""} />
          <DialogHeader>
            <DialogTitle className="text-[17px] font-medium">{text.title}</DialogTitle>
            <DialogDescription className="text-[13.5px] text-text-tertiary">{text.description}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] text-text-tertiary">Name</span>
              <Input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Retail CV" maxLength={MAX_CV_NAME} required autoFocus />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12.5px] text-text-tertiary">Category (optional)</span>
              <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-1">
                {CATEGORIES.map((c) => {
                  const active = c.label.toLowerCase() === category.trim().toLowerCase();
                  return (
                    <button
                      key={c.label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setCategory(active ? "" : c.label)}
                      className={cn(
                        "flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-[13px] font-medium transition-colors",
                        active ? "bg-ink/[0.07] text-text-primary" : "text-text-tertiary hover:bg-ink/[0.04] hover:text-text-primary",
                      )}
                    >
                      <HugeiconsIcon icon={c.icon} size={15} strokeWidth={1.5} />
                      {c.label}
                    </button>
                  );
                })}
              </div>
              <Input name="category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Or type your own" maxLength={MAX_CV_CATEGORY} />
            </div>
            {mode === "new" && cv && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] text-text-tertiary">Start from</span>
                <div role="radiogroup" aria-label="Start from" className="grid grid-cols-2 gap-1">
                  {[
                    { value: false, title: "Blank", sub: "Fill it in or import a PDF" },
                    { value: true, title: `A copy of ${cv.name}`, sub: "Keep what applies, change the rest" },
                  ].map((option) => (
                    <button
                      key={option.title}
                      type="button"
                      role="radio"
                      aria-checked={copy === option.value}
                      onClick={() => setCopy(option.value)}
                      className={cn(
                        "flex cursor-pointer flex-col items-start border px-3 py-2.5 text-left transition-colors",
                        copy === option.value ? "border-stroke-primary bg-ink/[0.06]" : "border-stroke-secondary hover:bg-ink/[0.04]",
                      )}
                    >
                      <span className="w-full truncate text-[13.5px] font-medium text-text-primary">{option.title}</span>
                      <span className="text-[12.5px] text-text-tertiary">{option.sub}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy ? "Saving…" : text.action}
            </Button>
          </DialogFooter>
        </fetcher.Form>
      </DialogContent>
    </Dialog>
  );
}
