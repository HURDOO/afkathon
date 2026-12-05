"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CANDIDATES, GAMES, PAST_PLATE_APPEARANCES } from "@/data/demo";
import { simulate } from "@/lib/game-sim";
import { useLiveGame } from "@/lib/live-game-store";
import {
  RESULT_LABEL,
  formatInningsText,
  formatTime,
  hasRunners,
  isScoringPosition,
  type Game,
  type PlateAppearance,
  type Pitcher,
  type ResultType,
} from "@/lib/types";
import { Chip } from "@/components/chip";

type Situation = "all" | "runners" | "scoring";

const SITUATIONS: { value: Situation; label: string }[] = [
  { value: "all", label: "모든 상황" },
  { value: "runners", label: "주자 있을 때" },
  { value: "scoring", label: "득점권" },
];
const RESULTS: ResultType[] = ["K", "BB", "HIT", "OUT"];
const PRESETS: { label: string; hint: string; situation: Situation; results: ResultType[] }[] = [
  { label: "위기 상황의 삼진·볼넷", hint: "주자 있을 때 제구와 결정구", situation: "runners", results: ["K", "BB"] },
  { label: "득점권 승부 전체", hint: "2·3루에 주자가 있을 때", situation: "scoring", results: ["K", "BB", "HIT", "OUT"] },
  { label: "모든 삼진", hint: "결정구만 모아 보기", situation: "all", results: ["K"] },
];
const gameById = new Map(GAMES.map((g) => [g.id, g]));
const pitcherById = new Map(CANDIDATES.map((p) => [p.id, p]));
const opponentOf = (game: Game, pitcher: Pitcher | undefined) => (pitcher?.school === game.home ? game.away : game.home);

