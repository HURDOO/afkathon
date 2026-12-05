"use client";
import Link from "next/link";
import { useState } from "react";
import { CriteriaSummary } from "@/components/scout/criteria-editor";
import { MailLog } from "@/components/scout/mail-log";
import { ErrorBox, Progress } from "@/components/scout/progress";
import { RecommendationCard } from "@/components/scout/recommendation-card";
import { SegmentPlayer, SegmentPlayerProvider } from "@/components/scout/segment-player";
import { fetchWithin, MAX_WAIT, type Busy } from "@/lib/scout/limits";
import { fmt } from "@/lib/scout/metrics";
import { diffRankings, type RankChange } from "@/lib/scout/recommend";
import { useMeta } from "@/lib/scout/use-meta";
import { unmeasured, updateWorkspace, useWorkspace, type MailLogEntry, type SavedCondition } from "@/lib/scout/workspace";

const MAIL_TOP = 5;

function changesOf(c: SavedCondition): RankChange[] {
  if (!c.previous) return [];
  const pick = (s: typeof c.current) => s.recommendation.ranked.map((e) => ({ playerId: e.playerId, name: e.name, rank: e.rank, score: e.score, fingerprint: e.fingerprint }));
  return diffRankings(pick(c.previous), pick(c.current));
}

function describe(ch: RankChange) {
  const parts: string[] = [];
  if (ch.before === null) parts.push(`새로 ${ch.after}위`);
  else if (ch.after === null) parts.push(`${ch.before}위 → 추천 밖`);
  else if (ch.before !== ch.after) parts.push(`${ch.before}위 → ${ch.after}위`);
  if (ch.scoreBefore !== ch.scoreAfter && ch.before !== null && ch.after !== null) parts.push(`점수 ${ch.scoreBefore ?? "—"} → ${ch.scoreAfter ?? "—"}`);
  if (ch.reasonChanged) parts.push("추천 사유 갱신");
  return parts.join(" · ");
}

