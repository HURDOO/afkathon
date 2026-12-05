import { Suspense } from "react";
import { PlayerClient } from "./player-client";

export const metadata = { title: "선수 상세 · AI 스카우팅" };

export default function PlayerPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<p className="text-sm text-zinc-500">불러오는 중…</p>}>
        <PlayerClient />
      </Suspense>
    </main>
  );
}
