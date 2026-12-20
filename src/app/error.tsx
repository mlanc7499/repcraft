"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <div className="text-[20px] font-bold">Something went wrong</div>
      <p className="mt-2 text-[14px] text-muted">Your data is safe – it is stored on this device, and any workout in progress is preserved.</p>
      <pre className="mt-3 max-w-full overflow-auto rounded-xl bg-surface p-3 text-left text-[11px] text-muted">{error.message}</pre>
      <div className="mt-4 flex gap-2">
        <Button onClick={() => reset()}>Try again</Button>
        <Button variant="secondary" onClick={() => (location.href = location.pathname.split("/").slice(0, -2).join("/") + "/")}>Go home</Button>
      </div>
    </div>
  );
}
