"use client";
import { describeRequired, normalizeWeights, PREF_KEYS, PREFS, type Criteria } from "@/lib/scout/criteria";

// AI가 해석한 조건을 스카우터가 고친다. select 대신 버튼 그룹 (심사 로봇 제약).

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-1 text-sm ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-black" : "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"}`}>
      {children}
    </button>
  );
}

export function CriteriaSummary({ c }: { c: Criteria }) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p><span className="mr-2 font-semibold">필수 조건</span>{describeRequired(c.required).join(" · ")}</p>
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <span className="font-semibold">선호 조건·가중치</span>
        {c.preferences.map((p) => (
          <span key={p.key}>{PREFS[p.key].label} <b>{p.weight}%</b>{PREFS[p.key].source === "video" ? <span className="text-zinc-500"> (영상)</span> : null}</span>
        ))}
      </p>
    </div>
  );
}

export function CriteriaEditor({ value, onChange }: { value: Criteria; onChange: (c: Criteria) => void }) {
  const r = value.required;
  const setReq = (patch: Partial<Criteria["required"]>) => onChange({ ...value, required: { ...r, ...patch } });
  const gradeKey = `${r.minGrade ?? ""}-${r.maxGrade ?? ""}`;
  const used = new Set(value.preferences.map((p) => p.key));
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 font-semibold">학년</span>
        {[["전체", null, null], ["1학년", 1, 1], ["2학년 이하", null, 2], ["2학년 이상", 2, null], ["3학년", 3, 3]].map(([label, min, max]) => (
          <Toggle key={label as string} on={gradeKey === `${min ?? ""}-${max ?? ""}`} onClick={() => setReq({ minGrade: min as number | null, maxGrade: max as number | null })}>{label}</Toggle>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 font-semibold">투구 손</span>
        {([["무관", null], ["우완", "R"], ["좌완", "L"]] as const).map(([label, t]) => (
          <Toggle key={label} on={r.throws === t} onClick={() => setReq({ throws: t })}>{label}</Toggle>
        ))}
      </div>
      <label className="flex flex-wrap items-center gap-2">
        <span className="w-16 font-semibold">최소 이닝</span>
        <input
          type="number" min={0} max={200} inputMode="numeric" placeholder="최소 이닝 (기본 10)"
          value={r.minInnings}
          onChange={(e) => setReq({ minInnings: Math.max(0, Number(e.target.value) || 0) })}
          className="w-28 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
        />
        <span className="text-xs text-zinc-500">이보다 적게 던진 투수는 표본 부족으로 뺍니다</span>
      </label>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">선호 조건 가중치 <span className="font-normal text-zinc-500">(계산할 때 합 100으로 맞춤)</span></span>
        {value.preferences.map((p) => (
          <div key={p.key} className="flex flex-wrap items-center gap-2">
            <span className="min-w-36">{PREFS[p.key].label}</span>
            <input
              type="number" min={1} max={100} inputMode="numeric" placeholder="가중치 %" aria-label={`${PREFS[p.key].label} 가중치`}
              value={p.weight}
              onChange={(e) => onChange({ ...value, preferences: value.preferences.map((q) => (q.key === p.key ? { ...q, weight: Math.max(1, Number(e.target.value) || 1) } : q)) })}
              className="w-20 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            />
            <button type="button" disabled={value.preferences.length <= 1} onClick={() => onChange({ ...value, preferences: value.preferences.filter((q) => q.key !== p.key) })} className="text-xs text-zinc-500 underline disabled:opacity-40">빼기</button>
            <span className="basis-full text-xs text-zinc-500 sm:basis-auto">{PREFS[p.key].basis}</span>
          </div>
        ))}
        <div className="flex flex-wrap gap-1.5">
          {PREF_KEYS.filter((k) => !used.has(k)).map((k) => (
            <button key={k} type="button" onClick={() => onChange({ ...value, preferences: [...value.preferences, { key: k, weight: 10 }] })} className="rounded-full border border-dashed border-zinc-400 px-2.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400">+ {PREFS[k].label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

export const finalizeCriteria = (c: Criteria): Criteria => ({ ...c, preferences: normalizeWeights(c.preferences) });
