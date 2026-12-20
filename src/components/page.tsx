"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** iOS-style page header with optional back button and right-side actions. */
export function PageHeader({ title, back, right, large, className, subtitle }: {
  title: React.ReactNode; back?: boolean | string; right?: React.ReactNode; large?: boolean; className?: string; subtitle?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className={cn("sticky top-0 z-30 bg-background/85 pt-safe backdrop-blur-xl", className)}>
      <div className="mx-auto flex h-12 max-w-lg items-center gap-2 px-2">
        <div className="flex min-w-10 items-center">
          {back && (
            <button
              aria-label="Back"
              onClick={() => (typeof back === "string" ? router.push(back) : router.back())}
              className="flex h-10 items-center pr-2 text-accent"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
          )}
        </div>
        {!large && <h1 className="flex-1 truncate text-center text-[17px] font-semibold">{title}</h1>}
        {large && <div className="flex-1" />}
        <div className="flex min-w-10 items-center justify-end gap-1">{right}</div>
      </div>
      {large && (
        <div className="mx-auto max-w-lg px-4 pb-2">
          <h1 className="text-[30px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <div className="text-sm text-muted">{subtitle}</div>}
        </div>
      )}
    </header>
  );
}

export function PageBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <main className={cn("page-in mx-auto w-full max-w-lg px-4 pb-32", className)}>{children}</main>;
}
