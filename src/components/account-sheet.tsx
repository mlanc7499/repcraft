"use client";
import * as React from "react";
import { Check, Copy, Eye, EyeOff, KeyRound } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recover, signIn, signUp } from "@/lib/sync";
import { cn } from "@/lib/utils";

export type AccountMode = "signup" | "signin" | "recover";

function Field({ id, label, hint, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-muted">{label}</label>
      <Input id={id} {...p} />
      {hint && <p className="mt-1 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

function RecoveryCode({ code, onDone, isNew }: { code: string; onDone: () => void; isNew: boolean }) {
  const [copied, setCopied] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  return (
    <div className="space-y-4" data-testid="recovery-code-screen">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-warning/15 text-warning"><KeyRound className="h-5 w-5" /></span>
        <p className="text-[15px] leading-snug">
          {isNew ? "Your new recovery code. The old one no longer works." : "This is the only way back into your account if you forget your password."}{" "}
          <b>Save it somewhere safe now</b>: a password manager, a note, or a screenshot. You won&apos;t see it again.
        </p>
      </div>
      <div className="rounded-2xl bg-surface-2 py-4 text-center font-mono text-[22px] font-bold tracking-wider" data-testid="recovery-code">{code}</div>
      <Button variant="secondary" className="w-full" onClick={async () => { await navigator.clipboard?.writeText(code).catch(() => {}); setCopied(true); }}>
        {copied ? <><Check className="h-4 w-4" /> Copied</> : <><Copy className="h-4 w-4" /> Copy code</>}
      </Button>
      <label className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-[14px]">
        <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={saved} onChange={(e) => setSaved(e.target.checked)} data-testid="recovery-saved" />
        I saved my recovery code
      </label>
      <Button className="w-full" size="lg" disabled={!saved} onClick={onDone} data-testid="recovery-done">Done</Button>
    </div>
  );
}

/** Create account / sign in / forgot password, as a bottom sheet. */
export function AccountSheet({ open, onOpenChange, mode: initialMode, onSignedIn }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: AccountMode;
  onSignedIn?: () => void;
}) {
  const [mode, setMode] = React.useState<AccountMode>(initialMode);
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [password2, setPassword2] = React.useState("");
  const [code, setCode] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [newCode, setNewCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) { setMode(initialMode); setError(null); setPassword(""); setPassword2(""); setCode(""); setNewCode(null); }
  }, [open, initialMode]);

  const finish = () => { onOpenChange(false); onSignedIn?.(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if ((mode === "signup" || mode === "recover") && password !== password2) return setError("The passwords don't match.");
    setBusy(true);
    try {
      if (mode === "signup") setNewCode(await signUp(username, password));
      else if (mode === "recover") setNewCode(await recover(username, code, password));
      else { await signIn(username, password); finish(); }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const title = newCode ? "Save your recovery code" : mode === "signup" ? "Create account" : mode === "signin" ? "Sign in" : "Reset password";
  const pw = { type: show ? "text" : "password", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!newCode) onOpenChange(v); }} title={title}>
      <div className="overflow-y-auto px-5 pb-6 pt-2" data-testid="account-sheet">
        {newCode ? (
          <RecoveryCode code={newCode} isNew={mode === "recover"} onDone={finish} />
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            {mode === "signup" && (
              <p className="text-[14px] text-muted">Your workouts back up to your account and sync to any phone you sign in on. No email needed.</p>
            )}
            {mode === "recover" && (
              <p className="text-[14px] text-muted">Enter the recovery code you saved when you created your account.</p>
            )}
            <Field id="acct-user" label="Username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              value={username} onChange={(e) => setUsername(e.target.value)} hint={mode === "signup" ? "3–32 characters: letters, numbers, . _ or -" : undefined} required />
            {mode === "recover" && (
              <Field id="acct-code" label="Recovery code" placeholder="XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                value={code} onChange={(e) => setCode(e.target.value)} required />
            )}
            <div className="relative">
              <Field id="acct-pass" label={mode === "recover" ? "New password" : "Password"} {...pw}
                autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)}
                hint={mode !== "signin" ? "At least 8 characters" : undefined} required minLength={mode === "signin" ? undefined : 8} />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-3 top-[34px] text-muted">
                {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {mode !== "signin" && (
              <Field id="acct-pass2" label="Type it again" {...pw} autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required />
            )}
            {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-[14px] text-danger" role="alert" data-testid="account-error">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy} data-testid="account-submit">
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "signin" ? "Sign in" : "Reset password"}
            </Button>
            <div className={cn("flex text-[14px] font-semibold text-accent", mode === "signin" ? "justify-between" : "justify-center")}>
              {mode === "signin" && <button type="button" onClick={() => { setMode("recover"); setError(null); }}>Forgot password?</button>}
              {mode === "signin"
                ? <button type="button" onClick={() => { setMode("signup"); setError(null); }}>Create account</button>
                : <button type="button" onClick={() => { setMode("signin"); setError(null); }}>{mode === "signup" ? "I already have an account" : "Back to sign in"}</button>}
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}
