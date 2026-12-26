"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { Cloud, Database, Download, FileJson, FileSpreadsheet, HardDrive, History, Moon, RotateCcw, Shield, Trash2, Upload, Heart, Link2, Palette, ChevronRight, HeartPulse } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle, Segmented } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import Link from "next/link";
import { AccountCard } from "@/components/account-card";
import { RestNotificationsRow } from "@/components/rest-notifications-row";
import { HABITS } from "@/lib/habits";
import type { HabitId } from "@/store/settings";
import { AppVersionRow } from "@/components/app-version-row";
import { getLook } from "@/lib/looks";
import { applyRelink, planRelink, type RelinkPlan } from "@/lib/relink";
import { useConfirm } from "@/components/ui/dialog";
import { useSettings, getSettingsSnapshot, DEFAULT_SETTINGS } from "@/store/settings";
import { createBackup, parseBackup, restoreBackup, snapshot, workoutsToCSV, type Backup, type ImportMode } from "@/lib/backup";
import { previewHevyCSV, commitHevyImport, type HevyImportPreview } from "@/lib/hevy-import";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/repo";
import { REST_PRESETS } from "@/lib/constants";
import { formatDuration } from "@/lib/units";
import { downloadBlob, readFileText } from "@/lib/utils";
import { cloudEnabled } from "@/lib/cloud";
import { activeWorkoutStore, editWorkoutStore } from "@/store/workout";

