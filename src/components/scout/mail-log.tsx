"use client";
import type { MailLogEntry } from "@/lib/scout/workspace";

const STATUS: Record<MailLogEntry["status"], [string, string]> = {
  sent: ["발송됨", "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100"],
  failed: ["실패", "bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-100"],
  skipped_duplicate: ["중복이라 보내지 않음", "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"],
  test_mode: ["테스트 모드", "bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100"],
};

export function MailLog({ entries, limit }: { entries: MailLogEntry[]; limit?: number }) {
  const list = limit ? entries.slice(0, limit) : entries;
  if (!list.length) return <p className="text-sm text-zinc-500">아직 발송 기록이 없습니다.</p>;
  return (
    <ul aria-label="발송 기록" className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
      {list.map((e) => (
        <li key={e.id} className="flex flex-col gap-1 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span>
            <time className="tabular-nums text-zinc-500" dateTime={e.at}>{new Date(e.at).toLocaleString("ko-KR")}</time>
            <span className="break-all">→ {e.to}</span>
          </div>
          <div>포함 선수: {e.players.join(", ")}</div>
          <div className="text-xs text-zinc-500">{e.detail}</div>
        </li>
      ))}
    </ul>
  );
}