/** 유튜브 경기 영상을 그 타석 시점부터 재생하는 embed 주소 */
function embedUrl(youtubeId: string, start: number) {
  const params = new URLSearchParams({ start: String(Math.floor(start)), autoplay: "1", mute: "1", playsinline: "1", rel: "0" });
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${params}`;
}

export function ScoutBoard() {
  const newId = useSearchParams().get("new");
  const { game } = useLiveGame();
  const all = useMemo<PlateAppearance[]>(() => {
    const livePlays = simulate(game).plays.filter((p) => CANDIDATES.some((c) => c.id === p.pitcherId));
    return [...livePlays, ...PAST_PLATE_APPEARANCES];
  }, [game]);

  const [situation, setSituation] = useState<Situation>("all");
  const [results, setResults] = useState<Set<ResultType>>(new Set(RESULTS));
  const [playing, setPlaying] = useState<PlateAppearance | null>(null);
  const playerRef = useRef<HTMLElement>(null);

  const toggleResult = (r: ResultType) =>
    setResults((prev) => {
      const next = new Set(prev);
      if (next.has(r)) next.delete(r);
      else next.add(r);
      return next;
    });
  const activePreset = PRESETS.find(
    (p) => p.situation === situation && p.results.length === results.size && p.results.every((r) => results.has(r)),
  );

  function play(pa: PlateAppearance) {
    if (pa.videoTime == null || !gameById.get(pa.gameId)?.video) return;
    setPlaying(pa);
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  const playingGame = playing ? gameById.get(playing.gameId) : null;
  const playingPitcher = playing ? pitcherById.get(playing.pitcherId) : undefined;
  const summary = [
    SITUATIONS.find((s) => s.value === situation)!.label,
    results.size === RESULTS.length ? "모든 결과" : RESULTS.filter((r) => results.has(r)).map((r) => RESULT_LABEL[r]).join("·") || "결과 미선택",
  ].join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="자주 보는 장면" className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-zinc-500">1. 어떤 장면을 볼까요?</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => {
            const active = activePreset === p;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSituation(p.situation);
                  setResults(new Set(p.results));
                }}
                className={`press flex flex-col items-start gap-0.5 rounded-xl border-2 px-4 py-3 text-left hover:-translate-y-0.5 hover:shadow-sm ${
                  active ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800"
                }`}
              >
                <span className="font-bold">{p.label}</span>
                <span className="text-sm text-zinc-500">{p.hint}</span>
              </button>
            );
          })}
        </div>
        <details className="rounded-xl border border-zinc-200 px-4 py-2 dark:border-zinc-800">
          <summary className="cursor-pointer py-1 text-sm">
            <span className="text-zinc-500">현재 조건</span> <b>{summary}</b> <span className="text-zinc-500">· 직접 바꾸기</span>
          </summary>
          <div className="flex flex-col gap-3 pb-2 pt-3">
            <FilterRow label="상황">
              {SITUATIONS.map((s) => (
                <Chip key={s.value} pressed={situation === s.value} onClick={() => setSituation(s.value)}>{s.label}</Chip>
              ))}
            </FilterRow>
            <FilterRow label="결과">
              {RESULTS.map((r) => (
                <Chip key={r} pressed={results.has(r)} onClick={() => toggleResult(r)}>{RESULT_LABEL[r]}</Chip>
              ))}
            </FilterRow>
          </div>
        </details>
      </section>

      <section ref={playerRef} aria-label="영상" className="flex flex-col gap-2 scroll-mt-4">
        <h2 className="text-sm font-medium text-zinc-500">2. 타석을 누르면 그 장면부터 재생돼요</h2>
        <div className="relative aspect-video max-h-[45vh] w-full overflow-hidden rounded-xl bg-zinc-900">
          {playing && playingGame?.video && (
            <iframe
              key={playing.id}
              src={embedUrl(playingGame.video.youtubeId, playing.videoTime!)}
              title={`${playingGame.title} ${playing.inning}회${playing.half} ${playing.detail}`}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
          {playing && <span key={`ring-${playing.id}`} aria-hidden className="animate-ring-pulse pointer-events-none absolute inset-0 rounded-xl" />}
          {!playing && (
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-zinc-400">
              아래 목록에서 ▶ 장면 보기를 누르세요
            </p>
          )}
        </div>
        <p className="min-h-6 text-sm" aria-live="polite">
          {playing && playingGame && playingPitcher && (
            <span key={playing.id} className="animate-fade-up inline">
              <b>재생 중: {playingPitcher.name}</b>
              <span className="text-zinc-500">
                {" "}· {playingGame.date} vs {opponentOf(playingGame, playingPitcher)} · {playing.inning}회{playing.half}{" "}
                {playing.runners === "없음" ? "주자 없음" : `주자 ${playing.runners}`} · {playing.detail} · 영상 {formatTime(playing.videoTime!)}부터{" "}
              </span>
              <SourceBadge game={playingGame} />
            </span>
          )}
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {CANDIDATES.map((pitcher) => {
          const matches = all
            .filter((pa) => pa.pitcherId === pitcher.id && results.has(pa.result))
            .filter((pa) => (situation === "runners" ? hasRunners(pa.runners) : situation === "scoring" ? isScoringPosition(pa.runners) : true))
            .sort((a, b) => gameById.get(b.gameId)!.date.localeCompare(gameById.get(a.gameId)!.date) || a.inning - b.inning);
          const isLinked = (pa: PlateAppearance) => pa.videoTime != null && !!gameById.get(pa.gameId)?.video;
          const withVideo = matches.filter(isLinked);
          const noVideo = matches.filter((pa) => !isLinked(pa));

          return (
            <section key={pitcher.id} aria-label={pitcher.name} className="flex flex-col gap-3">
              <header className="flex flex-col gap-1">
                <h2 className="text-xl font-bold">
                  {pitcher.name}{" "}
                  <span className="text-base font-normal text-zinc-500">
                    {pitcher.school} #{pitcher.backNumber}
                  </span>
                </h2>
                {pitcher.season && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {pitcher.season.year} 시즌 {pitcher.season.games}경기 {pitcher.season.wins}승 {pitcher.season.losses}패 · 평균자책점{" "}
                    <b>{pitcher.season.era.toFixed(2)}</b> · {formatInningsText(pitcher.season.innings)}이닝 · 탈삼진 {pitcher.season.strikeouts} · 볼넷{" "}
                    {pitcher.season.walks} · WHIP {pitcher.season.whip.toFixed(2)}
                  </p>
                )}
                {pitcher.recordUrl && (
                  <a href={pitcher.recordUrl} className="text-xs text-zinc-500 underline">
                    KBSA 공식 기록 보기
                  </a>
                )}
              </header>

              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="조건 맞는 타석" value={matches.length} />
                <Stat label="영상으로 확인" value={withVideo.length} accent />
                <Stat label="기록만 있음" value={noVideo.length} />
              </div>
              <p className="sr-only">
                조건에 맞는 타석 {matches.length}개 중 영상 연결 {withVideo.length}개
              </p>
              {matches.length > 0 && (
                <p className="text-sm text-zinc-500">
                  {RESULTS.filter((r) => results.has(r)).map((r) => `${RESULT_LABEL[r]} ${matches.filter((m) => m.result === r).length}`).join(" · ")}
                </p>
              )}

              <ul className="flex flex-col gap-2">
                {withVideo.map((pa, i) => (
                  <li key={`${summary}-${pa.id}`} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                    <PaButton pa={pa} isNew={pa.id === newId} active={playing?.id === pa.id} onPlay={() => play(pa)} />
                  </li>
                ))}
                {matches.length === 0 && <li className="text-sm text-zinc-500">조건에 맞는 타석이 없습니다.</li>}
              </ul>

              {noVideo.length > 0 && (
                <details className="rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
                  <summary className="cursor-pointer text-zinc-500">영상 없이 기록만 있는 타석 {noVideo.length}개</summary>
                  <ul className="mt-2 flex flex-col gap-2">
                    {noVideo.map((pa) => (
                      <li key={pa.id} className="flex flex-col">
                        <PaText pa={pa} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className={`rounded-lg px-2 py-2 ${accent ? "bg-blue-50 dark:bg-blue-950" : "bg-zinc-100 dark:bg-zinc-900"}`}>
      <div key={value} className={`animate-pop text-2xl font-bold tabular-nums ${accent ? "text-blue-700 dark:text-blue-300" : ""}`}>{value}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-10 shrink-0 text-sm font-medium text-zinc-500">{label}</span>
      {children}
    </div>
  );
}

const SOURCE_BADGE = {
  official: { text: "공식 중계 영상", className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200" },
  recorder: { text: "기록원 확인 영상", className: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200" },
  player: { text: "선수 제출 영상", className: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200" },
} as const;

function SourceBadge({ game }: { game: Game }) {
  if (!game.video) return null;
  const badge = SOURCE_BADGE[game.video.source];
  return (
    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${badge.className}`}>
      {badge.text} · {game.video.label}
    </span>
  );
}

