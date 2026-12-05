// 필터·선택용 토글 버튼. 심사 로봇이 클릭할 수 있도록 <select> 대신 button + aria-pressed를 쓴다.
export function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`press rounded-full border px-3 py-1.5 text-sm font-medium ${
        pressed
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-black"
          : "border-zinc-300 hover:border-zinc-500 dark:border-zinc-700"
      }`}
    >
      {children}
    </button>
  );
}
