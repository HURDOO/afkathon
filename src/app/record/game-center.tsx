"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CANDIDATES, GAMES } from "@/data/demo";
import {
  BASE_LABEL,
  PITCH_LABEL,
  RUNNING_LABEL,
  applyMoves,
  basesToRunners,
  defaultMoves,
  dropDuplicatePaResults,
  simulate,
  type DraftEvent,
  type GameEvent,
  type GameState,
  type LiveGame,
  type MoveFrom,
  type MoveTo,
  type PitchType,
  type PlayDraft,
  type RunnerMove,
} from "@/lib/game-sim";
import { addEvents, undoLastBatch, useLiveGame } from "@/lib/live-game-store";
import { toDraft, type ParsedEvent } from "@/lib/record-parse";
import { RESULT_LABEL, formatTime, type ResultType } from "@/lib/types";
import { Chip } from "@/components/chip";
import { Diamond, PitchSequence, PitcherBox, PlayFeed, Scoreboard, Situation } from "./game-widgets";

const PITCH_BUTTONS: PitchType[] = ["ball", "called_strike", "swinging_strike", "foul"];
const VIDEO_LENGTH = 180;
const EXAMPLES = ["좌중간 2루타, 1루 주자 홈인", "2루 도루 성공", "보크", "유격수 땅볼, 1루 주자 2루에서 아웃"];

type Message = { text: string; scoutId?: string; error?: boolean };
type Draft = PlayDraft;

type SpeechCtor = new () => {
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
};

function parseTime(v: string): number | null {
  const t = v.trim();
  const m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return /^\d+$/.test(t) ? Number(t) : null;
}

const materialize = (drafts: Draft[], videoTime: number | null = null): GameEvent[] =>
  drafts.map((d, i) => ({ ...d, id: `draft-${i}`, videoTime, source: "recorder" }) as GameEvent);

