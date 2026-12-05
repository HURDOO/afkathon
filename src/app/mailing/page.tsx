import { MailingClient } from "./mailing-client";

export const metadata = { title: "메일링 · AI 스카우팅" };

export default function MailingPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div>
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">STEP 3 · 자동 재추천과 메일링</p>
        <h1 className="text-2xl font-bold">새 데이터로 다시 찾은 추천 리포트</h1>
      </div>
      <MailingClient />
    </main>
  );
}
