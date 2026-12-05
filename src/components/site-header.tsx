import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex w-full max-w-6xl items-center gap-5 px-4 py-3 text-sm">
        <Link href="/" className="font-bold">타석노트</Link>
        <Link href="/record" className="text-zinc-600 hover:text-foreground dark:text-zinc-400">경기 기록</Link>
        <Link href="/scout" className="text-zinc-600 hover:text-foreground dark:text-zinc-400">지원자 비교</Link>
      </nav>
    </header>
  );
}
