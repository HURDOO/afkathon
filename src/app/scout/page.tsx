import { Suspense } from "react";
import { ScoutBoard } from "./scout-board";

export const metadata = { title: "스카우트 비교 · 타석노트" };

export default function ScoutPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm text-zinc-500">2026 독립야구단 공동 트라이아웃 · 투수 지원자</p>
        <h1 className="text-2xl font-bold">보고 싶은 상황만 골라서 비교하기</h1>
      </div>
      <Suspense>
        <ScoutBoard />
      </Suspense>
    </main>
  );
}
