import { RUNNING_LABEL, type Bases, type PlayDraft, type MoveFrom, type MoveTo, type PitchType, type RunnerMove, type RunningPlay } from "@/lib/game-sim";
import type { ResultType } from "@/lib/types";

// 기록원이 말한 문장 → 이벤트 목록. Gemini·Claude·규칙 파서가 모두 이 형식을 돌려준다.

export type ParseContext = {
  inning: number;
  half: "초" | "말";
  outs: number;
  balls: number;
  strikes: number;
  bases: Bases;
  batter: string;
};

/** AI가 돌려주는 평평한 형식 (구조화 출력 스키마와 1:1) */
export type ParsedEvent = {
  kind: "pitch" | "pa" | "running";
  pitch: PitchType | "none";
  result: ResultType | "none";
  play: RunningPlay | "none";
  detail: string;
  moves: RunnerMove[];
};

const PITCHES: PitchType[] = ["ball", "called_strike", "swinging_strike", "foul"];
const PLAYS = Object.keys(RUNNING_LABEL) as RunningPlay[];

export const PARSE_SCHEMA = {
  type: "object",
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["pitch", "pa", "running"] },
          pitch: { type: "string", enum: [...PITCHES, "none"] },
          result: { type: "string", enum: ["K", "BB", "HIT", "OUT", "none"] },
          play: { type: "string", enum: [...PLAYS, "none"] },
          detail: { type: "string" },
          moves: {
            type: "array",
            items: {
              type: "object",
              properties: {
                from: { type: "string", enum: ["B", "1", "2", "3"] },
                to: { type: "string", enum: ["1", "2", "3", "H", "OUT"] },
              },
              required: ["from", "to"],
              additionalProperties: false,
            },
          },
        },
        required: ["kind", "pitch", "result", "play", "detail", "moves"],
        additionalProperties: false,
      },
    },
  },
  required: ["events"],
  additionalProperties: false,
};

export function describeContext(c: ParseContext) {
  const runners = c.bases.map((name, i) => (name ? `${i + 1}루 ${name}` : null)).filter(Boolean).join(", ") || "없음";
  return `${c.inning}회${c.half} ${c.outs}아웃, 볼카운트 ${c.balls}볼 ${c.strikes}스트라이크, 주자: ${runners}, 타자: ${c.batter}`;
}

export function buildPrompt(text: string, c: ParseContext) {
  return `너는 한국 아마추어 야구 기록원 보조다. 기록원이 말한 내용을 순서대로 이벤트 목록으로 구조화한다.

현재 상황: ${describeContext(c)}

이벤트 종류
- pitch: 투구 하나. pitch = ball(볼) | called_strike(루킹 스트라이크) | swinging_strike(헛스윙) | foul(파울). 몸에 맞는 공은 pitch가 아니라 pa의 BB.
- pa: 타석 결과. result = K(삼진) | BB(볼넷·몸에 맞는 공) | HIT(안타·2루타·3루타·홈런) | OUT(땅볼·뜬공·병살·희생타·직선타 등 아웃). detail에 "좌중간 2루타", "유격수 땅볼"처럼 짧게.
- running: 타석 도중 주루 플레이. play = stolen_base(도루) | caught_stealing(도루 실패) | wild_pitch(폭투) | passed_ball(포일) | balk(보크) | pickoff(견제사) | error(실책 진루) | other.
해당 없는 필드는 "none".

moves (주자 이동)
- from: B(타자), 1, 2, 3 / to: 1, 2, 3, H(홈인), OUT
- 기록원이 말한 이동만 넣는다. 말하지 않은 주자는 넣지 않는다 (시스템이 기본 진루 규칙으로 채운다).
- 현재 비어 있는 베이스의 주자는 만들지 않는다. "1루 주자"는 지금 1루에 있는 주자다.
- pitch 이벤트의 moves는 빈 배열.

말하지 않은 사실은 지어내지 않는다.
기록: ${text}`;
}

export function toDraft(e: ParsedEvent): PlayDraft | null {
  if (e.kind === "pitch" && e.pitch !== "none") return { kind: "pitch", pitch: e.pitch };
  if (e.kind === "pa" && e.result !== "none") return { kind: "pa", result: e.result, detail: e.detail || "타석 결과", moves: e.moves };
  if (e.kind === "running" && e.play !== "none") return { kind: "running", play: e.play, detail: e.detail || RUNNING_LABEL[e.play], moves: e.moves };
  return null;
}

// ── 규칙 파서 (AI를 못 쓸 때) ──────────────────────────────────────────────
const PITCH_WORDS: [RegExp, PitchType][] = [
  [/^볼$/, "ball"],
  [/^(스트라이크|루킹)$/, "called_strike"],
  [/^헛스윙$/, "swinging_strike"],
  [/^파울$/, "foul"],
];

