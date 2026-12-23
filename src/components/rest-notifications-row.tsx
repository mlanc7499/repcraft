"use client";
import * as React from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useSettings } from "@/store/settings";
import { disableRestNotifications, enableRestNotifications, notifySupport, type NotifySupport } from "@/lib/notify";

export function RestNotificationsRow() {
  const on = useSettings((s) => s.restNotifications);
  const [support, setSupport] = React.useState<NotifySupport>("ok");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setSupport(notifySupport()), []);
  const sub = support === "needs-home-screen" ? "Open Repcraft from your Home Screen to use this"
    : support === "unsupported" ? "Not supported in this browser"
    : "Notifies you when rest ends while the app is closed or the phone is locked";
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0"><div className="text-[15px]">Rest timer notifications</div><div className="text-[12px] text-muted" data-testid="rest-notify-sub">{sub}</div></div>
      <div className="shrink-0">
        <Switch checked={on} disabled={busy || (support !== "ok" && !on)} data-testid="rest-notify" onCheckedChange={async (v) => {
          setBusy(true);
          try {
            if (v) { await enableRestNotifications(); toast.success("Notifications on. You'll be alerted when rest ends."); }
            else await disableRestNotifications();
          } catch (e) {
            toast.error((e as Error).message);
          } finally { setBusy(false); }
        }} />
      </div>
    </div>
  );
}
