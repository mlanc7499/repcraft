"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** iOS-style bottom sheet (Radix Dialog). `full` makes it a full-height modal. */
export function Sheet({
  open, onOpenChange, title, children, full, className, description, headerRight,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title?: React.ReactNode;
  description?: string;
  children: React.ReactNode;
  full?: boolean;
  className?: string;
  headerRight?: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-lg flex-col rounded-t-3xl bg-surface pb-safe animate-slide-up outline-none",
            full ? "top-[max(env(safe-area-inset-top),12px)]" : "max-h-[88dvh]",
            className,
          )}
        >
          <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-surface-3" />
          <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-2">
            <DialogPrimitive.Close className="-ml-1 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="Close">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
            <DialogPrimitive.Title className="flex-1 truncate text-center text-[17px] font-semibold">{title}</DialogPrimitive.Title>
            <div className="flex min-w-9 justify-end">{headerRight}</div>
          </div>
          {description && <DialogPrimitive.Description className="px-5 text-sm text-muted">{description}</DialogPrimitive.Description>}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Action sheet: a list of large tap targets. */
export function ActionSheet({
  open, onOpenChange, title, actions,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title?: string;
  actions: { label: string; icon?: React.ReactNode; onClick: () => void; destructive?: boolean; hidden?: boolean }[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title}>
      <div className="px-3 pb-4">
        {actions.filter((a) => !a.hidden).map((a) => (
          <button
            key={a.label}
            onClick={() => { onOpenChange(false); a.onClick(); }}
            className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-[16px] hover:bg-surface-2 active:bg-surface-2", a.destructive && "text-danger")}
          >
            <span className="grid w-6 place-items-center">{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
