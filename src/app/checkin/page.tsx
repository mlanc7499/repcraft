"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Card, SectionTitle, Segmented } from "@/components/ui/misc";
import { CompareSlider } from "@/components/compare-slider";
import { db } from "@/lib/db";
import { addMeasurement, addPhoto, bodyweightOn } from "@/lib/repo";
import { checkInDue, compareTarget, saveCheckIn } from "@/lib/habits";
import { formatWeight, fromDisplayWeight, toDisplayWeight } from "@/lib/units";
import type { CheckIn } from "@/lib/types";
import { useSettings } from "@/store/settings";
import { fmtDate, resizeImage } from "@/lib/utils";

const POSES = ["Front", "Side", "Back"] as const;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function usePhotoUrl(id: string | undefined) {
  const p = useLiveQuery(() => (id ? db.photos.get(id) : undefined), [id]);
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    if (!p?.blob) { setUrl(undefined); return; }
    const u = URL.createObjectURL(p.blob); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [p]);
  return url;
}

function Compare({ a, b }: { a: CheckIn; b: CheckIn }) {
  const { weightUnit } = useSettings();
  const [pose, setPose] = React.useState(0);
  const poses = Math.max(a.photoIds.length, b.photoIds.length);
  const before = usePhotoUrl(a.photoIds[Math.min(pose, a.photoIds.length - 1)]);
  const after = usePhotoUrl(b.photoIds[Math.min(pose, b.photoIds.length - 1)]);
  const weeks = Math.round((b.date - a.date) / (7 * 86_400_000));
  const dw = a.weightKg && b.weightKg ? b.weightKg - a.weightKg : null;
  return (
    <Card className="p-4" data-testid="checkin-compare">
      <div className="mb-3 flex items-baseline justify-between">
        <div className="text-[15px] font-semibold">{weeks} week{weeks === 1 ? "" : "s"} apart</div>
        {dw !== null && <div className="text-[14px] tabular" data-testid="checkin-weight-change">{dw > 0 ? "+" : dw < 0 ? "−" : ""}{formatWeight(Math.abs(dw), weightUnit)}</div>}
      </div>
      {poses > 1 && <Segmented className="mb-3" value={String(pose)} onChange={(v) => setPose(Number(v))} options={Array.from({ length: poses }, (_, i) => ({ value: String(i), label: POSES[i] ?? `Photo ${i + 1}` }))} />}
      {before && after ? <CompareSlider before={before} after={after} beforeLabel={fmtDate(a.date, { month: "short", day: "numeric" })} afterLabel={fmtDate(b.date, { month: "short", day: "numeric" })} />
        : <div className="text-[13px] text-muted">Add photos to both check-ins to compare them side by side.</div>}
    </Card>
  );
}

