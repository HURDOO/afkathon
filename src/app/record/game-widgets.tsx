import { useState } from "react";
import { pitcherName } from "@/data/demo";
import {
  BASE_LABEL,
  PITCH_LABEL,
  formatInnings,
  pitcherLine,
  type Bases,
  type FeedItem,
  type GameState,
  type LiveGame,
  type PitchType,
  type PlayLog,
} from "@/lib/game-sim";
import { formatTime, type ResultType } from "@/lib/types";

// ── 스코어보드 ────────────────────────────────────────────────────────────────
export function Scoreboard({ game, state, date, title }: { game: LiveGame; state: GameState; date: string; title: string }) {
  const innings = Math.max(9, state.inning);
  const cols = Array.from({ length: innings }, (_, i) => i + 1);
  const rows = [
    { side: "away" as const, team: game.away, half: "초" },
    { side: "home" as const, team: game.home, half: "말" },
  ];

  return (
    <section aria-label="스코어보드" className="overflow-hidden rounded-2xl bg-zinc-900 text-white">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <span className="flex items-center gap-2 text-sm">
          <span className="rounded bg-red-600 px-1.5 py-0.5 text-xs font-bold">LIVE</span>
          <span className="text-zinc-300">{state.inning}회{state.half} 진행 중</span>
        </span>
        <span className="text-xs text-zinc-400">{date} · {title}</span>
      </div>

      <div className="flex items-center justify-center gap-4 px-4 py-5 sm:gap-10">
        <TeamScore name={game.away.name} label="원정" score={state.totals.away.R} />
        <span className="text-2xl text-zinc-500">:</span>
        <TeamScore name={game.home.name} label="홈" score={state.totals.home.R} />
      </div>

      <div className="overflow-x-auto border-t border-white/10">
        <table className="w-full min-w-[560px] text-center text-sm tabular-nums">
          <thead className="text-zinc-400">
            <tr>
              <th className="px-3 py-2 text-left font-medium">팀</th>
              {cols.map((n) => (
                <th key={n} className={`w-8 py-2 font-medium ${n === state.inning ? "text-white" : ""}`}>{n}</th>
              ))}
              <th className="w-9 border-l border-white/10 py-2 font-bold text-white">R</th>
              <th className="w-9 py-2 font-medium">H</th>
              <th className="w-9 py-2 font-medium">B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ side, team, half }) => (
              <tr key={side} className="border-t border-white/5">
                <td className="whitespace-nowrap px-3 py-2 text-left">{team.name}</td>
                {cols.map((n) => {
                  const runs = state.lineScore[side][n - 1];
                  const isNow = n === state.inning && state.half === half;
                  return (
                    <td key={n} className={`py-2 ${isNow ? "bg-white/15 font-bold" : ""} ${runs ? "text-white" : "text-zinc-500"}`}>
                      {runs ?? ""}
                    </td>
                  );
                })}
                <td className="border-l border-white/10 py-2 font-bold">{state.totals[side].R}</td>
                <td className="py-2 text-zinc-300">{state.totals[side].H}</td>
                <td className="py-2 text-zinc-300">{state.totals[side].BB}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TeamScore({ name, label, score }: { name: string; label: string; score: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span key={score} className="animate-pop text-4xl font-bold tabular-nums sm:text-5xl">{score}</span>
      <span className="text-sm font-medium">{name}</span>
      <span className="text-xs text-zinc-400">{label}</span>
    </div>
  );
}

// ── 현재 상황: 다이아몬드 + B·S·O + 투수 vs 타자 ────────────────────────────
const BANNER_STYLE: Record<ResultType, string> = {
  K: "bg-blue-600 text-white",
  BB: "bg-amber-500 text-white",
  HIT: "bg-rose-600 text-white",
  OUT: "bg-zinc-800 text-white",
};

export function Situation({ state, battingTeam }: { state: GameState; battingTeam: string }) {
  // 타석이 끝난 순간(타석 수가 늘어난 렌더)에만 결과 배너를 띄운다. 처음 열 때·취소할 때는 띄우지 않는다
  const [seen, setSeen] = useState(state.plays.length);
  const [banner, setBanner] = useState<PlayLog | null>(null);
  if (state.plays.length !== seen) {
    setSeen(state.plays.length);
    setBanner(state.plays.length > seen ? state.plays.at(-1)! : null);
  }

  return (
    <section aria-label="현재 상황" className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <Diamond bases={state.bases} scored={{ runs: state.feed.at(-1)?.log.runs ?? 0, key: String(state.feed.length) }} />
      <div className="relative flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-sm text-zinc-500">
          {state.inning}회{state.half} · {battingTeam} 공격
        </p>
        <div className="flex flex-col gap-1 font-mono text-sm" aria-label={`볼카운트 ${state.balls}볼 ${state.strikes}스트라이크 ${state.outs}아웃`}>
          <CountRow label="B" n={state.balls} max={3} color="bg-emerald-500" />
          <CountRow label="S" n={state.strikes} max={2} color="bg-amber-400" />
          <CountRow label="O" n={state.outs} max={2} color="bg-red-500" />
        </div>
        <p key={state.batter} className={`text-base ${banner ? "animate-batter-in" : ""}`}>
          <span className="text-zinc-500">투수</span> <b>{pitcherName(state.pitcherId)}</b>
          <span className="mx-2 text-zinc-400">vs</span>
          <span className="text-zinc-500">타자</span> <b>{state.batter}</b>
        </p>
        {state.pitches.length > 0 && <PitchSequence pitches={state.pitches} />}

        {banner && (
          <div
            key={banner.eventId}
            aria-hidden
            className={`animate-result-banner pointer-events-none absolute -inset-1 flex flex-col justify-center gap-1 rounded-xl px-4 ${BANNER_STYLE[banner.result]}`}
          >
            <span className="text-2xl font-black tracking-tight">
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
    </section>
  );
}

function CountRow({ label, n, max, color }: { label: string; n: number; max: number; color: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="w-3 font-bold text-zinc-500">{label}</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`size-3 rounded-full ${i < n ? `${color} animate-dot-in` : "border border-zinc-300 dark:border-zinc-600"}`} />
      ))}
    </span>
  );
}

