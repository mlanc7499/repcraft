"use client";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { BUILD_ID, applyUpdate, checkForUpdate, useUpdate } from "@/lib/updates";

export function AppVersionRow() {
  const { state, checking } = useUpdate();
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <div className="text-[15px]">Version</div>
        <div className="font-mono text-[12px] text-muted" data-testid="app-version">{BUILD_ID}</div>
      </div>
      {state === "ready" ? (
        <button onClick={applyUpdate} className="rounded-full bg-accent px-3.5 py-1.5 text-[14px] font-semibold text-accent-foreground">Update now</button>
      ) : (
        <button disabled={checking || state === "downloading"} data-testid="check-updates"
          onClick={async () => { useUpdate.setState({ dismissed: false }); if (!(await checkForUpdate())) toast.success("You have the latest version"); }}
          className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3.5 py-1.5 text-[14px] font-semibold text-accent disabled:opacity-60">
          <RefreshCw className={checking || state === "downloading" ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          {state === "downloading" ? "Downloading…" : "Check for updates"}
        </button>
      )}
    </div>
  );
}
