"use client";
import * as React from "react";
import { EXERCISE_IMAGE_BASE } from "@/lib/repo";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Exercise image from the public-domain free-exercise-db (loaded when online, cached by the
 * service worker afterwards). Falls back to a monogram when there is no image or no connection.
 */
export function ExerciseThumb({ ex, size = 44, className, index = 0 }: { ex?: Pick<Exercise, "name" | "images"> | null; size?: number; className?: string; index?: number }) {
  const [failed, setFailed] = React.useState(false);
  const src = ex?.images?.[index];
  const initials = (ex?.name ?? "?").replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-full bg-surface-2", className)}
      style={{ width: size, height: size }}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={EXERCISE_IMAGE_BASE + src} alt="" crossOrigin="anonymous" loading="lazy" decoding="async" onError={() => setFailed(true)} className="photo h-full w-full bg-white object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-[13px] font-bold text-muted" style={{ fontSize: size * 0.32 }}>{initials}</div>
      )}
    </div>
  );
}
