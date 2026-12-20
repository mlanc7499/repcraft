"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { CalendarDays, Check, Download, FolderPlus } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { Select, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PROGRAM_TEMPLATES, installProgram, type ProgramTemplate } from "@/data/templates";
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
      <PageHeader title="Programs" back />
      <PageBody>
        <SectionTitle className="mt-2">Weekly schedule</SectionTitle>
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

        <SectionTitle>Program templates</SectionTitle>
        <div className="space-y-3">
          {PROGRAM_TEMPLATES.map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[17px] font-semibold">{t.name}</div>
                  <div className="text-[13px] text-muted">{t.level} · {t.daysPerWeek} days/week · {t.routines.length} routines</div>
                </div>
              </div>
              <p className="mt-2 text-[14px] text-muted">{t.description}</p>
              <Button variant="soft" className="mt-3 w-full" onClick={() => setOpen(t)} data-testid={`program-${t.id}`}>View program</Button>
            </Card>
          ))}
        </div>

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
            <p className="text-[14px] text-muted">{open.description}</p>
            {open.routines.map((r) => (
              <Card key={r.name} className="bg-surface-2 p-4">
                <div className="font-semibold">{r.name}</div>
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
            <Button className="h-12 w-full" onClick={install} data-testid="install-program"><Download className="h-4 w-4" /> Add to My Routines</Button>
            <p className="text-center text-[12px] text-muted"><Check className="mr-1 inline h-3 w-3" />Creates a folder you can edit freely.</p>
          </div>
        )}
      </Sheet>
    </>
  );
}