export function MailingClient() {
  const w = useWorkspace();
  const meta = useMeta();
  // 직접 고치기 전까지는 서버 기본 수신 주소(MAIL_TO_DEFAULT)를 쓴다
  const [edited, setTo] = useState<string | null>(null);
  const to = edited ?? meta?.mailTo ?? "";
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<MailLogEntry | null>(null);

  async function onSend() {
    setError(null);
    setLast(null);
    if (!w.conditions.length) return setError("저장된 조건이 없습니다. 먼저 선수 탐색에서 조건을 저장해 주세요.");
    const reports = w.conditions.map((c) => {
      const changes = new Map(changesOf(c).map((x) => [x.playerId, x]));
      return {
        conditionText: c.text,
        items: c.current.recommendation.ranked.slice(0, MAIL_TOP).map((e) => {
          const ch = changes.get(e.playerId);
          return {
            rank: e.rank, name: e.name, school: e.school, grade: e.grade, throws: e.throws, innings: e.metrics.inningsLabel,
            stats: `K/9 ${fmt(e.metrics.k9)} · BB/9 ${fmt(e.metrics.bb9)} · K/BB ${fmt(e.metrics.kbb)} · WHIP ${fmt(e.metrics.whip)} · ERA ${fmt(e.metrics.era)}`,
            score: e.score, coverage: e.coverage,
            reason: c.current.reasons[e.playerId] ?? "추천 사유 없음 (AI 생성 실패)",
            change: ch ? describe(ch) : "",
            unmeasured: unmeasured(e),
            sourceUrl: e.sourceUrl,
            profilePath: `/players/${e.playerId}`,
          };
        }),
      };
    });
    setBusy({ label: "추천 리포트 메일을 보내는 중", maxSec: MAX_WAIT.mail });
    try {
      const res = await fetchWithin("/api/scout/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to, reports,
          sentDigests: w.mailLog.filter((m) => m.status === "sent").map((m) => m.digest),
          trigger: w.conditions.find((c) => c.trigger)?.trigger ?? "저장된 조건의 최신 추천 결과입니다.",
        }),
      }, MAX_WAIT.mail);
      const data = (await res.json()) as MailLogEntry & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "발송 실패");
      const entry: MailLogEntry = { id: data.id, at: data.at, to: data.to, status: data.status, detail: data.detail, digest: data.digest, players: data.players };
      updateWorkspace((x) => ({ ...x, mailLog: [entry, ...x.mailLog] }));
      setLast(entry);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const anyChange = w.conditions.some((c) => c.previous);
  return (
    <SegmentPlayerProvider>
      <div className="flex flex-col gap-5">
        <section aria-label="리포트 메일 발송" className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
          <label htmlFor="mail-to" className="text-sm font-semibold">받는 사람</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="mail-to" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="받는 사람 이메일 (예: scout@example.com)"
              className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
            />
            <button type="button" onClick={onSend} disabled={!!busy} className="rounded-lg bg-zinc-900 px-5 py-2.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">
              추천 리포트 메일 보내기
            </button>
          </div>
          <p className="text-xs text-zinc-500">저장된 조건 {w.conditions.length}개의 상위 {MAIL_TOP}명과 바뀐 부분을 보냅니다. 같은 추천 결과는 같은 주소로 두 번 보내지 않습니다.{meta && !meta.mailConfigured && !meta.fixtures ? " (서버에 메일 발송 설정이 아직 없습니다)" : ""}</p>
          <Progress busy={busy} />
          <ErrorBox message={error} />
          {last && (
            <p role="status" className="text-sm font-medium">
              {last.status === "sent" ? `✔ ${last.to}로 발송했습니다.` : last.status === "skipped_duplicate" ? "같은 추천 결과를 이미 보내서 다시 보내지 않았습니다." : last.status === "test_mode" ? "테스트 모드: 실제로 보내지 않고 기록만 남겼습니다." : `발송 실패: ${last.detail}`}
            </p>
          )}
        </section>

        {w.conditions.length === 0 && (
          <p className="text-sm text-zinc-500">저장된 조건이 없습니다. <Link href="/search" className="underline">선수 탐색</Link>에서 조건을 저장하면 새 데이터가 들어올 때마다 자동으로 다시 평가합니다.</p>
        )}

        {w.conditions.map((c) => {
          const changes = changesOf(c);
          const byId = new Map(changes.map((x) => [x.playerId, x]));
          const changed = changes.filter((x) => x.before !== x.after || x.reasonChanged);
          return (
            <section key={c.id} aria-label="재추천 결과" className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="text-lg font-bold">재추천 결과</h2>
                <p className="text-sm">조건: “{c.text}”</p>
                <CriteriaSummary c={c.criteria} />
                <p className="text-xs text-zinc-500">마지막 평가 {new Date(c.current.at).toLocaleString("ko-KR")}{c.trigger ? ` · ${c.trigger}` : ""}</p>
              </div>
              {c.previous ? (
                <div aria-label="바뀐 부분" role="group" className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
                  <p className="mb-1 font-semibold">바뀐 부분 {changed.length}건</p>
                  {changed.length === 0 ? <p>순위와 추천 사유에 변화가 없습니다.</p> : (
                    <ul className="list-disc pl-5">{changed.map((x) => <li key={x.playerId}><b>{x.name}</b> — {describe(x)}</li>)}</ul>
                  )}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">아직 새 데이터로 재평가되지 않았습니다. 영상 분석 결과가 저장되면 자동으로 다시 평가합니다.</p>
              )}
              {c.current.reasonError && <ErrorBox message={c.current.reasonError} />}
              {c.current.recommendation.ranked.map((e) => {
                const ch = byId.get(e.playerId);
                return <RecommendationCard key={e.playerId} e={e} reason={c.current.reasons[e.playerId]} reasonError={c.current.reasonError} change={ch} highlightReason={ch?.reasonChanged || ch?.before === null} />;
              })}
            </section>
          );
        })}
        {anyChange && <SegmentPlayer />}

        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">발송 기록</h2>
          <MailLog entries={w.mailLog} />
        </section>
      </div>
    </SegmentPlayerProvider>
  );
}