const none = { pitch: "none", result: "none", play: "none" } as const;

export function parseEventsByRule(text: string, c: Pick<ParseContext, "bases">): ParsedEvent[] {
  const t = text.replace(/\s+/g, " ").trim();

  // "볼, 볼, 파울"처럼 투구만 나열한 경우
  const tokens = t.split(/[\s,·]+/).filter(Boolean);
  const pitches = tokens.map((w) => PITCH_WORDS.find(([re]) => re.test(w))?.[1]);
  if (tokens.length > 0 && pitches.every(Boolean)) {
    return pitches.map((pitch) => ({ ...none, kind: "pitch", pitch: pitch!, detail: "", moves: [] }));
  }

  const explicit = explicitMoves(t);
  const running = parseRunning(t, c.bases, explicit);
  if (running) return [running];

  const { result, detail } = parseResult(t);
  return [{ ...none, kind: "pa", result, detail, moves: explicit }];
}

function explicitMoves(t: string): RunnerMove[] {
  const moves: RunnerMove[] = [];
  for (const m of t.matchAll(/([123])루\s*주자[는가이]?\s*(홈인|홈|득점|[123]루|아웃|태그아웃)/g)) {
    const to: MoveTo = /홈|득점/.test(m[2]) ? "H" : /아웃/.test(m[2]) ? "OUT" : (m[2][0] as MoveTo);
    moves.push({ from: m[1] as MoveFrom, to });
  }
  return moves;
}

function parseRunning(t: string, bases: Bases, explicit: RunnerMove[]): ParsedEvent | null {
  const base = { ...none, kind: "running" as const };
  const target = t.match(/([23]|홈)\s*(루)?\s*도루/);
  const toBase = target ? (target[1] === "홈" ? 4 : Number(target[1])) : null;
  const from = toBase ? String(toBase - 1) : bases[2] ? "3" : bases[1] ? "2" : "1";

  if (/도루\s*(실패|자)|도루하다\s*아웃/.test(t)) {
    return { ...base, play: "caught_stealing", detail: "도루 실패", moves: explicit.length ? explicit : [{ from: from as MoveFrom, to: "OUT" }] };
  }
  if (/도루/.test(t)) {
    const to: MoveTo = toBase === 4 ? "H" : ((toBase ? String(toBase) : String(Number(from) + 1)) as MoveTo);
    return { ...base, play: "stolen_base", detail: `${toBase === 4 ? "홈" : `${to}루`} 도루 성공`, moves: explicit.length ? explicit : [{ from: from as MoveFrom, to }] };
  }
  if (/견제\s*(사|아웃)/.test(t)) {
    const b = t.match(/([123])루/)?.[1] ?? "1";
    return { ...base, play: "pickoff", detail: `${b}루 견제사`, moves: explicit.length ? explicit : [{ from: b as MoveFrom, to: "OUT" }] };
  }
  if (/보크/.test(t)) return { ...base, play: "balk", detail: "보크", moves: explicit };
  if (/폭투/.test(t)) return { ...base, play: "wild_pitch", detail: "폭투", moves: explicit };
  if (/포일|패스트\s*볼/.test(t)) return { ...base, play: "passed_ball", detail: "포일", moves: explicit };
  return null;
}

function parseResult(t: string): { result: ResultType; detail: string } {
  if (/헛스윙\s*삼진/.test(t)) return { result: "K", detail: "헛스윙 삼진" };
  if (/루킹\s*삼진/.test(t)) return { result: "K", detail: "루킹 삼진" };
  if (/삼진/.test(t)) return { result: "K", detail: "삼진" };
  if (/밀어내기/.test(t)) return { result: "BB", detail: "밀어내기 볼넷" };
  if (/몸에\s*맞는|사구|데드볼/.test(t)) return { result: "BB", detail: "몸에 맞는 공" };
  if (/볼넷/.test(t)) return { result: "BB", detail: "볼넷" };
  const hit = t.match(/(좌중간|우중간|좌전|중전|우전|좌익선상|우익선상)?\s*(안타|2루타|3루타|홈런)/);
  if (hit) return { result: "HIT", detail: [hit[1], hit[2]].filter(Boolean).join(" ") };
  const out = t.match(/(투수|포수|1루수|2루수|3루수|유격수|좌익수|중견수|우익수)?\s*(희생\s*플라이|희생\s*번트|땅볼|뜬공|플라이|직선타|라인드라이브|병살타?)/);
  if (out) return { result: "OUT", detail: [out[1], out[2]].filter(Boolean).join(" ") };
  return { result: "OUT", detail: "범타" };
}
