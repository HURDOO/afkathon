"use client";
import Link from "next/link";
import { MailLog } from "@/components/scout/mail-log";
import { useMeta } from "@/lib/scout/use-meta";
import { useWorkspace } from "@/lib/scout/workspace";

function Card({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="flex items-baseline justify-between font-bold">{title}<Link href={href} className="text-xs font-normal text-zinc-500 underline">전체 보기</Link></h2>
      {children}
    </section>
  );
}

export function Dashboard() {
  const w = useWorkspace();
  const meta = useMeta();
  const top = w.conditions.flatMap((c) => c.current.recommendation.ranked.slice(0, 3).map((e) => ({ c, e })));
  return (
    <div className="flex flex-col gap-3">
      {meta && (
        <p className="text-xs text-zinc-500">
          공식 기록 선수 {meta.playerCount}명 · 데모 영상 {meta.videoCount}개{meta.fixtures ? " · 테스트 픽스처 모드" : ""}
          {meta.playerCount === 0 && " — 공식 기록(data/players.csv)이 아직 비어 있어 추천 결과가 나오지 않습니다."}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="추천 선수" href="/mailing">
          {top.length === 0 ? <p className="text-sm text-zinc-500">조건을 저장하면 추천 선수가 여기에 나옵니다.</p> : (
            <ol className="flex flex-col gap-1 text-sm">
              {top.map(({ c, e }) => (
                <li key={c.id + e.playerId}><b>{e.rank}위</b> <Link href={`/players/${e.playerId}`} className="underline">{e.name}</Link> <span className="text-zinc-500">{e.school} · {e.score ?? "—"}점 · {e.metrics.inningsLabel}이닝</span></li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="저장된 조건" href="/mailing">
          {w.conditions.length === 0 ? <p className="text-sm text-zinc-500">아직 저장된 조건이 없습니다.</p> : (
            <ul className="flex flex-col gap-1 text-sm">{w.conditions.map((c) => <li key={c.id}>“{c.text}” <span className="text-zinc-500">· {new Date(c.current.at).toLocaleString("ko-KR")} 평가</span></li>)}</ul>
          )}
        </Card>
        <Card title="최근 영상 분석" href="/analyze">
          {w.analyses.length === 0 ? <p className="text-sm text-zinc-500">아직 분석한 영상이 없습니다.</p> : (
            <ul className="flex flex-col gap-1 text-sm">{w.analyses.slice(0, 5).map((a) => <li key={a.id}><Link href={`/players/${a.playerId}`} className="underline">{a.playerName}</Link> <span className="text-zinc-500">· {a.videoTitle} · 일관성 {a.result.consistency.rating}</span></li>)}</ul>
          )}
        </Card>
        <Card title="최근 발송" href="/mailing">
          <MailLog entries={w.mailLog} limit={3} />
        </Card>
      </div>
    </div>
  );
}
