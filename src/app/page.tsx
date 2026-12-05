import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 px-4 py-12">
      <section className="animate-fade-up flex flex-col gap-5">
        <p className="text-sm font-medium text-zinc-500">고교야구 투수 스카우팅</p>
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          경기 영상 전체를 돌려보지 말고,
          <br />
          보고 싶은 타석만 바로 보세요
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          기록원이 경기 중에 남긴 타석 기록이 중계 영상 시점과 연결됩니다. 스카우트는 “주자 있을 때 삼진·볼넷”처럼 상황을 고르면 두 투수의 해당 장면을 나란히 비교할 수 있어요. 예시는 2026 봉황대기 16강 충암고–강릉고 실제 경기 기록(KBSA)입니다.
        </p>
        <div>
          <Link href="/scout" className="press inline-block rounded-lg bg-zinc-900 px-6 py-3 font-medium text-white dark:bg-white dark:text-black">
            예시 데이터로 체험하기
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <RoleCard
          href="/scout"
          who="스카우트 · 선발 담당자"
          title="투수 비교"
          body="충암고 김지율과 강릉고 김민찬을 놓고 위기 상황, 득점권 승부처럼 보고 싶은 장면만 골라 바로 재생합니다."
          cta="투수 비교하기 →"
        />
        <RoleCard
          href="/record"
          who="팀 기록원"
          title="경기 기록"
          body="타석 결과 버튼을 누르거나 말로 기록하면 스코어보드·주자 상황·투수 기록이 자동으로 갱신됩니다."
          cta="경기 기록 열기 →"
        />
      </section>
    </main>
  );
}

function RoleCard({ href, who, title, body, cta }: { href: string; who: string; title: string; body: string; cta: string }) {
  return (
    <Link href={href} className="press flex flex-col gap-2 rounded-2xl border border-zinc-200 p-5 transition-shadow hover:border-zinc-400 hover:shadow-md dark:border-zinc-800">
      <span className="text-sm text-zinc-500">{who}</span>
      <span className="text-xl font-bold">{title}</span>
      <span className="text-sm text-zinc-600 dark:text-zinc-400">{body}</span>
      <span className="mt-2 text-sm font-medium">{cta}</span>
    </Link>
  );
}
