import { Suspense } from "react";
import { ScoutBoard } from "./scout-board";

export const metadata = { title: "스카우트 비교 · 타석노트" };

export default function ScoutPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm text-zinc-500">2026 봉황대기 16강 충암고 2 : 1 강릉고 · 실제 기록과 KBSA 공식 중계 영상</p>
        <h1 className="text-2xl font-bold">보고 싶은 상황만 골라서 두 투수 비교하기</h1>
        <p className="mt-1 text-xs text-zinc-500">기록·영상 출처: 대한야구소프트볼협회(KBSA), 사용 허락을 받아 시연에 사용합니다.</p>
      </div>
      <Suspense>
        <ScoutBoard />
      </Suspense>
    </main>
  );
}
