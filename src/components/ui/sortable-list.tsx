"use client";
import * as React from "react";
import { DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";

function Item({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5", isDragging && "z-10 shadow-xl ring-2 ring-accent")}
      data-testid="sortable-item"
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button {...attributes} {...listeners} aria-label="Drag to reorder" className="grid h-10 w-10 touch-none place-items-center text-muted">
        <GripVertical className="h-5 w-5" />
      </button>
    </div>
  );
}

/** Drag-and-drop list (touch, mouse and keyboard). */
export function SortableList({ ids, onChange, render }: { ids: string[]; onChange: (ids: string[]) => void; render: (id: string) => React.ReactNode }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (over && active.id !== over.id) {
      onChange(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
      haptic(10);
    }
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} onDragStart={() => haptic(5)}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">{ids.map((id) => <Item key={id} id={id}>{render(id)}</Item>)}</div>
      </SortableContext>
    </DndContext>
  );
}

/** Up/down buttons as an accessible alternative to dragging. */
export function moveId(ids: string[], id: string, dir: -1 | 1) {
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  return arrayMove(ids, i, j);
}
