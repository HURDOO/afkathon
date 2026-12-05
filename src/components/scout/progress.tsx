"use client";
import { useElapsed } from "./use-elapsed";

export function Progress({ label }: { label: string | null }) {
  const sec = useElapsed(!!label);
  if (!label) return null;
  return (
    <p role="status" className="flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:bg-sky-950 dark:text-sky-100">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" aria-hidden />
      {label} <span className="tabular-nums text-sky-700 dark:text-sky-300">{sec}초</span>
    </p>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{message}</p>;
}
