"use client";
import * as React from "react";
import { toast } from "sonner";
import { CloudOff, RefreshCw, UserRound } from "lucide-react";
import { Card } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { AccountSheet, type AccountMode } from "@/components/account-sheet";
import { useConfirm } from "@/components/ui/dialog";
import { deleteAccount, signOut, syncNow, useSync } from "@/lib/sync";
import { useNow } from "@/lib/hooks";
import { BodyDetailsForm } from "@/components/body-details-form";
import { getBodyDetails, hasBodyDetails, saveBodyDetails } from "@/lib/repo";

function ago(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export function AccountCard() {
  const [sheet, setSheet] = React.useState<AccountMode | null>(null);
  const [askBody, setAskBody] = React.useState(false);
  // The sheet sits outside the signed-in/signed-out views, so it isn't remounted (and the
  // recovery code isn't lost) when signing up switches the card to its signed-in view.
  return (
    <>
      <AccountCardBody openSheet={setSheet} />
      <AccountSheet open={!!sheet} mode={sheet ?? "signin"} onOpenChange={(v) => !v && setSheet(null)}
        onSignedIn={async () => {
          toast.success(sheet === "signup" ? "Account created. Your data is syncing." : "Signed in. Your data is syncing.");
          if (sheet === "signup" && !hasBodyDetails(await getBodyDetails())) setAskBody(true);
        }} />
      <Sheet open={askBody} onOpenChange={setAskBody} title="Your body details">
        <div className="px-4 pb-6">
          <p className="mb-4 text-[14px] text-muted">Used for calorie estimates. Saved to your account, so they follow you to other phones. All optional; change them any time in Profile.</p>
          <BodyDetailsForm initial={{}} onSave={async (b) => { await saveBodyDetails(b); setAskBody(false); toast.success("Saved"); }}
            secondary={<button className="w-full py-2 text-[15px] font-semibold text-accent" onClick={() => setAskBody(false)} data-testid="body-skip">Not now</button>} />
        </div>
      </Sheet>
    </>
  );
}

function AccountCardBody({ openSheet: setSheet }: { openSheet: (m: AccountMode) => void }) {
  const { account, status, error, skipped } = useSync();
  const [out, setOut] = React.useState(false);
  const confirm = useConfirm();
  const now = useNow(30_000, !!account);

  if (!account) {
    return (
      <Card className="p-4" data-testid="account-card">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><UserRound className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">Back up and sync</div>
            <p className="text-[13px] text-muted">Make a free account to keep your workouts safe and see them on any phone. Optional: the app works fully without one.</p>
          </div>
        </div>
        {error && <p className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => setSheet("signup")} data-testid="create-account">Create account</Button>
          <Button variant="secondary" onClick={() => setSheet("signin")} data-testid="sign-in">Sign in</Button>
        </div>
      </Card>
    );
  }

  const line = status === "syncing" ? "Syncing…"
    : status === "offline" ? "Offline. Will sync when you're back online."
    : status === "error" ? error
    : account.lastSync ? `Synced ${ago(account.lastSync, now)}` : "Not synced yet";

  return (
    <Card className="p-4" data-testid="account-card">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-[16px] font-bold uppercase text-accent-foreground">{account.username[0]}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold" data-testid="account-username">{account.username}</div>
          <div className={status === "error" ? "text-[13px] text-danger" : "text-[13px] text-muted"} data-testid="sync-status">
            {status === "offline" && <CloudOff className="mr-1 inline h-3.5 w-3.5" />}{line}
          </div>
        </div>
        <Button size="sm" variant="secondary" disabled={status === "syncing"} onClick={() => syncNow()} aria-label="Sync now" data-testid="sync-now">
          <RefreshCw className={status === "syncing" ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
        </Button>
      </div>
      {skipped > 0 && <p className="mt-2 text-[12px] text-muted">{skipped} photo{skipped > 1 ? "s are" : " is"} too large to sync and stay on this phone only.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setOut(true)} data-testid="sign-out">Sign out</Button>
        <Button variant="secondary" className="text-danger" data-testid="delete-account" onClick={async () => {
          if (!(await confirm({ title: "Delete your account?", description: "Your account and everything saved in it are permanently deleted from the server. The workouts on this phone stay here.", confirmLabel: "Delete account", destructive: true }))) return;
          try { await deleteAccount(); toast.success("Account deleted"); } catch (e) { toast.error((e as Error).message); }
        }}>Delete account</Button>
      </div>
      <Sheet open={out} onOpenChange={setOut} title="Sign out">
        <div className="space-y-3 px-5 pb-6 pt-1">
          <p className="text-[14px] text-muted">Everything is saved in your account. Sign in again any time to get it back.</p>
          <Button className="w-full" size="lg" data-testid="sign-out-keep" onClick={async () => { await signOut(false); setOut(false); toast.success("Signed out"); }}>
            Sign out, keep my data on this phone
          </Button>
          <Button variant="secondary" className="w-full text-danger" size="lg" data-testid="sign-out-erase" onClick={async () => { await signOut(true); location.reload(); }}>
            Sign out and erase this phone
          </Button>
          <p className="text-[12px] text-muted">Use “erase” on a shared or borrowed phone so the next person can&apos;t see your workouts.</p>
        </div>
      </Sheet>
    </Card>
  );
}
