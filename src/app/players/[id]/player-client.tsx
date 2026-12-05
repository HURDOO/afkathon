"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnalysisView } from "@/components/scout/analysis-view";
import { WatchButton } from "@/components/scout/recommendation-card";
import { SegmentPlayer, SegmentPlayerProvider } from "@/components/scout/segment-player";
import { fmt } from "@/lib/scout/metrics";
import { useSourceLabel } from "@/lib/scout/use-meta";
import { usePlayers } from "@/lib/scout/use-players";
import { useWorkspace } from "@/lib/scout/workspace";

export function PlayerClient() {
  const { id } = useParams<{ id: string }>();
  const { players, error } = usePlayers();
  const w = useWorkspace();
  const sourceLabel = useSourceLabel();
  if (error) return <p role="alert">선수 정보를 불러오지 못했습니다.</p>;
  if (!players) return <p className="text-sm text-zinc-500">불러오는 중…</p>;
  const p = players.find((x) => x.id === id);
  if (!p) return <p>선수를 찾을 수 없습니다. <Link href="/search" className="underline">선수 탐색으로</Link></p>;
  const m = p.metrics;
  const analyses = w.analyses.filter((a) => a.playerId === p.id);
  const recs = w.conditions.flatMap((c) => {
    const e = c.current.recommendation.ranked.find((x) => x.playerId === p.id);
    return e ? [{ c, e, reason: c.current.reasons[p.id] }] : [];
  });

  return (
    <SegmentPlayerProvider>
      <div className="flex flex-col gap-5">
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <span className="text-zinc-500">{p.school} · {p.grade}학년 · {p.throws === "R" ? "우완" : "좌완"} 투수</span>
          <span className="ml-auto"><WatchButton playerId={p.id} /></span>
        </header>

        <section aria-label="공식 기록" className="flex flex-col gap-2">
          <h2 className="font-bold">{sourceLabel}</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-center text-sm tabular-nums">
              <thead className="text-xs text-zinc-500"><tr>{["경기", "이닝", "탈삼진", "볼넷", "피안타", "자책점"].map((h) => <th key={h} className="py-1 font-medium">{h}</th>)}</tr></thead>
              <tbody><tr className="border-t border-zinc-200 dark:border-zinc-800">{[p.games, m.inningsLabel, p.so, p.bb, p.h, p.er].map((v, i) => <td key={i} className="py-2 font-semibold">{v}</td>)}</tr></tbody>
            </table>
          </div>
          <dl className="grid grid-cols-5 gap-2 text-center text-xs">
            {[["K/9", m.k9], ["BB/9", m.bb9], ["K/BB", m.kbb], ["WHIP", m.whip], ["ERA", m.era]].map(([k, v]) => (
              <div key={k as string} className="rounded-lg bg-zinc-100 py-1.5 dark:bg-zinc-900"><dt className="text-zinc-500">{k}</dt><dd className="font-semibold">{fmt(v as number | null)}</dd></div>
            ))}
          </dl>
          <p className="text-xs text-zinc-500">비율 지표는 {m.inningsLabel}이닝 표본으로 코드가 계산 · 출처: <a href={p.sourceUrl} className="underline">{sourceLabel}</a></p>
        </section>

        <section aria-label="추천 사유" className="flex flex-col gap-2">
          <h2 className="font-bold">저장된 조건에서의 추천</h2>
          {recs.length === 0 ? <p className="text-sm text-zinc-500">저장된 조건의 추천 목록에 없습니다.</p> : recs.map(({ c, e, reason }) => (
            <div key={c.id} className="rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
              <p className="text-xs text-zinc-500">“{c.text}”</p>
              <p><b>{e.rank}위</b> · {e.score ?? "—"}점 (측정 가중치 {e.coverage}%)</p>
              <p>{reason ?? "추천 사유 없음"}</p>
            </div>
          ))}
        </section>

        <section aria-label="영상 분석" className="flex flex-col gap-3">
          <h2 className="font-bold">영상 분석 · 근거 영상</h2>
          {analyses.length === 0 ? (
            <p className="text-sm text-zinc-500">아직 영상 분석이 없습니다. 영상 기반 항목(투구폼 일관성, 중심 이동·착지)은 미측정으로 표시됩니다.</p>
          ) : (
            <>
              <SegmentPlayer fallbackSrc={analyses[0].videoSrc} />
              {analyses.map((a) => <div key={a.id} className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800"><AnalysisView a={a} /></div>)}
            </>
          )}
        </section>
      </div>
    </SegmentPlayerProvider>
  );
}
