"use client";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/misc";
import { db } from "@/lib/db";
import { checkInDue, compareTarget } from "@/lib/habits";
import { formatWeight } from "@/lib/units";
import { useSettings } from "@/store/settings";
import { cn, fmtDate } from "@/lib/utils";

export function CheckInCard() {
  const { checkInDay, weightUnit } = useSettings();
  const all = useLiveQuery(() => db.checkins.orderBy("date").reverse().toArray(), []);
  if (!all) return null;
  const last = all[0];
  const due = checkInDue(last, checkInDay);
  const prev = last ? compareTarget(all, last, 4) : undefined;
  const dw = last?.weightKg && prev?.weightKg ? last.weightKg - prev.weightKg : null;
  return (
    <Link href="/checkin" className="block" data-testid="checkin-card">
      <Card className={cn("flex items-center gap-3 p-4", due && "ring-1 ring-accent")}>
        <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", due ? "bg-accent text-accent-foreground" : "bg-surface-2 text-muted")}><Camera className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{due ? "Time for your weekly check-in" : "Weekly check-in"}</div>
          <div className="truncate text-[12px] text-muted" data-testid="checkin-card-sub">
            {!last ? "Weight and photos once a week, so you can see the change."
              : dw !== null ? `${dw > 0 ? "+" : dw < 0 ? "−" : ""}${formatWeight(Math.abs(dw), weightUnit)} since ${fmtDate(prev!.date, { month: "short", day: "numeric" })}`
              : `Last: ${fmtDate(last.date)}`}
          </div>
        </div>
        <ChevronRight className="h-5 w-5 text-muted" />
      </Card>
    </Link>
  );
}
