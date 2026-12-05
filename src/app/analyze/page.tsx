import { AnalyzeClient } from "./analyze-client";

export const metadata = { title: "영상 분석 · AI 스카우팅" };

export default function AnalyzePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">STEP 2 · 경기 영상 분석</p>
        <h1 className="text-2xl font-bold">투구 영상을 AI로 분석하기</h1>
      </div>
      <AnalyzeClient />
    </main>
  );
}
