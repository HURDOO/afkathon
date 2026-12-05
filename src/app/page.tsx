import Link from "next/link";
import { Dashboard } from "./dashboard";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10">
      <section className="flex flex-col gap-4">
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">고교 야구 스카우터를 위한 AI 스카우팅 자동화</p>
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          원하는 투수를 문장으로 등록하면,
          <br />
          AI가 찾아서 메일로 보내 드립니다
        </h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/search" className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-white dark:text-black">
            예시 데이터로 체험하기
          </Link>
        </div>
        <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
          공식 기록의 지표 계산·필터·순위는 코드가 하고, AI는 조건 해석·영상 관찰·추천 사유 작성만 맡습니다.
          모든 추천에 조건 충족 여부, 기록 출처, 근거 영상 구간, 측정하지 못한 항목을 함께 보여 줍니다.
        </p>
      </section>

      <ol className="grid gap-3 sm:grid-cols-3">
        {[
          ["STEP 1", "맞춤형 선수 추천", "조건 문장 → AI가 필수·선호 조건과 가중치로 해석 → 공식 기록으로 순위 계산"],
          ["STEP 2", "경기 영상 분석", "데모 영상을 Gemini가 분석 → 투구 구간·폼·중심 이동·일관성을 선수 프로필에 저장"],
          ["STEP 3", "자동 재추천·메일링", "새 분석이 저장되면 저장된 조건을 다시 평가하고 바뀐 부분을 리포트 메일로 발송"],
        ].map(([step, title, body]) => (
          <li key={step} className="flex flex-col gap-1 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{step}</span>
            <span className="font-bold">{title}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{body}</span>
          </li>
        ))}
      </ol>

      <Dashboard />
    </main>
  );
}
