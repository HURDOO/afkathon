"use client";
import Link from "next/link";
import { fmt } from "@/lib/scout/metrics";
import type { Evaluation, RankChange } from "@/lib/scout/recommend";
import { useSourceLabel } from "@/lib/scout/use-meta";
import { updateWorkspace, useWorkspace } from "@/lib/scout/workspace";
import { SegmentButton } from "./segment-player";

export function ChangeBadge({ change }: { change?: RankChange }) {
  if (!change) return null;
  const { before, after, reasonChanged } = change;
  let text = "";
  let tone = "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100";
  if (before === null && after !== null) text = "새로 추천";
  else if (before !== null && after === null) text = "추천에서 빠짐";
  else if (before !== null && after !== null && before !== after) {
    text = before > after ? `▲ ${before - after}계단 (${before}위→${after}위)` : `▼ ${after - before}계단 (${before}위→${after}위)`;
    if (before < after) tone = "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200";
  } else if (reasonChanged) text = "점수·사유 갱신";
  if (!text) return null;
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{text}</span>;
}

export function WatchButton({ playerId }: { playerId: string }) {
  const { watchlist } = useWorkspace();
  const on = watchlist.includes(playerId);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        updateWorkspace((w) => ({ ...w, watchlist: on ? w.watchlist.filter((x) => x !== playerId) : [...w.watchlist, playerId] }));
        fetch("/api/scout/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId, on: !on }) }).catch(() => {});
      }}
      className={`rounded-md border px-2 py-1 text-xs font-medium ${on ? "border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"}`}
    >
      {on ? "★ 관심 선수" : "☆ 관심 선수에 추가"}
    </button>
  );
}

export function RecommendationCard({ e, reason, reasonError, change, highlightReason }: { e: Evaluation; reason?: string; reasonError?: string | null; change?: RankChange; highlightReason?: boolean }) {
  const m = e.metrics;
  const sourceLabel = useSourceLabel();
  return (
    <article aria-label={`${e.rank}위 ${e.name}`} className={`flex flex-col gap-3 rounded-2xl border p-4 ${change && (change.before !== change.after || change.reasonChanged) ? "border-amber-400 ring-1 ring-amber-300 dark:border-amber-600" : "border-zinc-200 dark:border-zinc-800"}`}>
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-black tabular-nums">{e.rank}</span>
        <Link href={`/players/${e.playerId}`} className="text-lg font-bold underline-offset-2 hover:underline">{e.name}</Link>
        <span className="text-sm text-zinc-500">{e.school} · {e.grade}학년 · {e.throws === "R" ? "우완" : "좌완"}</span>
        <ChangeBadge change={change} />
        <span className="ml-auto text-right text-sm">
          <b className="text-lg tabular-nums">{e.score ?? "—"}</b>
          <span className="text-zinc-500">점 · 측정 가중치 {e.coverage}%</span>
        </span>
      </header>

      <dl className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
        {[["이닝", m.inningsLabel], ["K/9", fmt(m.k9)], ["BB/9", fmt(m.bb9)], ["K/BB", fmt(m.kbb)], ["WHIP", fmt(m.whip)], ["ERA", fmt(m.era)]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-zinc-100 px-1 py-1.5 dark:bg-zinc-900">
            <dt className="text-zinc-500">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-1 text-xs text-zinc-500">비율 지표는 모두 {m.inningsLabel}이닝 표본 · 출처: <a href={e.sourceUrl} className="underline">{sourceLabel}</a></p>

      <div className={`rounded-lg px-3 py-2 text-sm ${highlightReason ? "bg-amber-50 dark:bg-amber-950/40" : "bg-zinc-50 dark:bg-zinc-900/60"}`}>
        <span className="mr-1 text-xs font-semibold text-zinc-500">추천 사유{highlightReason ? " (갱신)" : ""}</span>
        {reason ? reason : <span className="text-red-700 dark:text-red-400">{reasonError ?? "사유를 불러오는 중"}</span>}
      </div>

      <ul className="flex flex-col gap-1.5 text-sm">
        {e.required.map((r) => (
          <li key={r.label} className="flex gap-2"><span className="text-emerald-600" aria-label="충족">✔</span><span>필수 · {r.label}</span></li>
        ))}
        {e.prefs.map((p) => (
          <li key={p.key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {p.score === null ? <span className="rounded bg-zinc-200 px-1.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">미측정</span> : <span className="w-9 text-right font-semibold tabular-nums">{p.score}</span>}
            <span>{p.label} <span className="text-zinc-500">(가중치 {p.weight}% · {p.source === "공식 기록" ? sourceLabel : p.source})</span></span>
            <span className="basis-full pl-11 text-xs text-zinc-500">{p.value}</span>
            {p.evidence.length > 0 && (
              <span className="flex basis-full flex-wrap gap-1 pl-11">
                {p.evidence.map((s, i) => <SegmentButton key={i} src={s.videoSrc} start={s.start} end={s.end} label={`${e.name} · ${p.label}`} />)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div><WatchButton playerId={e.playerId} /></div>
    </article>
  );
}