const BASE_POS = [
  { x: 100, y: 62, label: "1루" },
  { x: 65, y: 27, label: "2루" },
  { x: 30, y: 62, label: "3루" },
];

export function Diamond({ bases, size = "w-32", scored }: { bases: Bases; size?: string; scored?: { runs: number; key: string } }) {
  // 주자는 이름을 key로 그려서, 베이스가 바뀌면 그 자리까지 달려간다 (.runner 트랜지션)
  const runners = bases.flatMap((name, i) => (name ? [{ name, ...BASE_POS[i] }] : []));
  return (
    <svg viewBox="0 0 130 116" className={`${size} shrink-0 overflow-visible`} role="img" aria-label="주자 상황">
      <path d="M65 27 L100 62 L65 100 L30 62 Z" className="fill-none stroke-zinc-200 dark:stroke-zinc-800" strokeWidth={1.5} />
      {BASE_POS.map((b, i) => (
        <rect
          key={b.label}
          x={b.x - 9}
          y={b.y - 9}
          width={18}
          height={18}
          transform={`rotate(45 ${b.x} ${b.y})`}
          className={bases[i] ? "fill-amber-100 stroke-amber-500 dark:fill-amber-950" : "fill-background stroke-zinc-300 dark:stroke-zinc-600"}
          strokeWidth={2}
        >
          <title>{`${b.label} ${bases[i] ?? "비어 있음"}`}</title>
        </rect>
      ))}
      <path d="M57 96 h16 v6 l-8 7 l-8 -7z" className="fill-zinc-300 dark:fill-zinc-600" />
      {runners.map((r) => (
        <g key={r.name} className="runner" style={{ "--x": `${r.x}px`, "--y": `${r.y}px` } as React.CSSProperties}>
          <circle r={7} className="fill-amber-400 stroke-white dark:stroke-zinc-900" strokeWidth={2} />
          <text y={r.label === "2루" ? -12 : 21} textAnchor="middle" className="fill-current text-[11px] font-bold">
            {r.name}
          </text>
        </g>
      ))}
      {scored && scored.runs > 0 && (
        <text key={scored.key} x={65} y={92} textAnchor="middle" className="score-float fill-rose-600 text-[15px] font-black">
          +{scored.runs}
        </text>
      )}
    </svg>
  );
}

const PITCH_STYLE: Record<PitchType, string> = {
  ball: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100",
  called_strike: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
  swinging_strike: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
  foul: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
};

