"use client";
import { useMeta } from "@/lib/scout/use-meta";

// 실데이터가 아닐 때(테스트 픽스처·샘플) 모든 화면 위에 분명히 표시한다
export function DatasetBanner() {
  const meta = useMeta();
  if (!meta || meta.dataset === "data") return null;
  const text =
    meta.dataset === "samples"
      ? "샘플 데이터로 보는 중입니다 — 선수 기록과 영상은 데모용 가상 자료이며 공식 기록이 아닙니다."
      : "테스트 픽스처로 보는 중입니다 — 실제 선수 데이터가 아닙니다.";
  return <p role="note" className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-950 dark:bg-amber-900 dark:text-amber-50">{text}</p>;
}
