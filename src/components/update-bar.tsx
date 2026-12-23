"use client";
import { ArrowDownToLine, Loader2, RefreshCw, X } from "lucide-react";
import { applyUpdate, useUpdate } from "@/lib/updates";

/** A bar across the top of the screen while an update is downloading or ready. */
export function UpdateBar() {
  const { state, dismissed } = useUpdate();
  if (state === "none" || dismissed) return null;
  const ready = state === "ready";
  return (
    <div className="fixed inset-x-0 top-0 z-[100] bg-accent text-accent-foreground shadow-lg" style={{ paddingTop: "env(safe-area-inset-top)" }} role="status" data-testid="update-bar">
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
        {ready ? <ArrowDownToLine className="h-5 w-5 shrink-0" /> : <Loader2 className="h-5 w-5 shrink-0 animate-spin" />}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[15px] font-bold">{ready ? "Update ready" : "Update available"}</div>
          <div className="text-[12px] opacity-90">{ready ? "Tap Update to get the new version of Repcraft." : "Downloading the new version. Keep the app open."}</div>
        </div>
        {ready && (
          <button onClick={applyUpdate} className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[14px] font-bold text-black active:opacity-80" data-testid="update-now">
            <RefreshCw className="h-4 w-4" /> Update
          </button>
        )}
        <button onClick={() => useUpdate.setState({ dismissed: true })} aria-label="Hide until next time" className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full opacity-80 active:bg-white/20">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
