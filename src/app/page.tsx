export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold tracking-tight">AFKathon</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        아이디어 확정 후 이 화면을 서비스 첫 화면으로 교체합니다.
      </p>
      <button
        type="button"
        className="w-fit rounded-lg bg-black px-5 py-3 font-medium text-white dark:bg-white dark:text-black"
      >
        예시 데이터로 체험하기
      </button>
    </main>
  );
}
