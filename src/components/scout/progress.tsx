"use client";
import type { Busy } from "@/lib/scout/limits";
import { useElapsed } from "./use-elapsed";

export function Progress({ busy }: { busy: Busy | null }) {
  const sec = useElapsed(!!busy);
  if (!busy) return null;
  const pct = Math.min(100, (sec / busy.maxSec) * 100);
  return (
    <div role="status" className="flex flex-col gap-1.5 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:bg-sky-950 dark:text-sky-100">
      <p className="flex items-start gap-2">
        <span className="mt-1 inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" aria-hidden />
        <span>{busy.label}</span>
        <span className="ml-auto shrink-0 tabular-nums text-sky-700 dark:text-sky-300">{sec}초 / 최대 {busy.maxSec}초</span>
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-sky-200 dark:bg-sky-900" aria-hidden>
        <div className="h-full bg-sky-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{message}</p>;
}
