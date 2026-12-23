/**
 * Links custom exercises that already exist (for example from an earlier import) to their
 * built-in library equivalent. Shown to the user as a preview and applied only when confirmed.
 */
import { db } from "./db";
import { snapshot } from "./backup";
import { withDerived } from "./repo";
import { borrowDetails, buildLibraryIndex, resolveImported } from "./exercise-match";
import type { Exercise } from "./types";

export interface RelinkPlan {
  links: { custom: Exercise; to: Exercise }[];
  borrows: { custom: Exercise; from: Exercise }[];
}

export async function planRelink(): Promise<RelinkPlan> {
  const all = await db.exercises.toArray();
  const index = buildLibraryIndex(all);
  const plan: RelinkPlan = { links: [], borrows: [] };
  for (const ex of all) {
    if (!ex.custom || ex.images?.length) continue; // a custom exercise with pictures was set up already
    const r = resolveImported(ex.name, ex.type, index);
    if (r.kind === "link") plan.links.push({ custom: ex, to: r.to });
    else if (r.kind === "borrow") plan.borrows.push({ custom: ex, from: r.from });
  }
  return plan;
}

export async function applyRelink(plan: RelinkPlan) {
  await snapshot("pre-relink");
  const map = new Map(plan.links.map((l) => [l.custom.id, l.to.id]));
  await db.transaction("rw", db.workouts, db.routines, db.exercises, async () => {
    if (map.size) {
      const swap = <T extends { exerciseId: string }>(e: T) => ({ ...e, exerciseId: map.get(e.exerciseId) ?? e.exerciseId });
      const ws = await db.workouts.toArray();
      await db.workouts.bulkPut(ws.filter((w) => w.exercises.some((e) => map.has(e.exerciseId))).map((w) => withDerived({ ...w, exercises: w.exercises.map(swap), updatedAt: Date.now() })));
      const rs = await db.routines.toArray();
      await db.routines.bulkPut(rs.filter((r) => r.exercises.some((e) => map.has(e.exerciseId))).map((r) => ({ ...r, exercises: r.exercises.map(swap), updatedAt: Date.now() })));
      await db.exercises.bulkDelete([...map.keys()]);
    }
    await db.exercises.bulkPut(plan.borrows.map((b) => borrowDetails(b.custom, b.from)));
  });
  return { linked: plan.links.length, borrowed: plan.borrows.length };
}
