import { useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";

export function RevokeButton({ title, description, action, fields }: { title: string; description: string; action: string; fields: Record<string, string> }) {
  const fetcher = useFetcher();
  const [confirm, setConfirm] = useState(false);
  const busy = fetcher.state !== "idle";
  return (
    <>
      <Button type="button" variant="ghost" size="small" className="text-red-primary hover:bg-red-quaternary hover:text-red-primary" disabled={busy} onClick={() => setConfirm(true)}>
        {busy ? "Revoking…" : action}
      </Button>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-red-primary hover:bg-red-primary/90"
              onClick={() => {
                fetcher.submit(fields, { method: "post" });
                setConfirm(false);
              }}
            >
              {action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
