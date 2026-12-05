"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnalysisView } from "@/components/scout/analysis-view";
import { ErrorBox, Progress } from "@/components/scout/progress";
import { SegmentPlayer, SegmentPlayerProvider } from "@/components/scout/segment-player";
import type { SavedAnalysis } from "@/lib/scout/analysis";
import { fetchWithin, MAX_WAIT, type Busy } from "@/lib/scout/limits";
import { getWorkspace, reevaluateAll, updateWorkspace } from "@/lib/scout/workspace";

interface Video { id: string; title: string; player: string; school: string; src: string; credit: string; sourceUrl: string; playerId: string | null }

export function AnalyzeClient() {
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SavedAnalysis | null>(null);
  const [reeval, setReeval] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    fetch("/api/scout/videos")
      .then((r) => r.json() as Promise<{ videos: Video[] }>)
      .then((d) => {
        setVideos(d.videos);
        setSelected((s) => s ?? d.videos[0]?.id ?? null);
      })
      .catch(() => setError("영상 목록을 불러오지 못했습니다."));
  }, []);

  const video = videos?.find((v) => v.id === selected) ?? null;

  async function onAnalyze() {
    if (!video) return;
    setError(null);
    setAnalysis(null);
    setReeval(null);
    try {
      setBusy({ label: "AI가 영상을 보고 투구 구간·폼·중심 이동·일관성을 분석하는 중", maxSec: MAX_WAIT.analyze });
      const res = await fetchWithin("/api/scout/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videoId: video.id }) }, MAX_WAIT.analyze);
      const data = (await res.json()) as { analysis?: SavedAnalysis; error?: string };
      if (!res.ok || !data.analysis) throw new Error(data.error ?? "영상 분석 실패");
      const a = data.analysis;
      updateWorkspace((w) => ({ ...w, analyses: [a, ...w.analyses] }));
      setAnalysis(a);

      // 새 분석이 저장되면 저장된 조건을 자동으로 다시 평가한다
      const total = getWorkspace().conditions.length;
      if (total) {
        setReeval({ done: 0, total });
        setBusy({ label: `새 분석 결과로 저장된 조건 ${total}개를 자동 재평가하는 중`, maxSec: MAX_WAIT.reevaluatePerCondition * total });
        await reevaluateAll(`${a.playerName} 선수의 새 영상 분석(${a.videoTitle})이 저장되어 자동 재평가했습니다.`, (done, t) => setReeval({ done, total: t }));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <SegmentPlayerProvider>
      <div className="flex flex-col gap-4">
        <section aria-label="데모 영상 목록" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">미리 등록된 데모 영상</h2>
          {videos === null && !error && <p className="text-sm text-zinc-500">불러오는 중…</p>}
          {videos?.length === 0 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              아직 등록된 데모 영상이 없습니다. 이용 허락된 실제 투구 영상이 등록되면 여기서 분석할 수 있습니다.
            </p>
          )}
          <div className="flex flex-col gap-2">
            {videos?.map((v) => (
              <button
                key={v.id} type="button" aria-pressed={v.id === selected} onClick={() => setSelected(v.id)}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left text-sm ${v.id === selected ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-white dark:ring-white" : "border-zinc-300 dark:border-zinc-700"}`}
              >
                <span className="font-semibold">{v.id === selected ? "● " : "○ "}{v.title}</span>
                <span className="text-xs text-zinc-500">{v.school} {v.player} · {v.credit}{v.playerId ? "" : " · 선수 기록 없음"}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={onAnalyze} disabled={!video || !!busy} className="rounded-lg bg-zinc-900 px-5 py-2.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">
              분석 실행
            </button>
            {analysis && !busy && (
              <Link href="/mailing" className="rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white">재추천 결과 보기 →</Link>
            )}
          </div>
          <Progress busy={busy} />
          <ErrorBox message={error} />
          {analysis && !busy && (
            <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
              분석 결과를 <Link href={`/players/${analysis.playerId}`} className="font-semibold underline">{analysis.playerName} 선수 프로필</Link>에 저장했습니다.
              {reeval ? ` 저장된 조건 ${reeval.done}/${reeval.total}개를 자동 재평가했습니다.` : " 저장된 조건이 없어 재평가할 것이 없습니다."}
            </p>
          )}
        </section>

        {video && <SegmentPlayer fallbackSrc={video.src} />}
        {analysis && (
          <section aria-label="영상 분석 결과" className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <h2 className="text-lg font-bold">{analysis.playerName} · 영상 분석 결과</h2>
            <AnalysisView a={analysis} />
          </section>
        )}
      </div>
    </SegmentPlayerProvider>
  );
}
