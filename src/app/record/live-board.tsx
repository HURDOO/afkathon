import { useState } from "react";
import { pitcherName } from "@/data/demo";
import { battingLineup, formatInnings, pitcherLine, type GameState, type LineupSlot, type LiveGame, type PlayLog } from "@/lib/game-sim";
import type { ResultType } from "@/lib/types";
import { PitchSequence } from "./game-widgets";

// 중계 화면처럼 "지금 이 순간"을 보여 주는 영역: 필드 + 매치업 + 타순

const BANNER_STYLE: Record<ResultType, string> = {
  K: "bg-blue-600 text-white",
  BB: "bg-amber-500 text-white",
  HIT: "bg-rose-600 text-white",
  OUT: "bg-zinc-800 text-white",
};
const RESULT_CHIP: Record<ResultType, string> = {
  K: "bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-100",
  BB: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
  HIT: "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-100",
  OUT: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
};

export function LiveBoard({ game, state }: { game: LiveGame; state: GameState }) {
  // 타석이 끝난 순간(타석 수가 늘어난 렌더)에만 결과 배너를 띄운다. 처음 열 때·취소할 때는 띄우지 않는다
  const [seen, setSeen] = useState(state.plays.length);
  const [banner, setBanner] = useState<PlayLog | null>(null);
  if (state.plays.length !== seen) {
    setSeen(state.plays.length);
    setBanner(state.plays.length > seen ? state.plays.at(-1)! : null);
  }

  const lineup = battingLineup(game, state);
  const atBat = lineup.find((s) => s.status === "atbat")!;
  const onDeck = lineup.find((s) => s.status === "ondeck")!;
  const battingTeam = state.half === "초" ? game.away.name : game.home.name;
  const pitcher = pitcherLine(state, state.pitcherId);

  return (
    <section aria-label="현재 상황" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="grid items-center gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="order-2 md:order-1">
          <Field state={state} atBat={atBat} onDeck={onDeck} />
        </div>

        <div className="relative order-1 flex min-w-0 flex-col gap-3 md:order-2">
          <p className="flex items-center gap-2 text-sm font-bold text-red-600">
            <span className="live-dot size-2 rounded-full bg-red-600" />
            지금 타석 · {state.inning}회{state.half} {battingTeam} 공격
          </p>
          <div key={atBat.label} className={banner ? "animate-batter-in" : "animate-fade-up"}>
            <p className="text-3xl font-black tracking-tight sm:text-4xl">
              <span className="mr-2 text-zinc-400">{atBat.order}</span>
              {atBat.name}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-500">오늘</span>
              {atBat.results.length === 0 && <span className="text-zinc-500">첫 타석</span>}
              {atBat.results.map((r, i) => (
                <span key={i} className={`rounded px-1.5 py-0.5 font-medium ${RESULT_CHIP[r.result]}`}>
                  {r.inning}회 {r.detail}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900">
            <BigCount state={state} />
            <div className="min-w-0 text-sm">
              <p>
                <span className="text-zinc-500">투수</span> <b>{pitcherName(state.pitcherId)}</b>
              </p>
              <p className="text-xs text-zinc-500">
                오늘 {formatInnings(pitcher.outs)}이닝 · 삼진 {pitcher.K} · 볼넷 {pitcher.BB} · {pitcher.R}실점
              </p>
            </div>
          </div>
          {state.pitches.length > 0 ? <PitchSequence pitches={state.pitches} /> : <p className="text-xs text-zinc-500">초구 대기 중</p>}

          {banner && (
            <div
              key={banner.eventId}
              aria-hidden
              className={`animate-result-banner pointer-events-none absolute -inset-1 flex flex-col justify-center gap-1 rounded-xl px-5 ${BANNER_STYLE[banner.result]}`}
            >
              <span className="text-3xl font-black tracking-tight">
                {banner.detail}
                {banner.runs > 0 && <span className="ml-2">+{banner.runs}점</span>}
              </span>
              <span className="text-sm opacity-90">
                {banner.batter}
                {banner.pitches.length > 0 && ` · ${banner.pitches.length}구 ${banner.balls}-${Math.min(banner.strikes, 3)}`}
              </span>
              {banner.outsAfter === 3 && <span className="text-sm font-bold">3아웃 · 공수 교대</span>}
            </div>
          )}
        </div>
      </div>

      <LineupStrip lineup={lineup} team={battingTeam} />
    </section>
  );
}

function BigCount({ state }: { state: GameState }) {
  const row = (label: string, n: number, max: number, color: string) => (
    <span className="flex items-center gap-1.5">
      <span className="w-3 text-xs font-bold text-zinc-500">{label}</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`size-3.5 rounded-full ${i < n ? `${color} animate-dot-in` : "border border-zinc-300 dark:border-zinc-600"}`} />
      ))}
    </span>
  );
  return (
    <div className="flex shrink-0 flex-col gap-1" aria-label={`볼카운트 ${state.balls}볼 ${state.strikes}스트라이크 ${state.outs}아웃`}>
      {row("B", state.balls, 3, "bg-emerald-500")}
      {row("S", state.strikes, 2, "bg-amber-400")}
      {row("O", state.outs, 2, "bg-red-500")}
    </div>
  );
}

