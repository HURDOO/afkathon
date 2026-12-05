import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex w-full max-w-5xl items-center gap-4 px-4 py-3 text-sm">
        <Link href="/" className="font-bold">타석노트</Link>
        <Link href="/scout" className="text-zinc-600 hover:text-foreground dark:text-zinc-400">스카우트 비교</Link>
        <Link href="/record" className="text-zinc-600 hover:text-foreground dark:text-zinc-400">기록원 입력</Link>
      </nav>
    </header>
  );
}
