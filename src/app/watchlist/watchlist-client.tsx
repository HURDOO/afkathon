"use client";
import Link from "next/link";
import { WatchButton } from "@/components/scout/recommendation-card";
import { fmt } from "@/lib/scout/metrics";
import { useSourceLabel } from "@/lib/scout/use-meta";
import { usePlayers } from "@/lib/scout/use-players";
import { useWorkspace } from "@/lib/scout/workspace";

export function WatchlistClient() {
  const w = useWorkspace();
  const { players } = usePlayers();
  const sourceLabel = useSourceLabel();
  if (!w.watchlist.length) return <p className="text-sm text-zinc-500">관심 선수가 없습니다. 추천 카드의 ‘☆ 관심 선수에 추가’를 누르면 여기에 모입니다.</p>;
  if (!players) return <p className="text-sm text-zinc-500">불러오는 중…</p>;
  const list = w.watchlist.map((id) => players.find((p) => p.id === id)).filter((p) => !!p);
  return (
    <div className="overflow-x-auto">
      <table aria-label="관심 선수 비교" className="w-full min-w-[560px] text-sm tabular-nums">
        <thead className="text-left text-xs text-zinc-500">
          <tr>{["선수", "이닝", "K/9", "BB/9", "K/BB", "WHIP", "ERA", "영상 분석", ""].map((h) => <th key={h} className="px-2 py-1 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {list.map((p) => {
            const a = w.analyses.find((x) => x.playerId === p.id);
            return (
              <tr key={p.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-2 py-2"><Link href={`/players/${p.id}`} className="font-semibold underline">{p.name}</Link><div className="text-xs text-zinc-500">{p.school} {p.grade}학년 {p.throws === "R" ? "우완" : "좌완"}</div></td>
                <td className="px-2">{p.metrics.inningsLabel}</td>
                <td className="px-2">{fmt(p.metrics.k9)}</td>
                <td className="px-2">{fmt(p.metrics.bb9)}</td>
                <td className="px-2">{fmt(p.metrics.kbb)}</td>
                <td className="px-2">{fmt(p.metrics.whip)}</td>
                <td className="px-2">{fmt(p.metrics.era)}</td>
                <td className="px-2 text-xs">{a ? `일관성 ${a.result.consistency.rating} · 착지 ${a.result.weightTransfer.rating}` : "미측정"}</td>
                <td className="px-2"><WatchButton playerId={p.id} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-zinc-500">비율 지표는 각 선수의 이닝 표본 기준 · 출처: {sourceLabel}</p>
    </div>
  );
}