// ── 필드: 마운드의 투수, 타석의 타자, 베이스의 주자, 대기 타석 ─────────────────
const HOME = { x: 110, y: 160 };
const BASES = [
  { x: 160, y: 110, label: "1루" },
  { x: 110, y: 60, label: "2루" },
  { x: 60, y: 110, label: "3루" },
];

function Field({ state, atBat, onDeck }: { state: GameState; atBat: LineupSlot; onDeck: LineupSlot }) {
  const runners = state.bases.flatMap((name, i) => (name ? [{ name, ...BASES[i] }] : []));
  const lastRuns = state.feed.at(-1)?.log.runs ?? 0;
  return (
    <svg
      viewBox="0 0 220 196"
      className="mx-auto w-full max-w-[260px] overflow-visible md:max-w-[360px]"
      role="img"
      aria-label="필드"
      style={{ "--hx": `${HOME.x}px`, "--hy": `${HOME.y}px` } as React.CSSProperties}
    >
      {/* 외야 잔디 · 내야 흙 · 파울 라인 */}
      <path d="M110 172 L4 66 A150 150 0 0 1 216 66 Z" className="fill-emerald-50 dark:fill-emerald-950/40" />
      <path d="M110 172 L52 114 Q110 30 168 114 Z" className="fill-amber-50 dark:fill-amber-950/30" />
      <path d="M110 160 L4 54 M110 160 L216 54" className="stroke-zinc-300 dark:stroke-zinc-700" strokeWidth={1} />
      <path d={`M${HOME.x} ${HOME.y} L160 110 L110 60 L60 110 Z`} className="fill-none stroke-zinc-300 dark:stroke-zinc-700" strokeWidth={1.5} />
      <circle cx={110} cy={113} r={9} className="fill-amber-100 stroke-amber-300 dark:fill-amber-900/50 dark:stroke-amber-800" />

      {BASES.map((b, i) => (
        <rect
          key={b.label}
          x={b.x - 7}
          y={b.y - 7}
          width={14}
          height={14}
          transform={`rotate(45 ${b.x} ${b.y})`}
          className={state.bases[i] ? "fill-amber-200 stroke-amber-500" : "fill-white stroke-zinc-400 dark:fill-zinc-900"}
          strokeWidth={1.5}
        >
          <title>{`${b.label} ${state.bases[i] ?? "비어 있음"}`}</title>
        </rect>
      ))}
      <path d={`M${HOME.x - 7} ${HOME.y - 4} h14 v5 l-7 6 l-7 -6z`} className="fill-white stroke-zinc-400 dark:fill-zinc-900" strokeWidth={1.5} />

      {/* 투수 */}
      <g>
        <circle cx={110} cy={113} r={5} className="fill-zinc-700 dark:fill-zinc-300" />
        <text x={110} y={102} textAnchor="middle" className="fill-zinc-600 text-[9px] font-medium dark:fill-zinc-300">
          투수 {pitcherName(state.pitcherId)}
        </text>
      </g>

      {/* 타석의 타자 */}
      <g key={atBat.label} className="animate-fade-up">
        <circle cx={HOME.x - 14} cy={HOME.y} r={6} className="ping-ring fill-blue-500" />
        <circle cx={HOME.x - 14} cy={HOME.y} r={6} className="fill-blue-600 stroke-white dark:stroke-zinc-900" strokeWidth={2} />
        <text x={HOME.x} y={HOME.y + 26} textAnchor="middle" className="fill-blue-700 text-[11px] font-black dark:fill-blue-300">
          타석 {atBat.name}
        </text>
      </g>

      {/* 대기 타석 */}
      <g>
        <circle cx={34} cy={172} r={9} className="fill-none stroke-zinc-300 dark:stroke-zinc-600" strokeDasharray="2 2" />
        <circle cx={34} cy={172} r={4} className="fill-zinc-400" />
        <text x={34} y={192} textAnchor="middle" className="fill-zinc-500 text-[9px]">
          대기 {onDeck.name}
        </text>
      </g>

      {/* 주자 */}
      {runners.map((r) => (
        <g key={r.name} className="runner" style={{ "--x": `${r.x}px`, "--y": `${r.y}px` } as React.CSSProperties}>
          <circle r={6.5} className="fill-amber-400 stroke-white dark:stroke-zinc-900" strokeWidth={2} />
          <text y={r.label === "2루" ? -11 : 19} textAnchor="middle" className="fill-current text-[10px] font-bold">
            {r.name}
          </text>
        </g>
      ))}
      {lastRuns > 0 && (
        <text key={state.feed.length} x={HOME.x + 22} y={HOME.y - 8} textAnchor="middle" className="score-float fill-rose-600 text-[16px] font-black">
          +{lastRuns}
        </text>
      )}
    </svg>
  );
}

