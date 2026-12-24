"use client";
import * as React from "react";
import { useRouter } from "next/navigation";

/** Statistics now lives in the Stats tab. Old links land there. */
export default function StatisticsPage() {
  const router = useRouter();
  React.useEffect(() => { router.replace("/progress"); }, [router]);
  return null;
}
