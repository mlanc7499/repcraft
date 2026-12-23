"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { useStore } from "zustand";
import { toast } from "sonner";
import {
  BookOpen, CalendarDays, ChevronDown, ChevronRight, ClipboardList, Copy, Ellipsis, FolderInput, FolderPlus, Pencil, Play, Plus, Trash2, LayoutTemplate,
} from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, Empty, SectionTitle } from "@/components/ui/misc";
import { ActionSheet, Sheet } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/ui/dialog";
import { db } from "@/lib/db";
import { deleteFolder, deleteRoutine, duplicateRoutine, getSchedule, saveFolder, saveRoutine } from "@/lib/repo";
import { uid } from "@/lib/id";
import { useExercises } from "@/lib/hooks";
import { activeWorkoutStore } from "@/store/workout";
import { useStartWorkout } from "@/components/workout/use-start-workout";
import type { Folder, Routine } from "@/lib/types";
import { cn } from "@/lib/utils";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function RoutineCard({ r, onMenu }: { r: Routine; onMenu: () => void }) {
  const { map } = useExercises();
  const start = useStartWorkout();
  const names = r.exercises.map((e) => map.get(e.exerciseId)?.name).filter(Boolean);
  return (
    <Card className="p-4" data-testid="routine-card">
      <div className="flex items-start gap-2">
        <Link href={`/routine/edit?id=${r.id}`} className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-semibold">{r.name}</div>
          <div className="mt-0.5 line-clamp-2 text-[13px] text-muted">{names.length ? names.join(", ") : "No exercises yet"}</div>
        </Link>
        <button aria-label="Routine options" onClick={onMenu} className="-mr-2 -mt-1 grid h-9 w-9 place-items-center rounded-full text-muted active:bg-surface-2">
          <Ellipsis className="h-5 w-5" />
        </button>
      </div>
      <Button className="mt-3 w-full" onClick={() => start(r)} disabled={!r.exercises.length} data-testid="start-routine">
        <Play className="h-4 w-4 fill-current" /> Start Routine
      </Button>
    </Card>
  );
}