function Row({ label, children, sub }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0"><div className="text-[15px]">{label}</div>{sub && <div className="text-[12px] text-muted">{sub}</div>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const stamp = () => new Date().toISOString().slice(0, 10);

export default function SettingsPage() {
  const s = useSettings();
  const confirm = useConfirm();
  const jsonRef = React.useRef<HTMLInputElement>(null);
  const csvRef = React.useRef<HTMLInputElement>(null);
  const [pending, setPending] = React.useState<Backup | null>(null);
  const [hevy, setHevy] = React.useState<HevyImportPreview | null>(null);
  const [relink, setRelink] = React.useState<RelinkPlan | null>(null);
  const openRelink = async () => {
    const plan = await planRelink();
    if (!plan.links.length && !plan.borrows.length) toast.success("All your custom exercises are already as linked as they can be");
    else setRelink(plan);
  };
  const doRelink = async () => {
    if (!relink) return;
    setBusy(true);
    try {
      const r = await applyRelink(relink);
      toast.success(`Linked ${r.linked} exercise${r.linked === 1 ? "" : "s"} to the library${r.borrowed ? `, added pictures to ${r.borrowed}` : ""}`);
      setRelink(null);
    } finally { setBusy(false); }
  };
  const [busy, setBusy] = React.useState(false);
  const [includePhotos, setIncludePhotos] = React.useState(true);
  const snapshots = useLiveQuery(() => db.backups.orderBy("createdAt").reverse().toArray(), []);
  const counts = useLiveQuery(async () => ({
    workouts: await db.workouts.count(), routines: await db.routines.count(), custom: await db.exercises.filter((e) => !!e.custom).count(),
    measurements: await db.measurements.count(), photos: await db.photos.count(),
  }), []);
  const [storage, setStorage] = React.useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  React.useEffect(() => {
    (async () => {
      const est = await navigator.storage?.estimate?.().catch(() => undefined);
      const persisted = await navigator.storage?.persisted?.().catch(() => undefined);
      setStorage({ usage: est?.usage, quota: est?.quota, persisted });
    })();
  }, [snapshots]);

  const exportJSON = async () => {
    setBusy(true);
    try {
      const b = await createBackup({ includePhotos, settings: getSettingsSnapshot() as unknown as Record<string, unknown> });
      downloadBlob(new Blob([JSON.stringify(b)], { type: "application/json" }), `repcraft-backup-${stamp()}.json`);
      toast.success("Backup exported");
    } finally { setBusy(false); }
  };
  const exportCSV = async () => {
    const [ws, exs] = await Promise.all([db.workouts.toArray(), db.exercises.toArray()]);
    const names = new Map(exs.map((e) => [e.id, e.name]));
    downloadBlob(new Blob([workoutsToCSV(ws, (id) => names.get(id) ?? id)], { type: "text/csv" }), `repcraft-workouts-${stamp()}.csv`);
    toast.success(`Exported ${ws.length} workouts as CSV`);
  };
  const onJSON = async (f?: File) => {
    if (!f) return;
    const r = parseBackup(await readFileText(f));
    if (!r.ok) return toast.error(r.error);
    setPending(r.backup);
  };
  const doRestore = async (mode: ImportMode) => {
    if (!pending) return;
    if (mode === "replace" && !(await confirm({ title: "Replace all data?", description: "Everything currently on this device is replaced by the backup. A safety snapshot is saved first so you can undo.", confirmLabel: "Replace", destructive: true }))) return;
    setBusy(true);
    try {
      const res = await restoreBackup(pending, mode);
      if (pending.data.settings) s.set({ ...DEFAULT_SETTINGS, ...(pending.data.settings as object) });
      toast.success(`Imported ${res.workouts} workouts, ${res.routines} routines, ${res.measurements} measurements${res.skipped ? ` (${res.skipped} older duplicates skipped)` : ""}`);
      setPending(null);
    } catch (e) { toast.error(`Import failed – nothing was changed (${(e as Error).message})`); } finally { setBusy(false); }
  };
  const onCSV = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { setHevy(await previewHevyCSV(await readFileText(f))); } finally { setBusy(false); }
  };
  const commitHevy = async () => {
    if (!hevy) return;
    setBusy(true);
    try {
      const r = await commitHevyImport(hevy);
      toast.success(`Imported ${r.workouts} workouts${r.exercises ? ` and created ${r.exercises} custom exercises` : ""}`);
      setHevy(null);
    } catch (e) { toast.error(`Import failed – nothing was changed (${(e as Error).message})`); } finally { setBusy(false); }
  };
  const restoreSnapshot = async (json: string, when: number) => {
    if (!(await confirm({ title: "Restore this snapshot?", description: `Replaces current data with the snapshot from ${new Date(when).toLocaleString()}. Current data is snapshotted first.`, confirmLabel: "Restore", destructive: true }))) return;
    const r = parseBackup(json);
    if (!r.ok) return toast.error(r.error);
    await restoreBackup(r.backup, "replace");
    toast.success("Snapshot restored");
  };
  const wipe = async () => {
    if (!(await confirm({ title: "Delete ALL data?", description: "Workouts, routines, measurements, photos and custom exercises will be erased from this device. Export a backup first if you might want it back.", confirmLabel: "Erase everything", destructive: true }))) return;
    if (!(await confirm({ title: "Are you absolutely sure?", description: "This cannot be undone.", confirmLabel: "Yes, erase", destructive: true }))) return;
    await db.delete();
    activeWorkoutStore.getState().discard();
    editWorkoutStore.getState().discard();
    localStorage.clear();
    location.href = location.pathname.replace(/settings\/?$/, "");
  };

  const mb = (n?: number) => (n == null ? "?" : `${(n / 1024 / 1024).toFixed(1)} MB`);

  return (
    <>
      <PageHeader title="Settings" back />
      <PageBody>
        <SectionTitle className="mt-2">Account</SectionTitle>
        <AccountCard />

        <SectionTitle>Units</SectionTitle>
        <Card className="divide-y divide-border">
          <Row label="Weight"><Segmented className="w-36" value={s.weightUnit} onChange={(v) => s.set({ weightUnit: v })} options={[{ value: "kg", label: "kg" }, { value: "lbs", label: "lbs" }]} /></Row>
          <Row label="Distance"><Segmented className="w-36" value={s.distanceUnit} onChange={(v) => s.set({ distanceUnit: v })} options={[{ value: "km", label: "km" }, { value: "mi", label: "miles" }]} /></Row>
          <Row label="Body measurements"><Segmented className="w-36" value={s.lengthUnit} onChange={(v) => s.set({ lengthUnit: v })} options={[{ value: "cm", label: "cm" }, { value: "in", label: "in" }]} /></Row>
        </Card>

        <SectionTitle>Appearance</SectionTitle>
        <Card className="divide-y divide-border">
          <Link href="/settings/appearance" className="flex items-center gap-3 px-4 py-3 active:bg-surface-2" data-testid="customize-app"><Palette className="h-5 w-5 text-accent" /><div className="flex-1"><div className="text-[15px]">Customize your app</div><div className="text-[12px] text-muted">{getLook(s.look).name} look · colors, fonts, corners</div></div><ChevronRight className="h-4 w-4 text-muted" /></Link>
          <Row label="Body map figure" sub="On Stats. Auto follows the sex in your body details"><Segmented className="w-48" value={s.bodyFigure} onChange={(v) => s.set({ bodyFigure: v })} options={[{ value: "auto", label: "Auto" }, { value: "male", label: "Male" }, { value: "female", label: "Female" }]} /></Row>
          <Row label="First day of week"><Segmented className="w-36" value={String(s.weekStartsOn) as "0" | "1"} onChange={(v) => s.set({ weekStartsOn: Number(v) as 0 | 1 })} options={[{ value: "1", label: "Mon" }, { value: "0", label: "Sun" }]} /></Row>
        </Card>

        <SectionTitle>Workout</SectionTitle>
        <Card className="divide-y divide-border">
          <Row label="Default rest timer">
            <Select aria-label="Default rest timer" className="h-9 w-32 text-[14px]" value={s.defaultRestSeconds} onChange={(e) => s.set({ defaultRestSeconds: Number(e.target.value) })}>
              {REST_PRESETS.map((r) => <option key={r} value={r}>{r === 0 ? "Off" : formatDuration(r)}</option>)}
            </Select>
          </Row>
          <RestNotificationsRow />
          <Row label="Timer sound" sub="Plays when rest is over (app must be open)"><Switch checked={s.timerSound} onCheckedChange={(v) => s.set({ timerSound: v })} /></Row>
          <Row label="Form cues" sub="A short coaching cue under each exercise while you log"><Switch checked={s.showCues} onCheckedChange={(v) => s.set({ showCues: v })} data-testid="cues-toggle" /></Row>
          <Row label="Next-set targets" sub="Suggests weight and reps from your last session"><Switch checked={s.showSuggestions} onCheckedChange={(v) => s.set({ showSuggestions: v })} data-testid="suggest-toggle" /></Row>
          <Row label="Calorie estimates" sub="Rough estimate on finished workouts, from your body details"><Switch checked={s.showCalories} onCheckedChange={(v) => s.set({ showCalories: v })} data-testid="calories-toggle" /></Row>
          {s.showCalories && <Row label="Usual effort" sub="Vigorous: heavy sets, short rests"><Segmented className="w-44" value={s.calorieEffort} onChange={(v) => s.set({ calorieEffort: v })} options={[{ value: "moderate", label: "Moderate" }, { value: "vigorous", label: "Vigorous" }]} /></Row>}
          <Link href="/settings/health" className="flex items-center gap-3 px-4 py-3 active:bg-surface-2" data-testid="apple-health"><HeartPulse className="h-5 w-5 text-danger" /><div className="flex-1"><div className="text-[15px]">Apple Health</div><div className="text-[12px] text-muted">{s.healthShortcut ? "On · via Shortcuts" : "Send workouts to Health and Fitness"}</div></div><ChevronRight className="h-4 w-4 text-muted" /></Link>
          <Row label="Haptics & vibration" sub="Where the device supports it"><Switch checked={s.vibration} onCheckedChange={(v) => s.set({ vibration: v })} /></Row>
          <Row label="Keep screen awake" sub="During an active workout"><Switch checked={s.keepAwake} onCheckedChange={(v) => s.set({ keepAwake: v })} /></Row>
        </Card>

        <SectionTitle>Daily habits</SectionTitle>
        <Card className="divide-y divide-border" id="habits">
          {(Object.keys(HABITS) as HabitId[]).map((h) => (
            <Row key={h} label={HABITS[h].name} sub={h === "protein" ? "Ticks itself when your food log reaches the protein target" : h === "calories" ? "Ticks itself when you're within 10% of your calorie target" : "Tap to tick it off each day"}>
              <Switch data-testid={`habit-toggle-${h}`} checked={s.habits.includes(h)} onCheckedChange={(v) => s.set({ habits: v ? [...s.habits, h] : s.habits.filter((x) => x !== h) })} />
            </Row>
          ))}
          {s.habits.includes("water") && <Row label="Water target"><Select aria-label="Water target" className="h-9 w-28 text-[14px]" value={s.waterTargetL} onChange={(e) => s.set({ waterTargetL: Number(e.target.value) })}>{[1.5, 2, 2.5, 3, 3.5, 4, 5].map((l) => <option key={l} value={l}>{l} L</option>)}</Select></Row>}
          {s.habits.includes("steps") && <Row label="Step target"><Select aria-label="Step target" className="h-9 w-28 text-[14px]" value={s.stepTarget} onChange={(e) => s.set({ stepTarget: Number(e.target.value) })}>{[5000, 6000, 7000, 8000, 10000, 12000, 15000].map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}</Select></Row>}
        </Card>

        <SectionTitle>Backup & export</SectionTitle>
        <Card className="divide-y divide-border">
          <Row label="Include progress photos in JSON backup" sub="Makes the file larger"><Switch checked={includePhotos} onCheckedChange={setIncludePhotos} /></Row>
          <button onClick={exportJSON} disabled={busy} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="export-json"><FileJson className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Export full backup (JSON)</div><div className="text-[12px] text-muted">Everything: workouts, routines, exercises, body data, settings</div></div></button>
          <button onClick={exportCSV} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="export-csv"><FileSpreadsheet className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Export workouts (CSV)</div><div className="text-[12px] text-muted">One row per set – opens in Excel, Sheets, Numbers</div></div></button>
          <Row label="Automatic daily snapshot" sub="Keeps the last 7 on this device"><Switch checked={s.autoBackup} onCheckedChange={(v) => s.set({ autoBackup: v })} /></Row>
        </Card>

        <SectionTitle>Import</SectionTitle>
        <Card className="divide-y divide-border">
          <button onClick={() => jsonRef.current?.click()} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2"><Upload className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Restore from backup (JSON)</div><div className="text-[12px] text-muted">Validated before anything is written</div></div></button>
          <button onClick={() => csvRef.current?.click()} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="import-hevy"><Download className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Import Hevy workout history (CSV)</div><div className="text-[12px] text-muted">In Hevy: Profile → Settings → Export &amp; Import Data → Export Workouts</div></div></button>
          <button onClick={openRelink} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="relink-exercises"><Link2 className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Link custom exercises to the library</div><div className="text-[12px] text-muted">Gives imported exercises pictures and instructions</div></div></button>
        </Card>
        <input ref={jsonRef} type="file" accept="application/json,.json" hidden onChange={(e) => { onJSON(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { onCSV(e.target.files?.[0]); e.target.value = ""; }} data-testid="hevy-file" />

        <SectionTitle action={<button className="text-[13px] font-semibold text-accent" onClick={async () => { await snapshot("manual"); toast.success("Snapshot saved"); }}>Snapshot now</button>}>Local snapshots</SectionTitle>
        <Card className="divide-y divide-border">
          {!snapshots?.length && <p className="p-4 text-center text-sm text-muted">No snapshots yet. One is made automatically each day you use the app, and before every import.</p>}
          {snapshots?.map((b) => (
            <div key={b.id} className="flex items-center gap-3 px-4 py-2.5">
              <History className="h-4 w-4 text-muted" />
              <div className="min-w-0 flex-1"><div className="text-[14px]">{new Date(b.createdAt).toLocaleString()}</div><div className="text-[12px] text-muted">{b.reason} · {mb(b.sizeBytes)}</div></div>
              <button aria-label="Download snapshot" className="p-2 text-muted" onClick={() => downloadBlob(new Blob([b.json], { type: "application/json" }), `repcraft-snapshot-${new Date(b.createdAt).toISOString().slice(0, 10)}.json`)}><Download className="h-4 w-4" /></button>
              <button aria-label="Restore snapshot" className="p-2 text-accent" onClick={() => restoreSnapshot(b.json, b.createdAt)}><RotateCcw className="h-4 w-4" /></button>
            </div>
          ))}
        </Card>

        <SectionTitle>Storage</SectionTitle>
        <Card className="divide-y divide-border">
          <Row label="On this device" sub={counts ? `${counts.workouts} workouts · ${counts.routines} routines · ${counts.custom} custom exercises · ${counts.measurements} measurements · ${counts.photos} photos` : ""}><HardDrive className="h-5 w-5 text-muted" /></Row>
          <Row label="Space used" sub={storage.quota ? `of ${mb(storage.quota)} available` : undefined}><span className="text-[14px] tabular text-muted">{mb(storage.usage)}</span></Row>
          <Row label="Protected from automatic cleanup" sub={storage.persisted ? "The browser will keep your data" : "Install to Home Screen for the strongest protection, and export backups regularly"}>
            {storage.persisted ? <Shield className="h-5 w-5 text-success" /> : <Button size="sm" variant="secondary" onClick={async () => { const ok = await navigator.storage?.persist?.(); setStorage((x) => ({ ...x, persisted: !!ok })); toast(ok ? "Storage is now persistent" : "The browser declined – install the app to your Home Screen"); }}>Request</Button>}
          </Row>
        </Card>

        <SectionTitle>Cloud & social</SectionTitle>
        <Card className="divide-y divide-border">
          <Link href="/social" className="flex items-center gap-3 px-4 py-3"><Cloud className="h-5 w-5 text-accent" /><div><div className="text-[15px]">Cloud sync & friends</div><div className="text-[12px] text-muted">{cloudEnabled ? "Configured – sign in to sync" : "Optional – not configured (everything works offline without it)"}</div></div></Link>
        </Card>

        <SectionTitle>App</SectionTitle>
        <Card>
          <AppVersionRow />
        </Card>

        <SectionTitle>Danger zone</SectionTitle>
        <Card className="divide-y divide-border">
          <button onClick={async () => { await ensureSeeded(); toast.success("Exercise library verified"); }} className="flex w-full items-center gap-3 px-4 py-3 text-left"><Database className="h-5 w-5 text-muted" /><span className="text-[15px]">Repair exercise library</span></button>
          <button onClick={wipe} className="flex w-full items-center gap-3 px-4 py-3 text-left text-danger" data-testid="wipe"><Trash2 className="h-5 w-5" /><span className="text-[15px]">Delete all data</span></button>
        </Card>

        <div className="mt-8 flex flex-col items-center gap-1 text-center text-[12px] text-muted">
          <Heart className="h-4 w-4 text-danger" />
          <div>Repcraft 1.0 · Free forever. No subscriptions, no ads, no limits.</div>
          <div>Exercise data: free-exercise-db (public domain). Icons: Lucide (ISC).</div>
          <div><Moon className="mr-1 inline h-3 w-3" />Your data never leaves this device unless you export it or enable cloud sync.</div>
        </div>
      </PageBody>

      <Sheet open={!!pending} onOpenChange={(o) => !o && setPending(null)} title="Restore Backup">
        {pending && (
          <div className="space-y-3 px-4 pb-6">
            <p className="text-[14px] text-muted">Backup from {new Date(pending.exportedAt).toLocaleString()} contains:</p>
            <ul className="rounded-2xl bg-surface-2 p-4 text-[14px]">
              <li>{pending.data.workouts.length} workouts</li>
              <li>{pending.data.routines.length} routines in {pending.data.folders.length} folders</li>
              <li>{pending.data.exercises.filter((e) => e.custom).length} custom exercises</li>
              <li>{pending.data.measurements.length} measurements, {pending.data.photos.length} photos</li>
            </ul>
            <Button className="w-full" disabled={busy} onClick={() => doRestore("merge")} data-testid="restore-merge">Merge with my data</Button>
            <Button className="w-full" variant="destructive" disabled={busy} onClick={() => doRestore("replace")}>Replace my data</Button>
            <p className="text-center text-[12px] text-muted">Merge keeps the newest version of any item that exists in both. A safety snapshot is created before either option.</p>
          </div>
        )}
      </Sheet>

      <Sheet open={!!relink} onOpenChange={(o) => !o && setRelink(null)} title="Link to Library">
        {relink && (
          <div className="space-y-3 px-4 pb-6" data-testid="relink-preview">
            {relink.links.length > 0 && (
              <div className="rounded-2xl bg-surface-2 p-4 text-[14px]">
                <p className="mb-2 font-semibold">Merge into the library exercise ({relink.links.length})</p>
                <ul className="space-y-1">{relink.links.map((l) => <li key={l.custom.id}>{l.custom.name} <span className="text-muted">→</span> {l.to.name}</li>)}</ul>
              </div>
            )}
            {relink.borrows.length > 0 && (
              <div className="rounded-2xl bg-surface-2 p-4 text-[14px]">
                <p className="mb-2 font-semibold">Keep, but add pictures from ({relink.borrows.length})</p>
                <ul className="space-y-1">{relink.borrows.map((b) => <li key={b.custom.id}>{b.custom.name} <span className="text-muted">←</span> {b.from.name}</li>)}</ul>
              </div>
            )}
            <p className="text-[12px] text-muted">Your history moves with each exercise. A snapshot is saved first, so you can undo this from Local snapshots.</p>
            <Button className="w-full" disabled={busy} onClick={doRelink} data-testid="confirm-relink">Link {relink.links.length + relink.borrows.length} exercises</Button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!hevy} onOpenChange={(o) => !o && setHevy(null)} title="Import Workouts">
        {hevy && (
          <div className="space-y-3 px-4 pb-6">
            {hevy.errors.length > 0 && <div className="rounded-2xl bg-danger/10 p-3 text-[14px] text-danger">{hevy.errors.map((e) => <div key={e}>{e}</div>)}</div>}
            <ul className="rounded-2xl bg-surface-2 p-4 text-[14px]" data-testid="hevy-preview">
              <li><b>{hevy.workouts.length}</b> workouts to import ({hevy.rows} rows read)</li>
              <li>{hevy.matchedExercises} exercises matched to the library</li>
              <li>{hevy.newExercises.length} new custom exercises will be created</li>
              {hevy.duplicates > 0 && <li>{hevy.duplicates} workouts already imported – skipped</li>}
            </ul>
            {hevy.newExercises.length > 0 && <p className="text-[12px] text-muted">New: {hevy.newExercises.slice(0, 12).map((e) => e.name).join(", ")}{hevy.newExercises.length > 12 ? "…" : ""}. You can edit their muscle groups later.</p>}
            <Button className="w-full" disabled={busy || !hevy.workouts.length} onClick={commitHevy} data-testid="confirm-import">Import {hevy.workouts.length} workouts</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
