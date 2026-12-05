import Link from "next/link";

const ROLES = [
  { who: "팀 기록원", does: "“주자 1루, 헛스윙 삼진”처럼 말하면 상황·결과·영상 시점이 저장됩니다." },
  { who: "선수", does: "본인 하이라이트를 올리면 출처가 표시된 채 지원 프로필에 붙습니다." },
  { who: "스카우트·선발 담당", does: "지원자 두 명을 열고 보고 싶은 상황만 골라 그 장면부터 바로 봅니다." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-12">
      <section className="flex flex-col gap-5">
        <p className="text-sm font-medium text-zinc-500">독립야구단 트라이아웃 지원자 검토</p>
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          전체 경기 영상 대신,
          <br />
          보고 싶은 타석만 바로 재생하세요
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          “두 투수의 최근 3경기, 주자 있을 때 삼진과 볼넷” 같은 조건을 고르면 투수별 해당 타석이 뜨고, 누르면 그 장면부터 재생됩니다.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/scout" className="rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white dark:bg-white dark:text-black">
            예시 데이터로 체험하기
          </Link>
          <Link href="/record" className="rounded-lg border border-zinc-300 px-5 py-3 font-medium dark:border-zinc-700">
            기록원 화면 보기
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {ROLES.map((r) => (
          <div key={r.who} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <h2 className="font-bold">{r.who}</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{r.does}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
