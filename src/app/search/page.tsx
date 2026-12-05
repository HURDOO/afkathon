import { SearchClient } from "./search-client";

export const metadata = { title: "선수 탐색 · AI 스카우팅" };

export default function SearchPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">STEP 1 · 맞춤형 선수 추천</p>
        <h1 className="text-2xl font-bold">원하는 투수를 문장으로 찾기</h1>
      </div>
      <SearchClient />
    </main>
  );
}
