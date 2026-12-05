import { GameCenter } from "./game-center";

export const metadata = { title: "경기 기록 · 타석노트" };

export default function RecordPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <GameCenter />
    </main>
  );
}