// ── 타순 띠 ──────────────────────────────────────────────────────────────────
function LineupStrip({ lineup, team }: { lineup: LineupSlot[]; team: string }) {
  return (
    <div aria-label="타순" className="flex flex-col gap-2">
      <p className="text-xs font-medium text-zinc-500">{team} 타순</p>
      <ol className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {lineup.map((s) => (
          <li
            key={s.order}
            aria-current={s.status === "atbat" ? "true" : undefined}
            className={`flex min-w-[92px] shrink-0 flex-col gap-1 rounded-lg border px-2 py-1.5 text-xs ${
              s.status === "atbat"
                ? "border-blue-600 bg-blue-50 dark:bg-blue-950"
                : s.status === "ondeck"
                  ? "border-dashed border-zinc-400"
                  : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <span className="flex items-center justify-between gap-1">
              <span className={s.status === "atbat" ? "font-black text-blue-700 dark:text-blue-300" : "font-bold"}>
                {s.order} {s.name}
              </span>
              {s.status === "atbat" && <span className="live-dot size-1.5 rounded-full bg-blue-600" />}
            </span>
            <span className="flex flex-wrap gap-0.5">
              {s.status === "atbat" && <span className="font-bold text-blue-700 dark:text-blue-300">타석</span>}
              {s.status === "ondeck" && <span className="text-zinc-500">대기</span>}
              {s.onBase && <span className="rounded bg-amber-200 px-1 font-bold text-amber-900">{s.onBase}루</span>}
              {s.results.map((r, i) => (
                <span key={i} className={`rounded px-1 ${RESULT_CHIP[r.result]}`}>
                  {r.detail.replace(/^(좌중간|우중간|좌전|중전|우전|유격수|2루수|3루수|1루수|중견수|좌익수|우익수|투수|포수) /, "")}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
