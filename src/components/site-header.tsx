import Link from "next/link";

const NAV = [
  ["/search", "선수 탐색"],
  ["/analyze", "영상 분석"],
  ["/mailing", "메일링"],
  ["/watchlist", "관심 선수"],
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <Link href="/" className="font-bold">⚾ AI 스카우팅</Link>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className="text-zinc-600 hover:text-foreground dark:text-zinc-400">{label}</Link>
        ))}
      </nav>
    </header>
  );
}
