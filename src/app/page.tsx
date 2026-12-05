export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold tracking-tight">AFKathon</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        경기 기록과 투구 영상으로 고교 투수를 찾는 스카우팅 도구, Scoutline을 체험해 보세요.
      </p>
      {/* public/scoutline 의 정적 앱이므로 클라이언트 라우팅 대신 일반 링크로 연다 */}
      <a
        href="/scoutline"
        className="w-fit rounded-lg bg-black px-5 py-3 font-medium text-white dark:bg-white dark:text-black"
      >
        예시 데이터로 체험하기
      </a>
    </main>
  );
}