export default function CheckInPage() {
  const { weightUnit, checkInDay, set } = useSettings();
  const all = useLiveQuery(() => db.checkins.orderBy("date").reverse().toArray(), []);
  const lastWeight = useLiveQuery(() => bodyweightOn(), []);
  const [weight, setWeight] = React.useState("");
  const [note, setNote] = React.useState("");
  const [photos, setPhotos] = React.useState<{ blob: Blob; url: string }[]>([]);
  const [saving, setSaving] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [cmp, setCmp] = React.useState<string | null>(null);
  React.useEffect(() => { if (lastWeight && !weight) setWeight(String(Math.round(toDisplayWeight(lastWeight, weightUnit) * 10) / 10)); }, [lastWeight]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const latest = all?.[0];
  const due = all ? checkInDue(latest, checkInDay) : false;
  const other = latest && all ? (cmp ? all.find((c) => c.id === cmp) : compareTarget(all, latest, 4)) : undefined;

  const save = async () => {
    setSaving(true);
    try {
      const w = Number(weight.replace(",", "."));
      const kg = w > 0 ? fromDisplayWeight(w, weightUnit) : null;
      const now = Date.now();
      const ids: string[] = [];
      for (const p of photos) ids.push((await addPhoto(p.blob, now, "Check-in")).id);
      if (kg && (lastWeight == null || Math.abs(lastWeight - kg) > 0.04)) await addMeasurement("bodyweight", kg);
      await saveCheckIn({ weightKg: kg, photoIds: ids, note: note.trim() || undefined, date: now });
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos([]); setNote("");
      toast.success("Check-in saved");
    } finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader title="Weekly check-in" back="/profile" />
      <PageBody>
        <Card className="p-4">
          <div className="text-[15px] font-semibold">{due ? "This week's check-in" : "Add a check-in"}</div>
          <p className="mt-1 text-[13px] text-muted">Same time, same light, same poses each week: first thing in the morning works best. Photos stay on this device (and in your account if you sync).</p>
          <div className="mt-3"><Label htmlFor="ci-weight">Body weight ({weightUnit})</Label><Input id="ci-weight" data-testid="ci-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
          <div className="mt-3">
            <Label>Photos (front, side, back)</Label>
            <div className="flex gap-2">
              {photos.map((p, i) => (
                <div key={p.url} className="relative h-24 w-18 overflow-hidden rounded-xl">
                  <img src={p.url} alt={POSES[i] ?? "Photo"} className="h-full w-full object-cover" />
                  <button aria-label="Remove photo" className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white" onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((_, j) => j !== i)); }}><X className="h-3.5 w-3.5" /></button>
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">{POSES[i]}</span>
                </div>
              ))}
              {photos.length < 3 && (
                <button className="grid h-24 w-18 place-items-center rounded-xl border-2 border-dashed border-border text-muted" onClick={() => fileRef.current?.click()} data-testid="ci-add-photo" aria-label={`Add ${POSES[photos.length].toLowerCase()} photo`}>
                  <span className="flex flex-col items-center gap-1 text-[11px]"><Camera className="h-5 w-5" />{POSES[photos.length]}</span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="ci-file" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              const blob = await resizeImage(f, 1440, 0.85);
              setPhotos((ps) => [...ps, { blob, url: URL.createObjectURL(blob) }]);
            }} />
          </div>
          <div className="mt-3"><Label htmlFor="ci-note">Note (optional)</Label><Textarea id="ci-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Energy, sleep, how training felt…" /></div>
          <Button className="mt-3 w-full" disabled={saving || (!Number(weight) && !photos.length)} onClick={save} data-testid="ci-save">Save check-in</Button>
        </Card>

        {latest && other && (
          <>
            <SectionTitle action={all && all.length > 2 ? (
              <select aria-label="Compare with" className="rounded-lg bg-surface-2 px-2 py-1 text-[13px]" value={other.id} onChange={(e) => setCmp(e.target.value)}>
                {all.filter((c) => c.id !== latest.id).map((c) => <option key={c.id} value={c.id}>{fmtDate(c.date)}</option>)}
              </select>) : undefined}>Compare</SectionTitle>
            <Compare a={other} b={latest} />
          </>
        )}
        {latest && !other && <p className="mt-4 text-[13px] text-muted">After next week&apos;s check-in you can compare the two here.</p>}

        <SectionTitle>History</SectionTitle>
        <Card>
          {all?.length === 0 && <div className="px-4 py-3 text-[14px] text-muted">No check-ins yet.</div>}
          {all?.map((c) => (
            <div key={c.id} className="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0" data-testid="checkin-row">
              <div className="min-w-0 flex-1">
                <div className="text-[15px]">{fmtDate(c.date)}</div>
                <div className="truncate text-[12px] text-muted">{[c.weightKg ? formatWeight(c.weightKg, weightUnit) : null, c.photoIds.length ? `${c.photoIds.length} photo${c.photoIds.length === 1 ? "" : "s"}` : null, c.note].filter(Boolean).join(" · ")}</div>
              </div>
              <button aria-label="Delete check-in" className="text-muted" onClick={async () => {
                if (!confirm("Delete this check-in and its photos?")) return;
                await db.photos.bulkDelete(c.photoIds); await db.checkins.delete(c.id);
              }}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </Card>
        <div className="mt-4 flex items-center justify-between rounded-xl bg-surface px-4 py-3 text-[14px]">
          <span>Check-in day <span className="block text-[12px] text-muted">The Home card shows it<span>Remind me on</span>apos;s due from this day</span></span>
          <select aria-label="Check-in day" data-testid="checkin-day" className="rounded-lg bg-surface-2 px-2 py-1" value={checkInDay} onChange={(e) => set({ checkInDay: Number(e.target.value) })}>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </div>
      </PageBody>
    </>
  );
}
