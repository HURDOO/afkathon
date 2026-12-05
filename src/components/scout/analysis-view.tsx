"use client";
import type { SavedAnalysis, Segment } from "@/lib/scout/analysis";
import { SegmentButton } from "./segment-player";

function Segs({ a, segs, label }: { a: SavedAnalysis; segs: Segment[]; label: string }) {
  if (!segs.length) return <span className="text-xs text-zinc-500">근거 구간 없음</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {segs.map((s, i) => <SegmentButton key={i} src={a.videoSrc} start={s.start} end={s.end} label={`${a.playerName} · ${label}`} />)}
    </span>
  );
}

function Rating({ value }: { value: string }) {
  const tone = value === "판단 불가" ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" : "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100";
  return <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${tone}`}>{value}</span>;
}

export function AnalysisView({ a }: { a: SavedAnalysis }) {
  const r = a.result;
  const setups = [...new Set(r.pitches.map((p) => p.setup))].join(", ") || "판단 불가";
  const slots = [...new Set(r.pitches.map((p) => p.armSlot))].join(", ") || "판단 불가";
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-xs text-zinc-500">
        {a.videoTitle} · 분석 {new Date(a.createdAt).toLocaleString("ko-KR")} · 분석 모델 {a.engine} · 출처: AI 영상 분석 (공식 기록 아님)
      </p>
      <section aria-label="투구 장면 구간" className="flex flex-col gap-2">
        <h3 className="font-bold">투구 장면 구간 ({r.pitches.length}개)</h3>
        {r.pitches.length === 0 && <p className="text-zinc-500">투구 장면을 찾지 못했습니다.</p>}
        <ol className="flex flex-col gap-1.5">
          {r.pitches.map((p, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <span className="w-12 font-semibold">#{i + 1}</span>
              <SegmentButton src={a.videoSrc} start={p.start} end={p.end} label={`${a.playerName} 투구 #${i + 1}`} />
              <span>{p.setup} · {p.armSlot}</span>
              {p.note && <span className="text-zinc-500">{p.note}</span>}
            </li>
          ))}
        </ol>
      </section>
      <dl className="grid gap-3">
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <dt className="font-bold">준비 자세·동작 유형</dt>
          <dd>준비 자세: {setups} · 팔 각도: {slots}</dd>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <dt className="font-bold">투구폼 특성</dt>
          <dd>{r.delivery.summary}</dd>
          <dd><Segs a={a} segs={r.delivery.evidence} label="투구폼" /></dd>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <dt className="flex items-center gap-2 font-bold">중심 이동·착지 <Rating value={r.weightTransfer.rating} /></dt>
          <dd>{r.weightTransfer.summary}</dd>
          <dd><Segs a={a} segs={r.weightTransfer.evidence} label="중심 이동·착지" /></dd>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <dt className="flex items-center gap-2 font-bold">장면 간 일관성 <Rating value={r.consistency.rating} /></dt>
          <dd>{r.consistency.summary}</dd>
          <dd><Segs a={a} segs={r.consistency.evidence} label="일관성" /></dd>
        </div>
        <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
          <dt className="font-bold">분석 한계 (미측정)</dt>
          <dd>
            <ul className="list-disc pl-5">
              {r.limitations.length ? r.limitations.map((l, i) => <li key={i}>{l}</li>) : <li>모델이 한계를 보고하지 않았습니다.</li>}
              <li>구속·회전수·관절 각도는 검증된 측정 장비 데이터가 없어 제공하지 않습니다.</li>
            </ul>
          </dd>
        </div>
      </dl>
    </div>
  );
}