export default function WorkoutTab() {
  const router = useRouter();
  const confirm = useConfirm();
  const start = useStartWorkout();
  const active = useStore(activeWorkoutStore, (s) => s.draft);
  const routines = useLiveQuery(() => db.routines.orderBy("order").toArray(), []);
  const folders = useLiveQuery(() => db.folders.orderBy("order").toArray(), []);
  const schedule = useLiveQuery(() => getSchedule(), []);
  // Folders start closed. Ones you open stay open until the app is closed.
  const [opened, setOpened] = React.useState<Record<string, boolean>>(() => {
    try { return JSON.parse(sessionStorage.getItem("repcraft-open-folders") || "{}"); } catch { return {}; }
  });
  const toggleFolder = (key: string) => setOpened((o) => {
    const next = { ...o, [key]: !o[key] };
    sessionStorage.setItem("repcraft-open-folders", JSON.stringify(next));
    return next;
  });
  const [routineMenu, setRoutineMenu] = React.useState<Routine | null>(null);
  const [folderMenu, setFolderMenu] = React.useState<Folder | null>(null);
  const [moveFor, setMoveFor] = React.useState<Routine | null>(null);
  const [folderName, setFolderName] = React.useState<{ open: boolean; folder?: Folder; name: string }>({ open: false, name: "" });

  const today = new Date().getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const todayRoutine = schedule && routines ? routines.find((r) => r.id === schedule[today]) : undefined;

  const groups: { folder: Folder | null; items: Routine[] }[] = [
    ...(folders ?? []).map((f) => ({ folder: f, items: (routines ?? []).filter((r) => r.folderId === f.id) })),
    { folder: null, items: (routines ?? []).filter((r) => !r.folderId || !(folders ?? []).some((f) => f.id === r.folderId)) },
  ];

  const newRoutine = async (folderId: string | null = null) => {
    const id = uid("r_");
    router.push(`/routine/edit?id=new&folder=${folderId ?? ""}&nid=${id}`);
  };

  const saveFolderName = async () => {
    const name = folderName.name.trim();
    if (!name) return;
    if (folderName.folder) await saveFolder({ ...folderName.folder, name });
    else await saveFolder({ id: uid("f_"), name, order: folders?.length ?? 0, createdAt: 0, updatedAt: 0 });
    setFolderName({ open: false, name: "" });
  };

  return (
    <>
      <PageHeader title="Workout" large />
      <PageBody>
        {active ? (
          <Card className="flex items-center gap-3 border border-success/40 p-4">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-success">In progress</div>
              <div className="truncate text-[17px] font-semibold">{active.name}</div>
            </div>
            <Button variant="success" onClick={() => router.push("/workout/active")}>Resume</Button>
          </Card>
        ) : null}

        <SectionTitle className="mt-2">Quick Start</SectionTitle>
        <Button variant="secondary" className="h-12 w-full justify-start text-[16px]" onClick={() => start()} data-testid="start-empty">
          <Plus className="h-5 w-5 text-accent" /> Start Empty Workout
        </Button>

        {todayRoutine && (
          <Card className="mt-3 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-accent"><CalendarDays className="h-4 w-4" /> Scheduled for {DAY_NAMES[today]}</div>
            <div className="mt-1 text-[17px] font-semibold">{todayRoutine.name}</div>
            <Button className="mt-3 w-full" onClick={() => start(todayRoutine)}><Play className="h-4 w-4 fill-current" /> Start {todayRoutine.name}</Button>
          </Card>
        )}

        <SectionTitle>Routines</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => newRoutine()} data-testid="new-routine"><ClipboardList className="h-4 w-4" /> New Routine</Button>
          <Button variant="secondary" asChild><Link href="/programs"><LayoutTemplate className="h-4 w-4" /> Library</Link></Button>
          <Button variant="secondary" onClick={() => setFolderName({ open: true, name: "" })}><FolderPlus className="h-4 w-4" /> New Folder</Button>
          <Button variant="secondary" asChild><Link href="/exercises"><BookOpen className="h-4 w-4" /> Exercises</Link></Button>
        </div>

        {routines && routines.length === 0 && (folders?.length ?? 0) === 0 && (
          <Empty icon={<ClipboardList className="h-6 w-6" />} title="No routines yet">
            Create your own or install a ready-made program like Push/Pull/Legs.
            <div className="mt-4 flex justify-center gap-2">
              <Button size="sm" onClick={() => newRoutine()}>Create Routine</Button>
              <Button size="sm" variant="soft" asChild><Link href="/programs">Browse the Library</Link></Button>
            </div>
          </Empty>
        )}

        {groups.map(({ folder, items }) => {
          if (!folder && items.length === 0) return null;
          const key = folder?.id ?? "_none";
          // Routines outside any folder are always shown; folders start closed.
          const isCollapsed = folder ? !opened[key] : false;
          return (
            <div key={key} className="mt-5">
              <div className="mb-2 flex items-center gap-1">
                <button className="flex min-w-0 flex-1 items-center gap-1 text-left" onClick={() => folder && toggleFolder(key)} aria-expanded={!isCollapsed} data-testid={folder ? `folder-${folder.name}` : undefined}>
                  {folder && (isCollapsed ? <ChevronRight className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />)}
                  <span className="truncate text-[15px] font-semibold">{folder ? folder.name : "My Routines"}</span>
                  <span className="ml-1 text-[13px] text-muted">({items.length})</span>
                </button>
                {folder && (
                  <button aria-label="Folder options" onClick={() => setFolderMenu(folder)} className="grid h-8 w-8 place-items-center rounded-full text-muted"><Ellipsis className="h-5 w-5" /></button>
                )}
              </div>
              {!isCollapsed && (
                <div className="space-y-3">
                  {items.map((r) => <RoutineCard key={r.id} r={r} onMenu={() => setRoutineMenu(r)} />)}
                  {folder && items.length === 0 && (
                    <button onClick={() => newRoutine(folder.id)} className="w-full rounded-2xl border border-dashed border-border py-4 text-[14px] text-muted">+ Add a routine to this folder</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </PageBody>

      <ActionSheet
        open={!!routineMenu}
        onOpenChange={(o) => !o && setRoutineMenu(null)}
        title={routineMenu?.name}
        actions={[
          { label: "Edit routine", icon: <Pencil className="h-5 w-5" />, onClick: () => routineMenu && router.push(`/routine/edit?id=${routineMenu.id}`) },
          { label: "Duplicate routine", icon: <Copy className="h-5 w-5" />, onClick: async () => { if (routineMenu) { await duplicateRoutine(routineMenu.id); toast.success("Routine duplicated"); } } },
          { label: "Move to folder", icon: <FolderInput className="h-5 w-5" />, onClick: () => setMoveFor(routineMenu) },
          {
            label: "Delete routine", icon: <Trash2 className="h-5 w-5" />, destructive: true,
            onClick: async () => {
              const r = routineMenu;
              if (!r) return;
              if (await confirm({ title: `Delete “${r.name}”?`, description: "Workouts you've logged with it are kept.", confirmLabel: "Delete", destructive: true })) {
                await deleteRoutine(r.id);
                toast("Routine deleted", { action: { label: "Undo", onClick: () => saveRoutine(r) } });
              }
            },
          },
        ]}
      />
      <ActionSheet
        open={!!folderMenu}
        onOpenChange={(o) => !o && setFolderMenu(null)}
        title={folderMenu?.name}
        actions={[
          { label: "Add routine", icon: <Plus className="h-5 w-5" />, onClick: () => folderMenu && newRoutine(folderMenu.id) },
          { label: "Rename folder", icon: <Pencil className="h-5 w-5" />, onClick: () => folderMenu && setFolderName({ open: true, folder: folderMenu, name: folderMenu.name }) },
          {
            label: "Delete folder", icon: <Trash2 className="h-5 w-5" />, destructive: true,
            onClick: async () => {
              const f = folderMenu;
              if (!f) return;
              if (await confirm({ title: `Delete folder “${f.name}”?`, description: "Its routines will be moved to My Routines.", confirmLabel: "Delete Folder", destructive: true })) await deleteFolder(f.id);
            },
          },
        ]}
      />
      <Sheet open={!!moveFor} onOpenChange={(o) => !o && setMoveFor(null)} title="Move to Folder">
        <div className="px-2 pb-6">
          {[{ id: null as string | null, name: "My Routines" }, ...(folders ?? [])].map((f) => (
            <button key={f.id ?? "none"} onClick={async () => { if (moveFor) await saveRoutine({ ...moveFor, folderId: f.id }); setMoveFor(null); }}
              className={cn("flex w-full items-center rounded-xl px-3 py-3 text-left text-[16px] active:bg-surface-2", (moveFor?.folderId ?? null) === f.id && "text-accent")}>
              {f.name}
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={folderName.open} onOpenChange={(o) => setFolderName((s) => ({ ...s, open: o }))} title={folderName.folder ? "Rename Folder" : "New Folder"}>
        <div className="space-y-3 px-4 pb-6">
          <Input autoFocus value={folderName.name} onChange={(e) => setFolderName((s) => ({ ...s, name: e.target.value }))} placeholder="Folder name" onKeyDown={(e) => e.key === "Enter" && saveFolderName()} />
          <Button className="w-full" onClick={saveFolderName}>Save</Button>
        </div>
      </Sheet>
    </>
  );
}
