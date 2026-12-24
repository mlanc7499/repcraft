"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/input";
import { db } from "@/lib/db";
import { getSchedule, setSchedule } from "@/lib/repo";
import type { Weekday, WeeklySchedule as Schedule } from "@/lib/types";
import { cn } from "@/lib/utils";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Which routine is planned for each day. Today's shows on Home and the Workout tab. */
export function WeeklySchedule({ weekStartsOn = 1 }: { weekStartsOn?: 0 | 1 }) {
  const routines = useLiveQuery(async () => (await db.routines.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const schedule = useLiveQuery(() => getSchedule(), []);
  const order: Weekday[] = weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const today = new Date().getDay();
  const updateDay = async (d: Weekday, routineId: string) => {
    const s: Schedule = { ...(schedule ?? {}) };
    s[d] = routineId || null;
    await setSchedule(s);
  };
  return (
    <Card className="divide-y divide-border" data-testid="weekly-schedule">
      {order.map((d) => (
        <div key={d} className="flex items-center gap-3 px-4 py-2">
          <div className={cn("w-24 text-[15px] font-medium", d === today && "text-accent")}>{DAYS[d]}{d === today && <span className="sr-only"> (today)</span>}</div>
          <Select aria-label={`${DAYS[d]} routine`} value={schedule?.[d] ?? ""} onChange={(e) => updateDay(d, e.target.value)} className="h-9 flex-1 text-[14px]">
            <option value="">Rest day</option>
            {(routines ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </div>
      ))}
    </Card>
  );
}