export function GameCenter() {
  const { game, addedIds } = useLiveGame();
  const state = useMemo(() => simulate(game), [game]);
  const meta = GAMES.find((g) => g.id === game.gameId)!;
  const [tab, setTab] = useState<"feed" | "pitchers">("feed");
  const [message, setMessage] = useState<Message | null>(null);

  // 투구는 추천 시점을 밀지 않는다 (같은 타석 안에서는 같은 장면)
  const lastVideo = [...state.plays].reverse().find((p) => p.videoTime != null)?.videoTime ?? 0;
  const suggested = lastVideo + 8 <= VIDEO_LENGTH ? formatTime(lastVideo + 8) : "";

  return (
    <div className="flex flex-col gap-5">
      <Scoreboard game={game} state={state} date={meta.date} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-5 lg:sticky lg:top-4 lg:self-start">
          <Situation state={state} battingTeam={state.half === "초" ? game.away.name : game.home.name} />
          {/* key: 기록이 추가될 때마다 입력창을 다음 기록용으로 초기화 */}
          <RecordPanel
            key={game.events.length}
            game={game}
            state={state}
            suggestedTime={suggested}
            canUndo={addedIds.size > 0}
            message={message}
            setMessage={setMessage}
          />
        </div>

        <section aria-label="경기 기록" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900" role="tablist">
            {(
              [
                ["feed", "문자중계"],
                ["pitchers", "투수 기록"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium ${tab === value ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div key={tab} className="animate-fade-up">
            {tab === "feed" ? <PlayFeed game={game} state={state} addedIds={addedIds} /> : <PitcherBox game={game} state={state} />}
          </div>
        </section>
      </div>
    </div>
  );
}

function RecordPanel({
  game,
  state,
  suggestedTime,
  canUndo,
  message,
  setMessage,
}: {
  game: LiveGame;
  state: GameState;
  suggestedTime: string;
  canUndo: boolean;
  message: Message | null;
  setMessage: (m: Message | null) => void;
}) {
  const [time, setTime] = useState(suggestedTime);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"idle" | "ai" | "listening">("idle");
  const [pending, setPending] = useState<{ drafts: Draft[]; rawText: string; engine: string } | null>(null);

  /** 기록을 확정하고 확인 메시지를 만든다 */
  function commit(drafts: Draft[], rawText?: string) {
    const videoTime = parseTime(time);
    const before = state.plays.length;
    const after = simulate({ ...game, events: [...game.events, ...materialize(drafts, videoTime)] });
    const ids = addEvents(drafts.map((d) => ({ ...d, videoTime, source: "recorder", rawText }) as DraftEvent));
    const newPlays = after.plays.slice(before);
    const lastPa = newPlays.at(-1);
    const summary = drafts.map((d) => (d.kind === "pitch" ? PITCH_LABEL[d.pitch] : d.detail)).join(" · ");
    const autoPa = drafts.every((d) => d.kind === "pitch") && newPlays.length > 0 ? ` → ${newPlays.map((p) => `${p.batter} ${p.detail}`).join(", ")}` : "";
    const candidate = lastPa && CANDIDATES.some((c) => c.id === lastPa.pitcherId);
    setMessage({
      text: `${summary} 기록됨${autoPa} · 지금 ${after.inning}회${after.half} ${after.outs}아웃 ${after.balls}-${after.strikes}`,
      scoutId: candidate && videoTime != null ? ids[drafts.length - 1] : undefined,
    });
  }

  async function analyze() {
    if (!text.trim()) {
      setMessage({ text: "기록할 내용을 말하거나 입력해 주세요.", error: true });
      return;
    }
    setBusy("ai");
    try {
      const res = await fetch("/api/parse-record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          context: { inning: state.inning, half: state.half, outs: state.outs, balls: state.balls, strikes: state.strikes, bases: state.bases, batter: state.batter },
        }),
      });
      const data = (await res.json()) as { events?: ParsedEvent[]; engine?: string; error?: string };
      if (!res.ok || !data.events) throw new Error(data.error ?? "기록을 이해하지 못했습니다.");
      const drafts = dropDuplicatePaResults(
        game,
        data.events.map(toDraft).filter((d): d is Draft => d !== null),
      );
      if (drafts.length === 0) throw new Error("기록할 플레이를 찾지 못했습니다. 다시 말해 주세요.");
      setPending({ drafts, rawText: text.trim(), engine: data.engine ?? "" });
      setMessage(null);
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setBusy("idle");
    }
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setMessage({ text: "이 브라우저는 음성 입력을 지원하지 않습니다. 문장으로 입력해 주세요.", error: true });
      return;
    }
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.onresult = (e) => setText(e.results[0][0].transcript);
    rec.onend = () => setBusy("idle");
    setBusy("listening");
    rec.start();
  }

  return (
    <section aria-label="기록 입력" className="flex flex-col gap-4 rounded-2xl border-2 border-zinc-900 p-4 dark:border-zinc-100">
      <div>
        <h2 className="text-lg font-bold">
          {state.batter} 타석{" "}
          <span key={`${state.balls}-${state.strikes}`} className="animate-pop inline-block font-mono text-zinc-500">
            {state.balls}-{state.strikes}
          </span>
        </h2>
        <p className="text-sm text-zinc-500">투구는 버튼으로, 타석 결과·주루 플레이는 말로 기록하세요</p>
      </div>

      <div className="grid grid-cols-4 gap-2" aria-label="투구">
        {PITCH_BUTTONS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={!!pending}
            onClick={() => commit([{ kind: "pitch", pitch: p }])}
            className="press rounded-lg border border-zinc-300 py-3 text-sm font-medium hover:border-zinc-900 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:hover:border-zinc-100 dark:hover:bg-zinc-900"
          >
            {PITCH_LABEL[p]}
          </button>
        ))}
      </div>

      {pending ? (
        <ConfirmCard
          game={game}
          pending={pending}
          time={time}
          setTime={setTime}
          onChange={(drafts) => setPending({ ...pending, drafts })}
          onCancel={() => setPending(null)}
          onConfirm={() => commit(pending.drafts, pending.rawText)}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && analyze()}
                placeholder="예: 좌중간 2루타, 1루 주자 홈인"
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
              />
              <button type="button" onClick={listen} aria-label="음성으로 입력" className="rounded-lg border border-zinc-300 px-3 dark:border-zinc-700">
                {busy === "listening" ? "…" : "🎙"}
              </button>
              <button
                type="button"
                onClick={analyze}
                disabled={busy === "ai"}
                className="press shrink-0 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
              >
                {busy === "ai" ? "정리 중…" : "AI로 정리"}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                  {ex}
                </button>
              ))}
            </div>
          </div>
          <VideoTimeField time={time} setTime={setTime} />
        </>
      )}

      {message && (
        <div
          key={message.text}
          role="status"
          className={`animate-fade-up flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ${
            message.error ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" : "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
          }`}
        >
          <span>{message.text}</span>
          {!message.error && canUndo && !message.text.startsWith("마지막") && (
            <button
              type="button"
              onClick={() => {
                undoLastBatch();
                setMessage({ text: "마지막 기록을 취소했습니다." });
              }}
              className="font-medium underline"
            >
              취소
            </button>
          )}
          {message.scoutId && (
            <Link href={`/scout?new=${message.scoutId}`} className="font-medium underline">
              스카우트 화면에서 이 장면 보기 →
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

function VideoTimeField({ time, setTime }: { time: string; setTime: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="whitespace-nowrap text-zinc-500">🎬 영상 시점</span>
      <input
        value={time}
        onChange={(e) => setTime(e.target.value)}
        placeholder="영상 시점 (예: 2:58)"
        className="w-36 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
      />
      <span className="hidden text-xs text-zinc-500 sm:inline">비우면 영상 미연결</span>
    </label>
  );
}

// ── 확인 카드: AI가 정리한 기록을 확정 전에 고친다 ─────────────────────────────
const DESTS: MoveTo[] = ["1", "2", "3", "H", "OUT"];

function ConfirmCard({
  game,
  pending,
  time,
  setTime,
  onChange,
  onCancel,
  onConfirm,
}: {
  game: LiveGame;
  pending: { drafts: Draft[]; rawText: string; engine: string };
  time: string;
  setTime: (v: string) => void;
  onChange: (drafts: Draft[]) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { drafts } = pending;
  // 각 기록 직전의 상황 (앞선 기록을 차례로 적용)
  const befores = drafts.map((_, i) => simulate({ ...game, events: [...game.events, ...materialize(drafts.slice(0, i))] }));
  const start = befores[0] ?? simulate(game);
  const after = simulate({ ...game, events: [...game.events, ...materialize(drafts)] });
  const runs = after.totals.away.R + after.totals.home.R - (start.totals.away.R + start.totals.home.R);

  const update = (i: number, d: Draft) => onChange(drafts.map((x, j) => (j === i ? d : x)));
  const remove = (i: number) => onChange(drafts.filter((_, j) => j !== i));
  const effectiveMoves = (d: Draft, before: GameState) =>
    d.kind === "pitch" ? [] : defaultMoves(d.kind === "pa" ? d : { kind: "running", play: d.play }, before.bases, d.moves);
  const conflict = drafts.some((d, i) => d.kind !== "pitch" && applyMoves(befores[i].bases, "타자", effectiveMoves(d, befores[i])).conflict);

  return (
    <section aria-label="기록 확인" className="animate-slide-down flex flex-col gap-3 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="font-bold">이렇게 기록할까요?</h3>
        <span className="text-xs text-zinc-500">
          {pending.engine === "gemini" ? "Gemini" : pending.engine === "claude" ? "Claude" : "규칙"} 정리 · “{pending.rawText}”
        </span>
      </div>

      <ol className="flex flex-col gap-3">
        {drafts.map((d, i) => {
          const before = befores[i];
          if (d.kind === "pitch") {
            return (
              <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium text-zinc-500">투구</span>
                {PITCH_BUTTONS.map((p) => (
                  <Chip key={p} pressed={d.pitch === p} onClick={() => update(i, { ...d, pitch: p })}>
                    {PITCH_LABEL[p]}
                  </Chip>
                ))}
                <RemoveButton onClick={() => remove(i)} />
              </li>
            );
          }
          const moves = effectiveMoves(d, before);
          const movers: { from: MoveFrom; name: string }[] = [
            ...(d.kind === "pa" ? [{ from: "B" as const, name: before.batter.replace(/^\d+번 /, "") }] : []),
            ...(["1", "2", "3"] as const).flatMap((b) => {
              const name = before.bases[Number(b) - 1];
              return name ? [{ from: b, name }] : [];
            }),
          ];
          const setMove = (from: MoveFrom, to: MoveTo) => {
            const next: RunnerMove[] = [...moves.filter((m) => m.from !== from), { from, to }];
            update(i, { ...d, moves: next });
          };

          return (
            <li key={i} className="animate-fade-up flex flex-col gap-2 rounded-lg border border-zinc-200 bg-background p-3 text-sm dark:border-zinc-800" style={{ animationDelay: `${i * 60}ms` }}>
              <div className="flex flex-wrap items-center gap-2">
                {d.kind === "pa" ? (
                  <>
                    <span className="font-medium text-zinc-500">타석 결과</span>
                    {(Object.keys(RESULT_LABEL) as ResultType[]).map((r) => (
                      <Chip key={r} pressed={d.result === r} onClick={() => update(i, { ...d, result: r, moves: [] })}>
                        {RESULT_LABEL[r]}
                      </Chip>
                    ))}
                  </>
                ) : (
                  <span className="font-medium">{RUNNING_LABEL[d.play]}</span>
                )}
                <RemoveButton onClick={() => remove(i)} />
              </div>
              <input
                value={d.detail}
                onChange={(e) => update(i, { ...d, detail: e.target.value })}
                placeholder="상세 (예: 좌중간 2루타)"
                className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
              />
              {movers.length === 0 && <p className="text-xs text-zinc-500">움직일 주자가 없습니다.</p>}
              {movers.map(({ from, name }) => {
                const current: MoveTo | undefined = moves.find((m) => m.from === from)?.to ?? (from === "B" ? undefined : from);
                return (
                  <div key={from} role="group" aria-label={`${from === "B" ? "타자" : `${from}루 주자`} ${name}`} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-20 shrink-0 truncate text-xs sm:w-28">
                      <b>{from === "B" ? "타자" : `${from}루 주자`}</b> {name}
                    </span>
                    {DESTS.filter((to) => from === "B" || to === "H" || to === "OUT" || Number(to) >= Number(from)).map((to) => (
                      <button
                        key={to}
                        type="button"
                        aria-pressed={current === to}
                        onClick={() => setMove(from, to)}
                        className={`press rounded-md border px-2 py-1 text-xs ${
                          current === to
                            ? to === "OUT"
                              ? "border-red-600 bg-red-600 text-white"
                              : to === "H"
                                ? "border-rose-600 bg-rose-600 text-white"
                                : "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-black"
                            : "border-zinc-300 dark:border-zinc-700"
                        }`}
                      >
                        {from !== "B" && to === from ? "그대로" : BASE_LABEL[to]}
                      </button>
                    ))}
                  </div>
                );
              })}
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-background p-2 dark:border-zinc-800">
        <Diamond bases={after.bases} size="w-24" />
        <div className="text-sm" aria-label="기록 후 상황">
          <p className="text-zinc-500">기록 후</p>
          <p className="font-bold">
            {after.inning}회{after.half} {after.outs}아웃 · 주자 {basesToRunners(after.bases)}
            {runs > 0 && <span className="ml-2 text-rose-600">+{runs}점</span>}
          </p>
          <p className="text-zinc-500">
            다음 타자 {after.batter} · {after.balls}-{after.strikes}
          </p>
          {after.pitches.length > 0 && <PitchSequence pitches={after.pitches} />}
        </div>
      </div>
      {conflict && (
        <p role="alert" className="text-sm text-red-600">
          같은 베이스에 주자가 두 명입니다. 주자 이동을 고쳐 주세요.
        </p>
      )}

      {drafts.some((d) => d.kind !== "pitch") && <VideoTimeField time={time} setTime={setTime} />}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={conflict || drafts.length === 0}
          className="press flex-1 rounded-lg bg-blue-600 py-2.5 font-medium text-white disabled:opacity-40"
        >
          확정
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-zinc-300 px-4 py-2.5 dark:border-zinc-700">
          다시 말하기
        </button>
      </div>
    </section>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="이 기록 빼기" className="ml-auto rounded px-1.5 text-zinc-400 hover:text-red-600">
      ✕
    </button>
  );
}
