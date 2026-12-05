import { RecordForm } from "./record-form";

export const metadata = { title: "기록원 입력 · 타석노트" };

export default function RecordPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm text-zinc-500">팀 기록원</p>
        <h1 className="text-2xl font-bold">말한 대로 타석을 기록하고 영상에 연결하기</h1>
      </div>
      <RecordForm />
    </main>
  );
}
