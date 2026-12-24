"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { CalendarDays, Check, Download, Dumbbell, FolderPlus, Plus } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { Select, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PROGRAM_TEMPLATES, addTemplateRoutine, installProgram, type ProgramTemplate } from "@/data/templates";
import { EXERCISE_IMAGE_BASE } from "@/lib/repo";
import { db } from "@/lib/db";
import { getSchedule, saveFolder, setSchedule } from "@/lib/repo";
import { useExercises } from "@/lib/hooks";
import { uid } from "@/lib/id";
import type { Weekday, WeeklySchedule } from "@/lib/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function ProgramsPage() {
  const router = useRouter();
  const { map } = useExercises();
  const routines = useLiveQuery(async () => (await db.routines.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const schedule = useLiveQuery(() => getSchedule(), []);
  const [open, setOpen] = React.useState<ProgramTemplate | null>(null);
  const [applySchedule, setApplySchedule] = React.useState(true);
  const [customName, setCustomName] = React.useState("");

  const install = async () => {
    if (!open) return;
    await installProgram(open, applySchedule);
    toast.success(`${open.name} added to your routines`);
    setOpen(null);
    router.push("/workout");
  };
  const addOne = async (t: ProgramTemplate, i: number) => {
    await addTemplateRoutine(t, i);
    toast.success(`${t.routines[i].name} added to My Routines`);
  };
  const updateDay = async (d: Weekday, routineId: string) => {
    const s: WeeklySchedule = { ...(schedule ?? {}) };
    s[d] = routineId || null;
    await setSchedule(s);
  };
  const createCustom = async () => {
    const name = customName.trim();
    if (!name) return;
    await saveFolder({ id: uid("f_"), name, order: await db.folders.count(), createdAt: 0, updatedAt: 0 });
    setCustomName("");
    toast.success(`Program “${name}” created – add routines to it from the Workout tab`);
    router.push("/workout");
  };
  // Show days starting Monday
  const order: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

  return (
    <>
      <PageHeader title="Library" back />
      <PageBody>
        <SectionTitle className="mt-2">Routine library</SectionTitle>
        <p className="-mt-1 mb-3 px-1 text-[13px] text-muted">Free programs anyone can use. Add a whole program, or just the routines you want. Your copy is yours to edit.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PROGRAM_TEMPLATES.map((t) => (
            <button key={t.id} onClick={() => setOpen(t)} data-testid={`program-${t.id}`} className="overflow-hidden rounded-2xl bg-surface text-left active:opacity-90">
              <ProgramCover t={t} />
              <p className="line-clamp-2 px-4 pt-3 text-[13px] text-muted">{t.description}</p>
              {t.credit ? <p className="px-4 pb-3 pt-1 text-[12px] font-semibold text-accent">Based on {t.credit.links.map((l) => l.label.replace(" on Instagram", "")).join(" & ")}</p> : <div className="pb-3" />}
            </button>
          ))}
        </div>

        <SectionTitle>Weekly schedule</SectionTitle>
        <Card className="divide-y divide-border">
          {order.map((d) => (
            <div key={d} className="flex items-center gap-3 px-4 py-2">
              <div className="w-24 text-[15px] font-medium">{DAYS[d]}</div>
              <Select aria-label={`${DAYS[d]} routine`} value={schedule?.[d] ?? ""} onChange={(e) => updateDay(d, e.target.value)} className="h-9 flex-1 text-[14px]">
                <option value="">Rest day</option>
                {(routines ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </div>
          ))}
        </Card>
        <p className="mt-2 px-1 text-[12px] text-muted"><CalendarDays className="mr-1 inline h-3 w-3" />Today&apos;s scheduled routine appears on Home and the Workout tab.</p>

        <SectionTitle>Build your own</SectionTitle>
        <Card className="space-y-2 p-4">
          <p className="text-[14px] text-muted">A program is a folder of routines plus a weekly schedule. Name it, add routines from the Workout tab, then assign days above.</p>
          <div className="flex gap-2">
            <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="e.g. Summer Strength Block" />
            <Button onClick={createCustom}><FolderPlus className="h-4 w-4" /></Button>
          </div>
        </Card>
      </PageBody>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.name} full>
        {open && (
          <div className="space-y-3 px-4 pb-10">
            <div className="overflow-hidden rounded-2xl"><ProgramCover t={open} /></div>
            <p className="text-[14px] text-muted">{open.description}</p>
            {open.credit && (
              <div className="rounded-2xl bg-surface-2 p-3 text-[13px]" data-testid="program-credit">
                <p className="text-muted">{open.credit.text}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {open.credit.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="rounded-full bg-accent-soft px-3 py-1 font-semibold text-accent">{l.label}</a>)}
                </div>
              </div>
            )}
            {open.routines.map((r, i) => (
              <Card key={r.name} className="bg-surface-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold">{r.name}</div>
                  <Button size="sm" variant="soft" onClick={() => addOne(open, i)} data-testid={`add-routine-${i}`}><Plus className="h-4 w-4" /> Add</Button>
                </div>
                {r.notes && <div className="text-[13px] text-muted">{r.notes}</div>}
                <ul className="mt-2 space-y-1 text-[14px]">
                  {r.exercises.map(([id, sets, reps, max]) => (
                    <li key={id} className="flex justify-between gap-2">
                      <span className="truncate">{map.get(id)?.name ?? id}</span>
                      <span className="shrink-0 text-muted tabular">{sets} × {reps === 0 ? "60s" : max ? `${reps}-${max}` : reps}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            <div className="rounded-2xl bg-surface-2 p-4">
              <div className="text-[13px] font-semibold text-muted">Suggested week</div>
              <div className="mt-1 text-[14px]">
                {([1, 2, 3, 4, 5, 6, 0] as Weekday[]).map((d) => (
                  <div key={d} className="flex justify-between"><span>{DAYS[d]}</span><span className="text-muted">{open.schedule[d] !== undefined ? open.routines[open.schedule[d]!].name : "Rest"}</span></div>
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
              <span className="text-[15px]">Apply to my weekly schedule</span>
              <Switch checked={applySchedule} onCheckedChange={setApplySchedule} />
            </label>
            <Button className="h-12 w-full" onClick={install} data-testid="install-program"><Download className="h-4 w-4" /> Add whole program</Button>
            <p className="text-center text-[12px] text-muted"><Check className="mr-1 inline h-3 w-3" />Adds a folder with all {open.routines.length} routines. Edit them freely.</p>
          </div>
        )}
      </Sheet>
    </>
  );
}

/** Cover photo (public-domain, from the exercise library) with the program's name over it. */
function ProgramCover({ t }: { t: ProgramTemplate }) {
  const [failed, setFailed] = React.useState(false);
  return (
    <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-accent/40 to-surface-3">
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${EXERCISE_IMAGE_BASE}${t.cover}/0.jpg`} alt="" crossOrigin="anonymous" loading="lazy" onError={() => setFailed(true)} className="photo absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="photo-grade" aria-hidden />
      {failed && <Dumbbell className="absolute right-4 top-4 h-10 w-10 text-foreground/30" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <div className="font-heading text-[20px] font-bold leading-tight drop-shadow">{t.name}</div>
        <div className="tabular mt-1 text-[11px] uppercase tracking-[0.14em] text-white/80">{t.level} · {t.daysPerWeek} days/week · {t.routines.length} routines</div>
      </div>
    </div>
  );
}
