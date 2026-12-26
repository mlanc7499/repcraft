import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl bg-surface", className)} {...p} />;
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-2 mt-6 flex items-center justify-between px-1", className)}>
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Stat({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[12px] text-muted">{label}</div>
      <div className="truncate text-[15px] font-semibold tabular">{value}</div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">{icon}</div>}
      <div className="text-[17px] font-semibold">{title}</div>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string;
}) {
  return (
    <div className={cn("flex rounded-xl bg-surface-2 p-1", className)} role="tablist">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-lg px-2 py-1.5 text-[13px] font-semibold transition-colors",
            o.value === value ? "bg-surface text-foreground shadow-sm dark:bg-surface-3" : "text-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium transition-colors",
        active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground",
        className,
      )}
      {...p}
    />
  );
}

export function ListRow({ icon, title, subtitle, right, onClick, className, href, ...rest }: {
  icon?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; onClick?: () => void; className?: string; href?: string;
} & Record<string, unknown>) {
  const inner = (
    <>
      {icon && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-foreground">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{title}</div>
        {subtitle && <div className="truncate text-[13px] text-muted">{subtitle}</div>}
      </div>
      {right}
    </>
  );
  const cls = cn("flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2", className);
  if (href) return <Link href={href} className={cls} {...rest}>{inner}</Link>;
  return <button onClick={onClick} className={cls} {...rest}>{inner}</button>;
}
