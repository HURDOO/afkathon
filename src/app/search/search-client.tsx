"use client";
import Link from "next/link";
import { useState } from "react";
import { CriteriaEditor, CriteriaSummary, finalizeCriteria } from "@/components/scout/criteria-editor";
import { ErrorBox, Progress } from "@/components/scout/progress";
import { RecommendationCard } from "@/components/scout/recommendation-card";
import { SegmentPlayer, SegmentPlayerProvider } from "@/components/scout/segment-player";
import { DEMO_QUERY, type Criteria } from "@/lib/scout/criteria";
import { fetchWithin, MAX_WAIT, type Busy } from "@/lib/scout/limits";
import { fetchRecommendation, getWorkspace, reasonCache, updateWorkspace, type RecommendResponse, type Snapshot } from "@/lib/scout/workspace";

export function SearchClient() {
  const [text, setText] = useState(DEMO_QUERY);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<Criteria | null>(null);
  const [draft, setDraft] = useState<Criteria | null>(null);
  const [engine, setEngine] = useState("");
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [query, setQuery] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  async function rank(q: string, c: Criteria, prev: RecommendResponse | null) {
    setBusy({ label: "코드가 조건 필터·지표·점수를 계산하고, AI가 추천 사유를 쓰는 중", maxSec: MAX_WAIT.recommend });
    const cache = prev ? reasonCache({ at: "", recommendation: prev.recommendation, reasons: prev.reasons, reasonError: null }) : {};
    const r = await fetchRecommendation(q, c, getWorkspace().analyses, cache);
    setResult(r);
    setCriteria(r.criteria);
    setDraft(r.criteria);
  }

  async function onRecommend() {
    if (!text.trim()) return setError("찾는 선수 조건을 입력해 주세요.");
    setError(null);
    setResult(null);
    setSavedId(null);
    setEditing(false);
    try {
      setBusy({ label: "AI가 문장을 필수 조건·선호 조건·가중치로 해석하는 중", maxSec: MAX_WAIT.criteria });
      const res = await fetchWithin("/api/scout/criteria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }, MAX_WAIT.criteria);
      const data = (await res.json()) as { criteria?: Criteria; engine?: string; error?: string };
      if (!res.ok || !data.criteria) throw new Error(data.error ?? "조건 해석 실패");
      setEngine(data.engine ?? "");
      setQuery(text);
      await rank(text, data.criteria, null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function onApplyEdit() {
    if (!draft) return;
    setError(null);
    setSavedId(null);
    try {
      await rank(query, finalizeCriteria(draft), result);
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function onSave() {
    if (!result || !criteria) return;
    const id = crypto.randomUUID();
    const snap: Snapshot = { at: new Date().toISOString(), recommendation: result.recommendation, reasons: result.reasons, reasonError: result.reasonError };
    updateWorkspace((w) => ({
      ...w,
      conditions: [{ id, text: query, criteria, createdAt: snap.at, current: snap, previous: null, trigger: null }, ...w.conditions],
    }));
    fetch("/api/scout/conditions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, text: query, criteria }) }).catch(() => {});
    setSavedId(id);
  }

  const rec = result?.recommendation;
  return (
    <SegmentPlayerProvider>
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-3">
          <label htmlFor="query" className="text-sm font-semibold">찾는 선수 조건을 문장으로 적어 주세요</label>
          <textarea
            id="query" rows={3} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="예: 고교 2학년 이하 우완 투수 중 제구력과 탈삼진 능력이 좋고 투구폼이 안정적인 선수"
            className="w-full rounded-xl border border-zinc-300 bg-transparent p-3 text-base dark:border-zinc-700"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={onRecommend} disabled={!!busy} className="rounded-lg bg-zinc-900 px-5 py-2.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">
              추천 받기
            </button>
            {result && criteria && (
              <button type="button" onClick={onSave} disabled={!!busy || !!savedId} className="rounded-lg border-2 border-emerald-600 px-4 py-2 font-semibold text-emerald-700 disabled:opacity-60 dark:text-emerald-300">
                {savedId ? "✔ 저장됨" : "이 조건 저장"}
              </button>
            )}
            {savedId && (
              <Link href="/analyze" className="rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white">다음: 경기 영상 분석 →</Link>
            )}
          </div>
          {savedId && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">조건을 저장했습니다. 새 영상 분석이 저장되면 이 조건으로 자동 재추천합니다.</p>}
          <Progress busy={busy} />
          <ErrorBox message={error} />
        </section>

        {criteria && rec && (
          <section aria-label="AI가 해석한 조건" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold">AI가 해석한 조건</h2>
              <span className="text-xs text-zinc-500">해석: {engine}</span>
              <button type="button" onClick={() => setEditing((v) => !v)} className="ml-auto text-sm underline">{editing ? "수정 닫기" : "조건 수정"}</button>
            </div>
            {criteria.summary && <p className="text-sm text-zinc-600 dark:text-zinc-400">“{criteria.summary}”</p>}
            <CriteriaSummary c={criteria} />
            {editing && draft && (
              <div className="flex flex-col gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <CriteriaEditor value={draft} onChange={setDraft} />
                <div>
                  <button type="button" onClick={onApplyEdit} disabled={!!busy} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">수정한 조건으로 다시 계산</button>
                </div>
              </div>
            )}
          </section>
        )}

        {rec && (
          <section aria-label="추천 목록" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="text-lg font-bold">추천 선수 {rec.ranked.length}명</h2>
              <p className="text-sm text-zinc-500">
                전체 {rec.totalPlayers}명 중 필수 조건 충족 {rec.eligibleBeforeSample}명
                {rec.excludedSmallSample > 0 && ` · 최소 ${criteria?.required.minInnings}이닝 미만 ${rec.excludedSmallSample}명은 표본 부족으로 제외`}
              </p>
            </div>
            {rec.totalPlayers === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">아직 선수 기록이 등록되지 않았습니다. 공식 기록(data/players.csv)이 채워지면 여기에 추천이 나옵니다.</p>}
            {rec.totalPlayers > 0 && rec.ranked.length === 0 && <p className="text-sm text-zinc-500">조건에 맞는 선수가 없습니다. 조건을 수정해 보세요.</p>}
            {result?.reasonError && <ErrorBox message={result.reasonError} />}
            <SegmentPlayer />
            {rec.ranked.map((e) => <RecommendationCard key={e.playerId} e={e} reason={result?.reasons[e.playerId]} reasonError={result?.reasonError} />)}
            <p className="text-xs text-zinc-500">점수는 같은 조건을 통과한 선수들 사이의 상대 순위(0~100)를 가중 평균한 값입니다. 데이터가 없는 항목(미측정)은 점수에 넣지 않고, 측정된 가중치 비율을 따로 표시합니다. 추천 사유: {result?.reasonEngine}</p>
          </section>
        )}
      </div>
    </SegmentPlayerProvider>
  );
}
