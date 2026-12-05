import { WatchlistClient } from "./watchlist-client";

export const metadata = { title: "관심 선수 · AI 스카우팅" };

export default function WatchlistPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">관심 선수</h1>
      <WatchlistClient />
    </main>
  );
}
