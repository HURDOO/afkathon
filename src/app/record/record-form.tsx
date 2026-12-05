"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GAMES, PITCHERS } from "@/data/demo";
import { saveRecord } from "@/lib/saved-records";
import { Chip } from "@/components/chip";
import { RESULT_LABEL, type ParsedRecord, type ResultType, type Runners, RUNNERS } from "@/lib/types";

const VIDEO_GAMES = GAMES.filter((g) => g.video);
const EXAMPLE = { text: "3회 초 2아웃 주자 1·3루, 6번 이재원 헛스윙 삼진", time: "1:45" };

type SpeechCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
};

function parseTime(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return /^\d+$/.test(t) ? Number(t) : null;
}

export function RecordForm() {
  const router = useRouter();
  const [gameId, setGameId] = useState(VIDEO_GAMES[0].id);
  const [text, setText] = useState("");
  const [time, setTime] = useState("");
  const [parsed, setParsed] = useState<ParsedRecord | null>(null);
  const [engine, setEngine] = useState<"gemini" | "rule" | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "listening">("idle");
  const [error, setError] = useState("");
  const recognitionRef = useRef<InstanceType<SpeechCtor> | null>(null);

  const game = GAMES.find((g) => g.id === gameId)!;
  const pitcher = PITCHERS.find((p) => p.id === game.pitcherId)!;

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError("이 브라우저는 음성 입력을 지원하지 않습니다. 문장을 직접 입력해 주세요.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.interimResults = false;
    rec.onresult = (e) => setText(e.results[0][0].transcript);
    rec.onend = () => setStatus("idle");
    recognitionRef.current = rec;
    setError("");
    setStatus("listening");
    rec.start();
  }

  async function analyze() {
    if (!text.trim()) {
      setError("기록 문장을 입력해 주세요.");
      return;
    }
    if (parseTime(time) == null) {
      setError("영상 시점을 1:45 또는 105처럼 입력해 주세요.");
      return;
    }
    setError("");
    setStatus("loading");
    try {
      const res = await fetch("/api/parse-record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "분석에 실패했습니다.");
      setParsed(data.record);
      setEngine(data.engine);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStatus("idle");
    }
  }

  function save() {
    if (!parsed) return;
    const id = `saved-${Date.now()}`;
    saveRecord({ ...parsed, id, gameId, pitcherId: game.pitcherId, videoTime: parseTime(time), source: "recorder" });
    router.push(`/scout?new=${id}`);
  }

  const update = <K extends keyof ParsedRecord>(key: K, value: ParsedRecord[K]) =>
    setParsed((p) => (p ? { ...p, [key]: value } : p));

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-zinc-500">경기 영상</legend>
        <div className="flex flex-wrap gap-2">
          {VIDEO_GAMES.map((g) => (
            <Chip key={g.id} pressed={g.id === gameId} onClick={() => setGameId(g.id)}>
              {g.date.slice(5)} vs {g.opponent}
            </Chip>
          ))}
        </div>
        <p className="text-sm text-zinc-500">투수: {pitcher.name} · {game.video!.label}</p>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="record-text" className="text-sm font-medium text-zinc-500">타석 기록 (말하듯이)</label>
        <textarea
          id="record-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="예: 3회 초 2아웃 주자 1·3루, 6번 이재원 헛스윙 삼진"
          rows={3}
          className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={listen} disabled={status === "listening"} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700">
            {status === "listening" ? "듣는 중…" : "🎙 말로 입력"}
          </button>
          <button
            type="button"
            onClick={() => {
              setText(EXAMPLE.text);
              setTime(EXAMPLE.time);
            }}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
          >
            예시 문장 채우기
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="record-time" className="text-sm font-medium text-zinc-500">영상 시점</label>
        <input
          id="record-time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          placeholder="영상 시점 (예: 1:45)"
          inputMode="numeric"
          className="w-40 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
      </div>

      <button
        type="button"
        onClick={analyze}
        disabled={status === "loading"}
        className="w-fit rounded-lg bg-zinc-900 px-5 py-2.5 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {status === "loading" ? "정리하는 중…" : "AI로 기록 정리하기"}
      </button>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {parsed && (
        <section aria-label="정리된 기록" className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">정리된 기록 확인</h2>
            <span className="text-xs text-zinc-500">{engine === "gemini" ? "Gemini 분석" : "규칙 분석 (Gemini 미연결)"} · 틀린 값은 바로 고치세요</span>
          </div>
          <p className="text-sm text-zinc-500">원문: “{text}”</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="이닝" value={String(parsed.inning)} placeholder="이닝 (예: 3)" onChange={(v) => update("inning", Number(v) || 1)} />
            <Field label="초/말" value={parsed.half} placeholder="초 또는 말" onChange={(v) => update("half", v === "말" ? "말" : "초")} />
            <Field label="아웃" value={String(parsed.outs)} placeholder="아웃 (0~2)" onChange={(v) => update("outs", Math.min(2, Math.max(0, Number(v) || 0)) as 0 | 1 | 2)} />
            <Field label="타자" value={parsed.batter} placeholder="타자 (예: 6번 이재원)" onChange={(v) => update("batter", v)} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-10 text-sm text-zinc-500">주자</span>
            {RUNNERS.map((r: Runners) => (
              <Chip key={r} pressed={parsed.runners === r} onClick={() => update("runners", r)}>{r}</Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-10 text-sm text-zinc-500">결과</span>
            {(Object.keys(RESULT_LABEL) as ResultType[]).map((r) => (
              <Chip key={r} pressed={parsed.result === r} onClick={() => update("result", r)}>{RESULT_LABEL[r]}</Chip>
            ))}
          </div>
          <Field label="상세" value={parsed.detail} placeholder="상세 결과 (예: 헛스윙 삼진)" onChange={(v) => update("detail", v)} />
          <button type="button" onClick={save} className="w-fit rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white">
            저장하고 스카우트 화면에서 보기
          </button>
        </section>
      )}
    </div>
  );
}

function Field({ label, value, placeholder, onChange }: { label: string; value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-zinc-500">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700"
      />
    </label>
  );
}