function PaText({ pa }: { pa: PlateAppearance }) {
  const game = gameById.get(pa.gameId)!;
  const pitcher = pitcherById.get(pa.pitcherId);
  return (
    <>
      <span>
        <b>{pa.detail}</b>{" "}
        <span className="text-zinc-500">
          {pa.inning}회{pa.half} · {pa.outs}아웃 · {pa.runners === "없음" ? "주자 없음" : `주자 ${pa.runners}`} · {pa.batter}
        </span>
      </span>
      <span className="text-xs text-zinc-500">
        {game.date} vs {opponentOf(game, pitcher)} · {game.title}
      </span>
    </>
  );
}

function PaButton({ pa, active, isNew, onPlay }: { pa: PlateAppearance; active: boolean; isNew: boolean; onPlay: () => void }) {
  const game = gameById.get(pa.gameId)!;
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={`${pa.detail} ${pa.inning}회${pa.half} 장면 보기`}
      className={`press flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left ${
        active ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : isNew ? "border-blue-400" : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800"
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-x-2">
          <PaText pa={pa} />
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <SourceBadge game={game} />
          {isNew && <span className="rounded bg-blue-600 px-1.5 py-0.5 text-xs text-white">방금 기록</span>}
        </span>
      </span>
      <span className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-bold ${active ? "bg-blue-600 text-white" : "bg-zinc-900 text-white dark:bg-white dark:text-black"}`}>
        {active ? "재생 중" : `▶ ${formatTime(pa.videoTime!)}`}
      </span>
    </button>
  );
}
