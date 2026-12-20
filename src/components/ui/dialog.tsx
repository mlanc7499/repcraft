"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function Dialog({ open, onOpenChange, title, description, children, className }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; className?: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/60 animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn("fixed left-1/2 top-1/2 z-[60] w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-surface p-5 shadow-2xl animate-fade-in outline-none", className)}
        >
          <DialogPrimitive.Title className="text-center text-[17px] font-semibold">{title}</DialogPrimitive.Title>
          {description && <DialogPrimitive.Description className="mt-1.5 text-center text-sm text-muted">{description}</DialogPrimitive.Description>}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type ConfirmOpts = { title: string; description?: React.ReactNode; confirmLabel?: string; cancelLabel?: string; destructive?: boolean };
type ConfirmFn = (o: ConfirmOpts) => Promise<boolean>;
const ConfirmCtx = React.createContext<ConfirmFn>(async () => false);

/** Promise-based confirmation dialogs: `const confirm = useConfirm(); if (await confirm({...}))` */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = React.useCallback<ConfirmFn>((o) => new Promise((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Dialog open={!!state} onOpenChange={(o) => !o && close(false)} title={state?.title ?? ""} description={state?.description}>
        <div className="mt-5 flex flex-col gap-2">
          <Button variant={state?.destructive ? "destructive" : "default"} onClick={() => close(true)} data-testid="confirm-ok">
            {state?.confirmLabel ?? "Confirm"}
          </Button>
          <Button variant="secondary" onClick={() => close(false)}>{state?.cancelLabel ?? "Cancel"}</Button>
        </div>
      </Dialog>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => React.useContext(ConfirmCtx);
