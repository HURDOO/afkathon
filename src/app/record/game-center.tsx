"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CANDIDATES, GAMES, pitcherName } from "@/data/demo";
import { simulate } from "@/lib/game-sim";
import { addEvent, undoLastEvent, useLiveGame } from "@/lib/live-game-store";
import { formatTime, type ParsedRecord, type ResultType } from "@/lib/types";
import { PitcherBox, PlayFeed, Scoreboard, Situation } from "./game-widgets";

const QUICK: { label: string; result: ResultType; detail?: string }[] = [
  { label: "헛스윙 삼진", result: "K" },
  { label: "루킹 삼진", result: "K" },
  { label: "볼넷", result: "BB" },
  { label: "안타", result: "HIT" },
  { label: "2루타", result: "HIT" },
  { label: "홈런", result: "HIT" },
  { label: "땅볼", result: "OUT" },
  { label: "뜬공", result: "OUT" },
  { label: "병살타", result: "OUT" },
];
const VIDEO_LENGTH = 180;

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

export function GameCenter() {
  const { game, addedIds } = useLiveGame();
  const state = useMemo(() => simulate(game), [game]);
  const meta = GAMES.find((g) => g.id === game.gameId)!;
  const [tab, setTab] = useState<"feed" | "pitchers">("feed");
  const [message, setMessage] = useState<Message | null>(null);

  const lastVideo = [...game.events].reverse().find((e) => e.videoTime != null)?.videoTime ?? 0;
  const suggested = lastVideo + 8 <= VIDEO_LENGTH ? formatTime(lastVideo + 8) : "";

  return (
    <div className="flex flex-col gap-5">
      <Scoreboard game={game} state={state} date={meta.date} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-5">
          <Situation state={state} battingTeam={state.half === "초" ? game.away.name : game.home.name} />
          {/* key: 기록이 추가될 때마다 입력창을 다음 타석용으로 초기화 */}
          <RecordPanel
            key={game.events.length}
            batter={state.batter}
            pitcherId={state.pitcherId}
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
          {tab === "feed" ? <PlayFeed game={game} plays={state.plays} addedIds={addedIds} /> : <PitcherBox game={game} plays={state.plays} />}
        </section>
      </div>
    </div>
  );
}

type Message = { text: string; scoutId?: string; error?: boolean };

function RecordPanel({
  batter,
  pitcherId,
  suggestedTime,
  canUndo,
  message,
  setMessage,
}: {
  batter: string;
  pitcherId: string;
  suggestedTime: string;
  canUndo: boolean;
  message: Message | null;
  setMessage: (m: Message | null) => void;
}) {
  const [time, setTime] = useState(suggestedTime);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"idle" | "ai" | "listening">("idle");
  const isCandidate = CANDIDATES.some((c) => c.id === pitcherId);

  function record(result: ResultType, detail: string, rawText?: string) {
    const videoTime = parseTime(time);
    const id = addEvent({ result, detail, videoTime, source: "recorder", rawText });
    setMessage({
      text: `${batter} ${detail} 기록됨${videoTime != null ? ` · 영상 ${formatTime(videoTime)}에 연결` : " · 영상 미연결"}`,
      scoutId: isCandidate && videoTime != null ? id : undefined,
    });
  }

  async function recordByText() {
    if (!text.trim()) {
      setMessage({ text: "기록할 문장을 입력하거나 🎙 버튼으로 말해 주세요.", error: true });
      return;
    }
    setBusy("ai");
    try {
      const res = await fetch("/api/parse-record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as { record?: ParsedRecord; error?: string };
      if (!res.ok || !data.record) throw new Error(data.error ?? "기록을 이해하지 못했습니다.");
      record(data.record.result, data.record.detail, text.trim());
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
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
    <section aria-label="타석 기록" className="flex flex-col gap-4 rounded-2xl border-2 border-zinc-900 p-4 dark:border-zinc-100">
      <div>
        <h2 className="text-lg font-bold">{batter}의 타석 결과</h2>
        <p className="text-sm text-zinc-500">투수 {pitcherName(pitcherId)} · 버튼 한 번이면 주자·아웃·점수가 자동으로 바뀝니다</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {QUICK.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => record(q.result, q.detail ?? q.label)}
            className="rounded-lg border border-zinc-300 py-2.5 text-sm font-medium hover:border-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:border-zinc-100 dark:hover:bg-zinc-900"
          >
            {q.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-zinc-500">또는 말로 기록</span>
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && recordByText()}
            placeholder="예: 우중간 2루타"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          />
          <button type="button" onClick={listen} aria-label="음성으로 입력" className="rounded-lg border border-zinc-300 px-3 dark:border-zinc-700">
            {busy === "listening" ? "…" : "🎙"}
          </button>
          <button
            type="button"
            onClick={recordByText}
            disabled={busy === "ai"}
            className="shrink-0 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {busy === "ai" ? "정리 중…" : "AI로 기록"}
          </button>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <span className="text-zinc-500">🎬 영상 시점</span>
        <input
          value={time}
          onChange={(e) => setTime(e.target.value)}
          placeholder="영상 시점 (예: 2:58)"
          className="w-36 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
        />
        <span className="text-xs text-zinc-500">비우면 영상 미연결</span>
      </label>

      {message && (
        <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ${message.error ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" : "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"}`}>
          <span>{message.text}</span>
          {!message.error && canUndo && !message.text.startsWith("마지막") && (
            <button type="button" onClick={() => {
                undoLastEvent();
                setMessage({ text: "마지막 기록을 취소했습니다." });
              }} className="font-medium underline">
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