export function PitchSequence({ pitches }: { pitches: PitchType[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1" aria-label="투구 순서">
      {pitches.map((p, i) => (
        <li key={i} className={`animate-fade-up rounded px-1.5 py-0.5 text-xs ${PITCH_STYLE[p]}`}>
          {i + 1} {PITCH_LABEL[p]}
        </li>
      ))}
    </ol>
  );
}

// ── 문자중계 ─────────────────────────────────────────────────────────────────
const RESULT_STYLE: Record<ResultType, string> = {
  K: "bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-100",
  BB: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
  HIT: "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-100",
  OUT: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
};

export function PlayFeed({ game, state, addedIds }: { game: LiveGame; state: GameState; addedIds: Set<string> }) {
  const groups: { key: string; inning: number; half: string; items: FeedItem[] }[] = [];
  for (const item of state.feed) {
    const key = `${item.log.inning}${item.log.half}`;
    if (groups.at(-1)?.key !== key) groups.push({ key, inning: item.log.inning, half: item.log.half, items: [] });
    groups.at(-1)!.items.push(item);
  }
  const rawText = new Map(game.events.map((e) => [e.id, e.rawText]));

  return (
    <div className="flex flex-col gap-5">
      {state.pitches.length > 0 && (
        <div className="rounded-lg bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-900">
          <p className="mb-1">
            <b>{state.batter}</b> 타석 진행 중 · {state.balls}-{state.strikes}
          </p>
          <PitchSequence pitches={state.pitches} />
        </div>
      )}
      {groups.reverse().map((g) => {
        const batting = g.half === "초" ? game.away.name : game.home.name;
        const runs = g.items.reduce((s, i) => s + i.log.runs, 0);
        return (
          <section key={g.key} aria-label={`${g.inning}회${g.half}`}>
            <h3 className="mb-2 flex items-baseline justify-between gap-2 border-b border-zinc-200 pb-1 dark:border-zinc-800">
              <span className="font-bold">
                {g.inning}회{g.half} <span className="font-normal text-zinc-500">{batting} 공격</span>
              </span>
              <span className="text-xs text-zinc-500">
                투수 {pitcherName(g.items[0].log.pitcherId)} · {runs}실점
              </span>
            </h3>
            <ol className="flex flex-col-reverse gap-1.5">
              {g.items.map((item) => {
                const isNew = addedIds.has(item.log.eventId);
                const raw = rawText.get(item.log.eventId);
                if (item.type === "running") {
                  const r = item.log;
                  return (
                    <li key={r.eventId} className={`flex items-start gap-3 rounded-lg px-2 py-1.5 text-sm ${isNew ? "animate-slide-down bg-blue-50 dark:bg-blue-950/60" : ""}`}>
                      <span className="mt-0.5 shrink-0 rounded border border-dashed border-zinc-400 px-1.5 py-0.5 text-xs font-bold">{r.detail}</span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span>
                          {r.moves.map((m) => `${r.runnerNames[m.from] ?? BASE_LABEL[m.from]} ${BASE_LABEL[m.from]}→${BASE_LABEL[m.to]}`).join(", ") || "주자 이동 없음"}
                          {r.runs > 0 && <span className="ml-2 font-bold text-rose-600">+{r.runs}점</span>}
                        </span>
                        {raw && <span className="text-xs text-zinc-500">AI 기록: “{raw}”</span>}
                      </span>
                    </li>
                  );
                }
                const p = item.log;
                return (
                  <li key={p.eventId} className={`flex items-start gap-3 rounded-lg px-2 py-1.5 text-sm ${isNew ? "animate-slide-down bg-blue-50 dark:bg-blue-950/60" : ""}`}>
                    <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-bold ${RESULT_STYLE[p.result]}`}>{p.detail}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span>
                        <b>{p.batter}</b>
                        {p.runs > 0 && <span className="ml-2 font-bold text-rose-600">+{p.runs}점</span>}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {p.outs}아웃 · 주자 {p.runners}
                        {p.pitches.length > 0 && <> · {p.pitches.length}구 ({p.pitches.map((x) => PITCH_LABEL[x]).join("-")})</>}
                        {raw && <> · AI 기록: “{raw}”</>}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-zinc-500">{p.videoTime != null ? `🎬 ${formatTime(p.videoTime)}` : ""}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// ── 투수 기록 ────────────────────────────────────────────────────────────────
export function PitcherBox({ game, state }: { game: LiveGame; state: GameState }) {
  const rows = [game.home, game.away].map((t) => ({ team: t.name, id: t.pitcherId, line: pitcherLine(state, t.pitcherId) }));
  return (
    <table className="w-full text-center text-sm tabular-nums">
      <thead className="text-xs text-zinc-500">
        <tr className="border-b border-zinc-200 dark:border-zinc-800">
          <th className="py-2 text-left font-medium">투수</th>
          <th className="font-medium">이닝</th>
          <th className="font-medium">타자</th>
          <th className="font-medium">피안타</th>
          <th className="font-medium">볼넷</th>
          <th className="font-medium">삼진</th>
          <th className="font-medium">실점</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-b border-zinc-100 dark:border-zinc-900">
            <td className="py-2 text-left">
              <b>{pitcherName(r.id)}</b> <span className="text-xs text-zinc-500">{r.team}</span>
            </td>
            <td>{formatInnings(r.line.outs)}</td>
            <td>{r.line.batters}</td>
            <td>{r.line.H}</td>
            <td>{r.line.BB}</td>
            <td className="font-bold">{r.line.K}</td>
            <td>{r.line.R}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
